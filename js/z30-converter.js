// SPDX-License-Identifier: LicenseRef-Wonder-Lantern-Community
(() => {
  const get = id => document.getElementById('z30-' + id);
  const input = get('file'), drop = get('drop'), title = get('title');
  const slot = get('slot'), status = get('status'), cancel = get('cancel');
  const controls = [input, drop, title, slot, get('quality'), get('run')];
  let file, active;
  for (let i = 1; i <= 16; i++) slot.add(new Option(String(i).padStart(2, '0')));
  const filename = () => 'LUT' + slot.value + '.YF4';
  const path = () => '/Z30/LUT/' + filename();
  slot.onchange = () => { get('path').textContent = path(); };
  slot.onchange();

  function show(message, error = false) {
    status.textContent = message;
    status.classList.toggle('field-error', error);
  }
  get('form').oninput = () => { if (!active) show(''); };
  function select(files) {
    if (active) return;
    file = null;
    get('file-name').textContent = '拖入 .cube 文件，或点击选择';
    if (files.length !== 1 || !/\.cube$/i.test(files[0].name))
      return show('请选择单个 .cube 文件。', true);
    if (!files[0].size || files[0].size > 32 * 1024 ** 2)
      return show('文件不能为空或超过 32 MiB。', true);
    file = files[0];
    get('file-name').textContent = file.name;
    title.value = file.name.slice(0, -5).replace(/[^ -~]/g, '').trim().slice(0, 32);
    show('');
  }
  drop.onclick = () => input.click();
  input.onchange = () => { select(input.files); input.value = ''; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.ondragleave(); select(e.dataTransfer.files); };

  // Both the community publisher and private downloads use this exact worker.
  window.buildYF4 = async (file, title, precise, progress, signal) => {
    const worker = new Worker('js/z30-converter-worker.js');
    let timer, abort;
    try {
      return await new Promise((resolve, reject) => {
        const fail = message => reject(new Error(message));
        abort = () => fail('已取消转换，可重新开始。');
        signal.addEventListener('abort', abort, { once: true });
        timer = setTimeout(() => fail('转换超时，请换用电脑重试。'), 15 * 60 * 1000);
        worker.onerror = () => fail('转换中断，请检查网络、内存或换用桌面浏览器重试。');
        worker.onmessage = ({ data }) => {
          if (data.error) return fail(data.error);
          if (data.stage === 'compute') return progress('正在计算照片 LUT，请保持页面打开…');
          if (data.stage === 'output') return progress('校验并输出 YF4…');
          if (data.bytes?.length !== 17306112) return fail('YF4 文件不完整。');
          resolve(new Blob([data.bytes], { type: 'application/octet-stream' }));
        };
        progress('加载运行环境并检查文件…');
        worker.postMessage({ file, title, precise });
      });
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      worker.terminate();
    }
  };

  cancel.onclick = () => active?.abort();
  get('form').onsubmit = async e => {
    e.preventDefault();
    if (active) return;
    if (!file) return show('请先选择 .cube 文件。', true);
    if (!/^[ -~]{1,32}$/.test(title.value) || !title.value.trim())
      return show('请输入 1–32 个 ASCII 字符，例如 Summer Film。', true);
    active = new AbortController();
    controls.forEach(el => el.disabled = true);
    cancel.hidden = false;
    try {
      const blob = await window.buildYF4(file, title.value, get('quality').value === 'precise', show, active.signal);
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      link.href = url;
      link.download = filename();
      link.click();
      show('已生成 16.5 MiB 文件，请保存到 ' + path());
    } catch (error) {
      show(error.message, !active.signal.aborted);
    } finally {
      active = null;
      controls.forEach(el => el.disabled = false);
      cancel.hidden = true;
    }
  };
})();
