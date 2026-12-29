// SPDX-License-Identifier: LicenseRef-Wonder-Lantern-Community
(() => {
  const get = id => document.getElementById('z30-' + id);
  const input = get('file'), drop = get('drop'), title = get('title');
  const slot = get('slot'), status = get('status'), cancel = get('cancel');
  const controls = [input, drop, title, slot, get('quality'), get('run')];
  let file, active, timer;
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

  function finish(message, error = false) {
    clearTimeout(timer);
    active?.terminate();
    active = null;
    controls.forEach(el => el.disabled = false);
    cancel.hidden = true;
    show(message, error);
  }
  cancel.onclick = () => finish('已取消，可重新转换。');
  get('form').onsubmit = e => {
    e.preventDefault();
    if (active) return;
    if (!file) return show('请先选择 .cube 文件。', true);
    if (!/^[ -~]{1,32}$/.test(title.value) || !title.value.trim())
      return show('请输入 1–32 个 ASCII 字符，例如 Summer Film。', true);
    const failed = () => finish('转换中断，请检查网络、内存或换用桌面浏览器重试。', true);
    try {
      const worker = new Worker('js/z30-converter-worker.js');
      active = worker;
      controls.forEach(el => el.disabled = true);
      cancel.hidden = false;
      show('1/3 加载运行环境并检查文件…');
      timer = setTimeout(() => finish('转换超时，请换用电脑重试。', true), 15 * 60 * 1000);
      worker.onerror = () => { if (active === worker) failed(); };
      worker.onmessage = ({ data }) => {
        if (worker !== active) return;
        if (data.error) return finish(data.error, true);
        if (data.stage === 'compute') return show('2/3 正在计算照片 LUT，请保持页面打开…');
        if (data.stage === 'output') return show('3/3 校验并输出 YF4…');
        try {
          const link = document.createElement('a');
          const url = URL.createObjectURL(new Blob([data.bytes], { type: 'application/octet-stream' }));
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          link.href = url;
          link.download = filename();
          link.click();
          finish('已生成 16.5 MiB 文件，请保存到 ' + path());
        } catch { failed(); }
      };
      worker.postMessage({ file, title: title.value, precise: get('quality').value === 'precise' });
    } catch { failed(); }
  };
})();
