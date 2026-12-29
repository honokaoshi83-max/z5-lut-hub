// SPDX-License-Identifier: LicenseRef-Wonder-Lantern-Community
// One conversion per worker. All input and output remain in browser memory.
const runtime = new URL('../vendor/pyodide-0.27.7/', self.location.href).href;

function checkHeader(bytes, title) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const word = offset => view.getUint32(offset, true);
  const ascii = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  return bytes.length === 17306112 && ascii(0, 4) === 'ZYF4' &&
    word(4) === 5 && word(8) === 1024 && word(12) === 17305088 &&
    ascii(48, 32) === title.padEnd(32, '\0') && !(word(100) & 4) &&
    ascii(96, 4) === 'MP01' && ascii(240, 4) === 'HS01' &&
    ascii(512, 4) === 'RG01' && ascii(912, 4) === 'YS01';
}

self.onmessage = async ({ data: { file, title, precise } }) => {
  let failure = '无法读取文件，请使用 UTF-8 编码的 .cube 文件。';
  try {
    const cube = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    failure = '运行环境加载失败，请检查网络并重试，或换用支持 WebAssembly 的桌面浏览器。';
    importScripts(runtime + 'pyodide.js');
    const py = await loadPyodide({ indexURL: runtime });
    await py.loadPackage('numpy', { checkIntegrity: true });
    const source = await fetch('../vendor/z30/photo_lut.py');
    if (!source.ok) throw Error('engine');
    py.FS.writeFile('photo_lut.py', await source.text());
    py.runPython('import photo_lut, numpy');
    py.globals.set('cube', cube);
    py.globals.set('title', title);
    py.globals.set('precise', precise);
    failure = '请检查 3D .cube 格式、网格行数、有限数值和 0–1 输入范围。';
    try {
      py.runPython('photo_lut.parse_cube_text(cube)\nNone');
    } catch (error) {
      const detail = error.message.match(/ValueError: (.{1,120})/);
      if (detail) failure += ' ' + detail[1];
      throw error;
    }
    self.postMessage({ stage: 'compute' });
    failure = '计算失败，可能是内存不足。请关闭其他页面或换用电脑重试。';
    py.runPython('info = photo_lut.build_dltp_from_cube_text(cube, "/tmp/out.YF4", title=title, precise=precise)');
    self.postMessage({ stage: 'output' });
    failure = 'YF4 文件校验失败，已停止下载。';
    const bytes = py.FS.readFile('/tmp/out.YF4');
    if (!checkHeader(bytes, title)) throw Error('header');
    self.postMessage({ bytes }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: /MemoryError|out of memory/i.test(error.message)
      ? '内存不足，请关闭其他页面或换用电脑重试。' : failure });
  }
};
