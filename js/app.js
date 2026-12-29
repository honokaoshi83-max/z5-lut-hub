(function () {
  'use strict';

  const lutEngine = window.Z5LUT;
  const { LocalR2, LocalDB } = window.Z5Storage;

  const CATEGORIES = [
    { id: 'all', label: '全部预设' },
    { id: 'film', label: '胶片模拟' },
    { id: 'cinema', label: '电影感' },
    { id: 'japan', label: '日系清新' },
    { id: 'portrait', label: '人像肤色' },
    { id: 'landscape', label: '风光色彩' },
    { id: 'mono', label: '黑白质感' },
    { id: 'mine', label: '我的上传' }
  ];

  const CAT_LABEL = Object.fromEntries(CATEGORIES.map(c => [c.id, c.label]));

  const CARD_W = 720, CARD_H = 480;
  const DETAIL_W = 960, DETAIL_H = 640;

  const state = {
    view: 'gallery',
    category: 'all',
    sort: 'downloads',
    query: '',
    activeSampleId: 'cosplay_portrait',
    samplePixels: null,     // 720x480 RGBA Uint8ClampedArray (HD cards & converter)
    detailPixels: null,     // 960x640 RGBA Uint8ClampedArray (Full HD detail compare)
    thumbPixels: null,      // 72x36 RGBA Uint8ClampedArray (Z5 camera menu thumbnail)
    activeDetailId: null,
    comparePos: 0.5,
    convMode: 'convert_publish', // 'local' | 'convert_publish' | 'publish_only'
    convItem: null,         // { file, ext, parsed, table, grid }
    busy: false
  };

  const $ = id => document.getElementById(id);

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function formatSize(bytes) {
    if (!bytes) return '-';
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MiB';
    return (bytes / 1024).toFixed(1) + ' KB';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function cropImageToRgba(img, w, h, focusY) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const scale = Math.max(w / img.width, h / img.height);
    const sw = w / scale;
    const sh = h / scale;
    const fy = typeof focusY === 'number' ? focusY : (img.height > img.width ? 0.24 : 0.5);
    const sx = (img.width - sw) / 2;
    const sy = Math.max(0, Math.min(img.height - sh, (img.height - sh) * fy));
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  }

  function getBuiltInSamples() {
    return (window.Z5_BUILTIN_SAMPLES || []).slice();
  }

  function renderSampleSwitcher(customCredit) {
    const box = $('sample-switcher');
    if (!box) return;
    const samples = getBuiltInSamples();
    box.innerHTML = '';
    for (const s of samples) {
      const btn = document.createElement('button');
      btn.className = 'sample-pill' + (state.activeSampleId === s.id ? ' active' : '');
      btn.textContent = s.label;
      btn.onclick = () => {
        state.activeSampleId = s.id;
        setGlobalSample(s.src, `${s.credit} · ${s.license}`, s.focusY);
      };
      box.appendChild(btn);
    }
    const active = samples.find(x => x.id === state.activeSampleId);
    $('sample-credit').textContent = customCredit || (active ? `${active.credit} · ${active.license}` : '自定义本地样片');
  }

  async function setGlobalSample(src, creditText, focusY) {
    const img = new Image();
    img.src = src;
    await img.decode();
    state.samplePixels = cropImageToRgba(img, CARD_W, CARD_H, focusY);
    state.detailPixels = cropImageToRgba(img, DETAIL_W, DETAIL_H, focusY);
    state.thumbPixels = cropImageToRgba(img, lutEngine.THUMB_W, lutEngine.THUMB_H, focusY);
    renderSampleSwitcher(creditText);
    renderGallery();
    renderConverterPreview();
    if (state.activeDetailId) renderDetailCompare();
  }

  /* ---------- L84 Binary Resolver (HTTP original / IndexedDB / On-the-fly C140 build) ---------- */
  async function resolveL84Bytes(lut, slotNum, onProgress) {
    // 1. Check IndexedDB cache / user upload
    const cacheKey = lut.l84Key || ('cache_l84_' + lut.id);
    const cached = await LocalR2.get(cacheKey);
    if (cached) {
      if (onProgress) onProgress(1, '从本地缓存读取 .L84 完成');
      return new Uint8Array(await cached.arrayBuffer());
    }

    // 2. If running over http/https and built-in original file exists, fetch exact project .L84
    if (lut.l84Url && (location.protocol === 'http:' || location.protocol === 'https:')) {
      try {
        if (onProgress) onProgress(0.3, '正在读取项目内置 ' + lut.l84Url + '...');
        const resp = await fetch(lut.l84Url);
        if (resp.ok) {
          const buf = await resp.arrayBuffer();
          const bytes = new Uint8Array(buf);
          await LocalR2.put(cacheKey, new Blob([bytes]));
          if (onProgress) onProgress(1, '读取完成');
          return bytes;
        }
      } catch {
        // Fallback to local generation below
      }
    }

    // 3. Offline file:// fallback: build real C140 .L84 from the exact 17^3 table using Z5 engine
    const table = LocalDB.getTable(lut);
    const head = await lutEngine.buildFile(table, lut.zh || lut.en, lut.en, state.thumbPixels);
    const full = await lutEngine.build64(
      { table, slot: slotNum || 1 },
      head,
      f => onProgress && onProgress(f * 0.85, `正在生成 L84 直查表 (${Math.round(f * 100)}%)...`),
      true
    );
    if (onProgress) onProgress(0.92, '正在拟合 Z5 四档取景参数...');
    await new Promise(r => setTimeout(r, 10));
    const bytes = window.buildC140(full);
    window.Z5_WRITE_NAME24(bytes, lut.zh || lut.en, lut.en);
    await LocalR2.put(cacheKey, new Blob([bytes]));
    if (onProgress) onProgress(1, 'L84 生成完成');
    return bytes;
  }

  /* ---------- Navigation ---------- */
  function switchView(view) {
    state.view = view;
    document.querySelectorAll('.nav-tab').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    document.querySelectorAll('.view-panel').forEach(p => p.classList.toggle('active', p.id === 'view-' + view));
    if (view === 'gallery') renderGallery();
    if (view === 'converter') renderConverterPreview();
  }

  /* ---------- Gallery Rendering ---------- */
  function renderCategoryBar() {
    const bar = $('category-bar');
    bar.innerHTML = '';
    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.className = 'cat-pill' + (state.category === cat.id ? ' active' : '');
      btn.textContent = cat.label;
      btn.onclick = () => {
        state.category = cat.id;
        renderCategoryBar();
        renderGallery();
      };
      bar.appendChild(btn);
    }
  }

  function getFilteredLuts() {
    let list = LocalDB.getAllLuts();
    if (state.category === 'mine') {
      list = list.filter(x => x.isUserUpload);
    } else if (state.category !== 'all') {
      list = list.filter(x => x.category === state.category);
    }
    const q = state.query.trim().toLowerCase();
    if (q) {
      list = list.filter(x =>
        (x.zh || '').toLowerCase().includes(q) ||
        (x.en || '').toLowerCase().includes(q) ||
        (x.desc || '').toLowerCase().includes(q) ||
        (x.author || '').toLowerCase().includes(q)
      );
    }
    if (state.sort === 'downloads') list.sort((a, b) => b.downloads - a.downloads);
    else if (state.sort === 'likes') list.sort((a, b) => b.likes - a.likes);
    else list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || (b.isUserUpload ? 1 : -1));
    return list;
  }

  function updateHeroStats() {
    const all = LocalDB.getAllLuts();
    $('stat-total').textContent = all.length;
    $('stat-downloads').textContent = all.reduce((s, x) => s + x.downloads, 0).toLocaleString();
    $('stat-likes').textContent = all.reduce((s, x) => s + x.likes, 0).toLocaleString();
    $('basket-count').textContent = LocalDB.getBasket().length;
  }

  function renderGallery() {
    updateHeroStats();
    const grid = $('lut-grid');
    const list = getFilteredLuts();
    const basketIds = new Set(LocalDB.getBasket().map(x => x.lutId));

    if (!list.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">没有找到匹配的 LUT 预设，试试切换分类或前往「在线转换 & 投稿」上传你的第一个预设。</div>`;
      return;
    }

    grid.innerHTML = '';
    for (const item of list) {
      const card = document.createElement('article');
      card.className = 'lut-card';
      const inBasket = basketIds.has(item.id);
      card.innerHTML = `
        <div class="card-preview-wrap">
          <canvas width="${CARD_W}" height="${CARD_H}"></canvas>
          <div class="preview-badges">
            <span class="cat-tag">${CAT_LABEL[item.category] || '自定义'}</span>
            <div class="format-tags">
              <span class="fmt-tag fmt-l84">L84</span>
              <span class="fmt-tag fmt-src">${item.sourceExt || 'CUBE'}</span>
            </div>
          </div>
          <span class="preview-hint">按住对比原图 · 点击看详情</span>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <div>
              <h3 class="card-title">${escapeHtml(item.zh || item.en)}</h3>
              <div class="card-en">${escapeHtml(item.en || '')}</div>
            </div>
          </div>
          <p class="card-desc">${escapeHtml(item.desc || '')}</p>
          <div class="card-meta">
            <span>by ${escapeHtml(item.author || 'Z5 社区')}</span>
            <span>⬇ ${item.downloads.toLocaleString()}</span>
          </div>
          <div class="card-actions">
            <button class="like-btn ${item.liked ? 'liked' : ''}">♥ ${item.likes}</button>
            <div class="spacer"></div>
            <button class="btn-sm basket-toggle">${inBasket ? '✓ 已在篮中' : '+ 装卡篮'}</button>
            <button class="btn-sm btn-primary open-detail">详情 / 下载</button>
          </div>
        </div>
      `;

      // Render real-time LUT preview on canvas
      const canvas = card.querySelector('canvas');
      if (state.samplePixels) {
        const ctx = canvas.getContext('2d');
        const table = LocalDB.getTable(item);
        const graded = lutEngine.lutRgb(table, state.samplePixels, new Uint8ClampedArray(state.samplePixels.length));
        const gradedImg = new ImageData(graded, CARD_W, CARD_H);
        const origImg = new ImageData(state.samplePixels, CARD_W, CARD_H);
        ctx.putImageData(gradedImg, 0, 0);

        let held = false;
        let holdTimer = null;
        const wrap = card.querySelector('.card-preview-wrap');
        wrap.onpointerdown = () => {
          held = false;
          holdTimer = setTimeout(() => {
            held = true;
            ctx.putImageData(origImg, 0, 0);
          }, 150);
        };
        const restore = () => {
          clearTimeout(holdTimer);
          ctx.putImageData(gradedImg, 0, 0);
        };
        wrap.onpointerup = () => {
          const wasHeld = held;
          restore();
          if (!wasHeld) openDetailModal(item.id);
        };
        wrap.onpointerleave = wrap.onpointercancel = restore;
      }

      card.querySelector('.card-title').onclick = () => openDetailModal(item.id);
      card.querySelector('.open-detail').onclick = () => openDetailModal(item.id);
      card.querySelector('.like-btn').onclick = () => {
        const liked = LocalDB.toggleLike(item.id);
        toast(liked ? `已点赞「${item.zh}」` : `已取消点赞`);
        renderGallery();
      };
      card.querySelector('.basket-toggle').onclick = () => {
        if (inBasket) {
          LocalDB.removeFromBasket(item.id);
          toast(`已从装卡篮移除「${item.zh}」`);
        } else {
          const res = LocalDB.addToBasket(item.id);
          toast(res.ok ? `已加入装卡篮（默认 ${res.slot}.L84）` : res.reason);
        }
        renderGallery();
      };

      grid.appendChild(card);
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  /* ---------- Detail Modal & Before/After Slider ---------- */
  function openDetailModal(id) {
    const item = LocalDB.getLutById(id);
    if (!item) return;
    state.activeDetailId = id;
    state.comparePos = 0.5;
    $('dm-title').textContent = item.zh || item.en;
    $('dm-en').textContent = item.en || '';
    $('dm-desc').textContent = item.desc || '';
    $('dm-cat').textContent = CAT_LABEL[item.category] || '自定义';
    $('dm-author').textContent = item.author || 'Z5 社区';
    $('dm-license').textContent = item.license || 'MIT';
    $('dm-src-fmt').textContent = `${item.sourceExt || 'CUBE'} (${formatSize(item.sourceSize)})`;
    $('dm-l84-size').textContent = item.l84Size ? formatSize(item.l84Size) : '按需实时生成 (~4.06 MiB)';
    $('dm-downloads').textContent = item.downloads.toLocaleString();
    $('dm-date').textContent = item.createdAt || '-';
    $('dm-likes').textContent = item.likes;
    $('dm-like-btn').classList.toggle('liked', !!item.liked);
    $('dm-slot-select').value = String(item.builtinSlot || 1);
    $('dm-progress-wrap').classList.remove('show');
    updateDetailBasketButton(id);
    renderDetailCompare();
    $('detail-modal').classList.add('open');
  }

  function updateDetailBasketButton(id) {
    const inBasket = LocalDB.getBasket().some(x => x.lutId === id);
    $('dm-basket-btn').textContent = inBasket ? '✓ 已在 Z5 装卡篮（点击移除）' : '+ 加入 Z5 装卡篮';
  }

  function renderDetailCompare() {
    const item = LocalDB.getLutById(state.activeDetailId);
    if (!item || !state.detailPixels) return;
    const beforeCtx = $('dm-before').getContext('2d');
    const afterCtx = $('dm-after').getContext('2d');
    const table = LocalDB.getTable(item);
    const graded = lutEngine.lutRgb(table, state.detailPixels, new Uint8ClampedArray(state.detailPixels.length));
    beforeCtx.putImageData(new ImageData(state.detailPixels, DETAIL_W, DETAIL_H), 0, 0);
    afterCtx.putImageData(new ImageData(graded, DETAIL_W, DETAIL_H), 0, 0);
    applyCompareSlider(state.comparePos);
  }

  function applyCompareSlider(ratio) {
    const r = Math.max(0.02, Math.min(0.98, ratio));
    state.comparePos = r;
    const pct = (r * 100).toFixed(2) + '%';
    $('compare-after-wrap').style.clipPath = `inset(0 0 0 ${pct})`;
    $('compare-divider').style.left = pct;
  }

  function initCompareSlider() {
    const stage = $('compare-stage');
    let dragging = false;
    const move = e => {
      const rect = stage.getBoundingClientRect();
      applyCompareSlider((e.clientX - rect.left) / rect.width);
    };
    stage.onpointerdown = e => {
      dragging = true;
      stage.setPointerCapture(e.pointerId);
      move(e);
    };
    stage.onpointermove = e => { if (dragging) move(e); };
    stage.onpointerup = stage.onpointercancel = () => { dragging = false; };
  }

  /* ---------- Converter & Publish Workspace ---------- */
  async function readLutFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'cube') return { ext, parsed: lutEngine.parseCube(await file.text()) };
    if (ext === '3dl') return { ext, parsed: lutEngine.parse3dl(await file.text()) };
    if (ext === 'wl3' || ext === 'wl3l' || ext === 'l84') return { ext, parsed: lutEngine.parseWl3(await file.arrayBuffer()) };
    if (ext === 'png') {
      const bmp = await createImageBitmap(file, { colorSpaceConversion: 'none' });
      try {
        if (bmp.width < 8 || bmp.width !== bmp.height) throw new Error('PNG 必须是正方形 HaldCLUT 色表');
        return { ext, parsed: lutEngine.parseHald(cropImageToRgba(bmp, bmp.width, bmp.height), bmp.width, bmp.height) };
      } finally {
        bmp.close();
      }
    }
    throw new Error('不支持的文件格式，请使用 .cube、.3dl、HaldCLUT PNG、.WL3 或 .L84');
  }

  function findDuplicateLut(table) {
    const all = LocalDB.getAllLuts();
    const len = table.length;
    const THRESHOLD = 154; // ~0.6 / 255 average RGB difference across all 4913 LUT nodes
    for (const existing of all) {
      const ref = LocalDB.getTable(existing);
      if (!ref || ref.length !== len) continue;
      let diffSum = 0;
      let same = true;
      for (let i = 0; i < len; i++) {
        diffSum += Math.abs(table[i] - ref[i]);
        if (i % 512 === 511 && diffSum / (i + 1) > THRESHOLD * 2.5) {
          same = false;
          break;
        }
      }
      if (same && diffSum / len <= THRESHOLD) return existing;
    }
    return null;
  }

  async function loadConverterFile(file) {
    try {
      const { ext, parsed } = await readLutFile(file);
      const duplicateOf = findDuplicateLut(parsed.table);
      state.convItem = { file, ext, parsed, table: parsed.table, grid: parsed.grid, duplicateOf };
      const stem = parsed.title || file.name.replace(/\.[^.]+$/, '');
      $('f-zh').value = (parsed.zh || stem).slice(0, 24);
      $('f-en').value = (parsed.en || stem.replace(/[^ -~]/g, '').trim() || 'Custom LUT').slice(0, 24);
      $('conv-file-meta').textContent = `已载入：${file.name} (${formatSize(file.size)})${parsed.note ? ' · ' + parsed.note : ''}`;
      renderConverterPreview();
      validateConverterForm();
      if (duplicateOf) {
        toast(`检测到重复 LUT：与「${duplicateOf.zh || duplicateOf.en}」色彩一致`);
      } else {
        toast('LUT 解析成功，已生成实时预览');
      }
    } catch (e) {
      $('conv-error').textContent = e.message;
      toast(e.message);
    }
  }

  function renderConverterPreview() {
    const canvas = $('conv-canvas');
    const ctx = canvas.getContext('2d');
    if (!state.samplePixels) return;
    const orig = new ImageData(state.samplePixels, CARD_W, CARD_H);
    if (!state.convItem) {
      ctx.putImageData(orig, 0, 0);
      canvas.onpointerdown = canvas.onpointerup = canvas.onpointerleave = null;
      return;
    }
    const graded = lutEngine.lutRgb(state.convItem.table, state.samplePixels, new Uint8ClampedArray(state.samplePixels.length));
    const gradedImg = new ImageData(graded, CARD_W, CARD_H);
    ctx.putImageData(gradedImg, 0, 0);
    canvas.onpointerdown = () => ctx.putImageData(orig, 0, 0);
    canvas.onpointerup = canvas.onpointerleave = canvas.onpointercancel = () => ctx.putImageData(gradedImg, 0, 0);
  }

  function setConvMode(mode) {
    state.convMode = mode;
    document.querySelectorAll('#conv-mode-switch .mode-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    const showCommunity = mode !== 'local';
    const showSlot = mode !== 'publish_only';
    document.querySelectorAll('[data-field-group="community"]').forEach(el => {
      el.classList.toggle('is-hidden', !showCommunity);
    });
    document.querySelectorAll('[data-field-group="slot"]').forEach(el => {
      el.classList.toggle('is-hidden', !showSlot);
    });
    const hints = {
      local: '只把文件转成 Z5 能用的 .L84 下载到电脑，不会公开分享。',
      convert_publish: '转成 .L84 下载给自己用，同时把源文件和 .L84 一起分享到社区。',
      publish_only: '不用等转换，直接把你手里的 LUT 文件快速分享到社区。'
    };
    $('conv-mode-hint').innerHTML = hints[mode] || '';
    validateConverterForm();
  }

  function validateConverterForm() {
    const hasFile = !!state.convItem;
    const zh = $('f-zh').value.trim();
    const en = $('f-en').value.trim();
    const slot = Number($('f-slot').value) || 1;
    let err = '';
    if (hasFile) {
      const dup = state.convItem.duplicateOf;
      if (dup && state.convMode !== 'local') {
        err = `检测到重复 LUT：与社区已有的「${dup.zh || dup.en}」色彩一致，请勿重复发布（可切换为「本地转换下载」自己使用）`;
      } else {
        err = lutEngine.checkZh(zh) || lutEngine.checkEn(en) || (!zh && !en ? '请至少填写中文名或英文名' : '');
      }
    }
    $('conv-error').textContent = err;
    const btn = $('btn-conv-submit');
    if (state.convMode === 'local') btn.textContent = `本地转换并下载 ${slot}.L84`;
    else if (state.convMode === 'convert_publish') btn.textContent = `转换并发布到社区（同时下载 ${slot}.L84）`;
    else btn.textContent = '单纯发布到社区（秒传，不转换）';
    btn.disabled = !(hasFile && !err && !state.busy);
  }

  async function runConversion() {
    if (!state.convItem || state.busy) return;
    state.busy = true;
    validateConverterForm();
    const mode = state.convMode;
    const wrap = $('conv-progress-wrap');
    const fill = $('conv-progress-fill');
    const txt = $('conv-progress-text');
    wrap.classList.add('show');
    fill.style.width = '8%';

    try {
      const zh = $('f-zh').value.trim() || $('f-en').value.trim();
      const en = $('f-en').value.trim() || 'CUSTOM';
      const slot = Number($('f-slot').value) || 1;
      let l84Blob = null;

      if (mode !== 'publish_only') {
        if (state.convItem.ext === 'l84') {
          l84Blob = state.convItem.file;
          fill.style.width = '85%';
        } else {
          const it = { table: state.convItem.table, grid: state.convItem.grid, slot };
          txt.textContent = '正在生成文件头与 72×36 机内缩略图...';
          const head = await lutEngine.buildFile(it.table, zh, en, state.thumbPixels);
          const full = await lutEngine.build64(it, head, f => {
            fill.style.width = Math.round(10 + f * 72) + '%';
            txt.textContent = `正在构建 L84 色彩查表 (${Math.round(f * 100)}%)...`;
          }, true);

          fill.style.width = '88%';
          txt.textContent = '正在执行四档取景参数拟合...';
          await new Promise(r => setTimeout(r, 15));
          const bytes = window.buildC140(full);
          window.Z5_WRITE_NAME24(bytes, zh, en);
          l84Blob = new Blob([bytes]);
        }
      }

      if (mode === 'local') {
        fill.style.width = '100%';
        triggerDownload(l84Blob, `${slot}.L84`);
        toast(`已生成并下载 ${slot}.L84 (${formatSize(l84Blob.size)})`);
        txt.textContent = '本地转换完成！';
      } else {
        fill.style.width = '94%';
        txt.textContent = mode === 'publish_only'
          ? '正在直接上传源文件并发布到社区...'
          : '正在上传源文件与 .L84 到云端并发布到社区...';
        await LocalDB.publishLut({
          zh,
          en,
          category: $('f-cat').value,
          desc: $('f-desc').value.trim(),
          license: $('f-license').value,
          author: $('f-author').value.trim() || 'Z5 摄影师',
          sourceExt: state.convItem.ext,
          sourceName: state.convItem.file.name,
          sourceBlob: state.convItem.file,
          l84Blob,
          table: state.convItem.table
        });
        fill.style.width = '100%';
        if (mode === 'convert_publish' && l84Blob) {
          triggerDownload(l84Blob, `${slot}.L84`);
          toast(`「${zh}」已发布到社区（双文件已保留），并同步下载 ${slot}.L84`);
        } else {
          toast(`「${zh}」已直接发布到社区`);
        }
        state.category = 'all';
        state.sort = 'newest';
        document.querySelectorAll('.sort-btn').forEach(b => b.classList.toggle('active', b.dataset.sort === 'newest'));
        renderCategoryBar();
        switchView('gallery');
        txt.textContent = '发布完成！';
      }
    } catch (e) {
      $('conv-error').textContent = e.message;
      toast('操作失败：' + e.message);
    } finally {
      state.busy = false;
      validateConverterForm();
    }
  }

  /* ---------- 16-Slot Z5 Card Basket Drawer ---------- */
  function renderBasket() {
    const basket = LocalDB.getBasket();
    $('basket-count').textContent = basket.length;
    const listEl = $('basket-list');
    const errEl = $('basket-error');
    const exportBtn = $('basket-export');

    if (!basket.length) {
      listEl.innerHTML = `<div class="empty-state">装卡篮还是空的。<br><small>在社区卡片点击「+ 装卡篮」，最多选 16 款一键打包进 Z5 存储卡。</small></div>`;
      errEl.textContent = '';
      exportBtn.disabled = true;
      return;
    }

    const slotCounts = {};
    basket.forEach(b => { slotCounts[b.slot] = (slotCounts[b.slot] || 0) + 1; });
    const hasDup = Object.values(slotCounts).some(c => c > 1);
    errEl.textContent = hasDup ? '存在重复的卡槽编号，请为每款预设选择不同的 1~16 号槽位。' : '';
    exportBtn.disabled = hasDup || state.busy;

    listEl.innerHTML = '';
    for (const entry of basket) {
      const lut = LocalDB.getLutById(entry.lutId);
      if (!lut) continue;
      const row = document.createElement('div');
      row.className = 'basket-item';
      row.innerHTML = `
        <select class="basket-slot-select" style="width:92px"></select>
        <div class="basket-item-info">
          <strong>${escapeHtml(lut.zh || lut.en)}</strong>
          <small>${escapeHtml(lut.en || '')} · ${CAT_LABEL[lut.category] || '自定义'}</small>
        </div>
        <button class="btn-ghost btn-sm remove-btn">移除</button>
      `;
      const sel = row.querySelector('select');
      for (let i = 1; i <= 16; i++) sel.add(new Option(`${i}.L84`, String(i)));
      sel.value = String(entry.slot);
      sel.onchange = () => {
        LocalDB.updateBasketSlot(entry.lutId, Number(sel.value));
        renderBasket();
      };
      row.querySelector('.remove-btn').onclick = () => {
        LocalDB.removeFromBasket(entry.lutId);
        renderBasket();
        renderGallery();
      };
      listEl.appendChild(row);
    }
  }

  async function exportBasketZip() {
    const basket = LocalDB.getBasket();
    if (!basket.length || state.busy) return;
    state.busy = true;
    renderBasket();
    const wrap = $('basket-progress-wrap');
    const fill = $('basket-progress-fill');
    const txt = $('basket-progress-text');
    wrap.classList.add('show');

    try {
      const files = [];
      for (let idx = 0; idx < basket.length; idx++) {
        const entry = basket[idx];
        const lut = LocalDB.getLutById(entry.lutId);
        if (!lut) continue;
        const bytes = await resolveL84Bytes(lut, entry.slot, (f, msg) => {
          const overall = (idx + f) / basket.length;
          fill.style.width = Math.round(overall * 100) + '%';
          txt.textContent = `[${idx + 1}/${basket.length}] ${lut.zh} · ${msg}`;
        });
        files.push({
          name: `LUT/${entry.slot}.L84`,
          crc: lutEngine.crc32(bytes),
          data: new Blob([bytes])
        });
        LocalDB.incrementDownload(lut.id);
      }
      txt.textContent = '正在打包 Z5-LUT.zip...';
      const zipBlob = lutEngine.zip(files, true);
      triggerDownload(zipBlob, 'Z5-LUT.zip');
      toast(`已打包 ${files.length} 款预设，解压即可放入 Z5 卡槽 1`);
      renderGallery();
    } catch (e) {
      $('basket-error').textContent = '打包失败：' + e.message;
    } finally {
      state.busy = false;
      wrap.classList.remove('show');
      renderBasket();
    }
  }

  /* ---------- Init ---------- */
  function initSlotSelects() {
    for (const id of ['f-slot', 'dm-slot-select']) {
      const sel = $(id);
      for (let i = 1; i <= 16; i++) sel.add(new Option(`${i}.L84`, String(i)));
    }
    $('f-slot').value = '11';
    $('f-author').value = LocalDB.getState().authorName || 'Z5 摄影师';
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach(btn => {
      btn.onclick = () => switchView(btn.dataset.view);
    });
    $('brand-home').onclick = () => switchView('gallery');
    $('hero-go-convert').onclick = () => switchView('converter');

    $('search-input').oninput = e => {
      state.query = e.target.value;
      renderGallery();
    };
    document.querySelectorAll('.sort-btn').forEach(btn => {
      btn.onclick = () => {
        state.sort = btn.dataset.sort;
        document.querySelectorAll('.sort-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderGallery();
      };
    });

    // Global sample photo replacement
    const pickSample = () => $('global-sample-input').click();
    $('global-sample-btn').onclick = pickSample;
    $('conv-change-sample').onclick = pickSample;
    $('global-sample-input').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      try {
        state.activeSampleId = 'custom';
        await setGlobalSample(url, '自定义样片：' + file.name);
        toast('全局预览样片已更新');
      } finally {
        URL.revokeObjectURL(url);
        e.target.value = '';
      }
    };

    // Detail modal actions
    $('dm-close').onclick = () => $('detail-modal').classList.remove('open');
    $('detail-modal').onclick = e => {
      if (e.target === $('detail-modal')) $('detail-modal').classList.remove('open');
    };
    $('dm-like-btn').onclick = () => {
      if (!state.activeDetailId) return;
      const liked = LocalDB.toggleLike(state.activeDetailId);
      const item = LocalDB.getLutById(state.activeDetailId);
      $('dm-likes').textContent = item.likes;
      $('dm-like-btn').classList.toggle('liked', liked);
      renderGallery();
    };
    $('dm-basket-btn').onclick = () => {
      if (!state.activeDetailId) return;
      const inBasket = LocalDB.getBasket().some(x => x.lutId === state.activeDetailId);
      if (inBasket) {
        LocalDB.removeFromBasket(state.activeDetailId);
        toast('已从装卡篮移除');
      } else {
        const res = LocalDB.addToBasket(state.activeDetailId);
        toast(res.ok ? `已加入装卡篮（${res.slot}.L84）` : res.reason);
      }
      updateDetailBasketButton(state.activeDetailId);
      renderGallery();
    };
    $('dm-dl-l84').onclick = async () => {
      const item = LocalDB.getLutById(state.activeDetailId);
      if (!item || state.busy) return;
      state.busy = true;
      const slot = Number($('dm-slot-select').value) || 1;
      const wrap = $('dm-progress-wrap');
      const fill = $('dm-progress-fill');
      const txt = $('dm-progress-text');
      wrap.classList.add('show');
      try {
        const bytes = await resolveL84Bytes(item, slot, (f, msg) => {
          fill.style.width = Math.round(f * 100) + '%';
          txt.textContent = msg;
        });
        triggerDownload(new Blob([bytes]), `${slot}.L84`);
        LocalDB.incrementDownload(item.id);
        $('dm-downloads').textContent = LocalDB.getLutById(item.id).downloads.toLocaleString();
        renderGallery();
        toast(`已下载 ${slot}.L84（放入存储卡 LUT 文件夹即可）`);
      } catch (e) {
        toast('下载失败：' + e.message);
      } finally {
        state.busy = false;
        setTimeout(() => wrap.classList.remove('show'), 800);
      }
    };
    $('dm-dl-src').onclick = async () => {
      const item = LocalDB.getLutById(state.activeDetailId);
      if (!item) return;
      let blob = null;
      if (item.sourceUrl) {
        try {
          const resp = await fetch(item.sourceUrl);
          if (resp.ok) blob = await resp.blob();
        } catch {}
      }
      if (!blob && item.sourceKey) {
        blob = await LocalR2.get(item.sourceKey);
      }
      if (!blob) {
        const cubeText = window.Z5_TABLE_TO_CUBE(LocalDB.getTable(item), item.en || item.zh);
        blob = new Blob([cubeText], { type: 'text/plain;charset=utf-8' });
      }
      triggerDownload(blob, item.sourceName || `${item.en || 'lut'}.cube`);
      LocalDB.incrementDownload(item.id);
      $('dm-downloads').textContent = LocalDB.getLutById(item.id).downloads.toLocaleString();
      renderGallery();
      toast(`已下载源文件：${item.sourceName || 'lut.cube'}`);
    };

    // Converter dropzone & buttons
    const dz = $('conv-dropzone');
    dz.onclick = () => $('conv-file-input').click();
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = e => {
      e.preventDefault();
      dz.classList.remove('over');
      if (e.dataTransfer.files[0]) loadConverterFile(e.dataTransfer.files[0]);
    };
    $('conv-file-input').onchange = e => {
      if (e.target.files[0]) loadConverterFile(e.target.files[0]);
      e.target.value = '';
    };
    $('conv-load-demo').onclick = () => {
      const seed = LocalDB.getAllLuts()[0];
      if (!seed) return;
      const cubeText = window.Z5_TABLE_TO_CUBE(LocalDB.getTable(seed), 'Demo Cinematic');
      const demoFile = new File([cubeText], 'demo-cinematic.cube', { type: 'text/plain' });
      loadConverterFile(demoFile);
    };
    document.querySelectorAll('#conv-mode-switch .mode-btn').forEach(btn => {
      btn.onclick = () => setConvMode(btn.dataset.mode);
    });
    $('f-zh').oninput = $('f-en').oninput = $('f-slot').onchange = validateConverterForm;
    $('btn-conv-submit').onclick = runConversion;

    // Basket drawer
    $('open-basket').onclick = () => {
      renderBasket();
      $('basket-drawer').classList.add('open');
    };
    $('close-basket').onclick = () => $('basket-drawer').classList.remove('open');
    $('basket-drawer').onclick = e => {
      if (e.target === $('basket-drawer')) $('basket-drawer').classList.remove('open');
    };
    $('basket-clear').onclick = () => {
      LocalDB.clearBasket();
      renderBasket();
      renderGallery();
      toast('装卡篮已清空');
    };
    $('basket-export').onclick = exportBasketZip;
  }

  async function boot() {
    initSlotSelects();
    initCompareSlider();
    renderCategoryBar();
    bindEvents();
    setConvMode('convert_publish');
    const isCloud = await LocalDB.initCloud();
    const pill = document.querySelector('.offline-pill');
    if (pill && isCloud) {
      pill.innerHTML = '<span class="offline-dot"></span>在线运行 · Cloudflare D1 + R2';
      pill.title = '已连接 Cloudflare D1 数据库与 R2 对象存储';
    }
    const samples = getBuiltInSamples();
    const initial = samples[0];
    state.activeSampleId = initial.id;
    await setGlobalSample(initial.src, `${initial.credit} · ${initial.license}`, initial.focusY);
  }

  boot();
})();
