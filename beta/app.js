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
    convMode: 'local',
    format: 'l84',
    loadVersion: 0,
    convItem: null,         // { file, ext, parsed, table, grid }
    busy: false
  };

  const $ = id => document.getElementById(id);

  const slotName = (number, camera = LocalDB.getCamera()) => camera === 'Z30'
    ? 'LUT' + String(number).padStart(2, '0') + '.YF4' : number + '.L84';

  async function readYF4(item) {
    const key='yf4_'+item.id;
    let blob=await LocalR2.get(key);
    if(!blob){
      const src=await sourceOf(item);
      blob=await window.buildYF4(src,item.en.slice(0,32),false,toast,new AbortController().signal);
      await LocalR2.put(key,blob);
    }
    if (blob?.size !== 17306112 || await blob.slice(0, 4).text() !== 'ZYF4')
      throw new Error('YF4 文件读取失败，请稍后重试。');
    return blob;
  }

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

    const {table,grid}=lutEngine.parseCube(await (await sourceOf(lut)).text());
    const head = await lutEngine.buildFile(table, lut.zh || lut.en, lut.en, state.thumbPixels);
    const full = await lutEngine.build64(
      { table, grid, slot: slotNum || 1 },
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
    if (state.converting && view !== state.view) return toast('请等待当前任务完成，或先取消转换。');
    const user=Accounts.current();
    if(view==='publish'&&!user)return showAuth('login','publish');
    state.view=view;
    $('my-profile').textContent=user?'我的主页':'登录 / 注册';
    $('byline').textContent=user?.name||'';
    const profile=view==='profile',gallery=view==='gallery';
    document.querySelectorAll('.nav-tab').forEach(b=>b.classList.toggle('active',b=== $('my-profile')?profile:b.dataset.view===view));
    $('view-gallery').classList.toggle('active',gallery||profile);
    $('view-converter').classList.toggle('active',!gallery&&!profile);
    $('profile').hidden=!profile;
    document.querySelectorAll('.hero,.sample-strip,.toolbar').forEach(el=>el.hidden=profile);
    window.scrollTo(0,0);
    if(gallery||profile)return renderGallery();
    const publish = view === 'publish';
    const yf4 = !publish && state.format === 'yf4';
    $('format-choice').classList.toggle('is-hidden', publish);
    $('cube-workspace').classList.toggle('is-hidden', yf4);
    $('view-z30').classList.toggle('is-hidden', !yf4);
    document.querySelectorAll('[data-format]').forEach(b => {
      b.classList.toggle('active', b.dataset.format === state.format);
      b.setAttribute('aria-pressed', String(b.dataset.format === state.format));
    });
    const mode = publish ? 'publish' : 'local';
    if (mode !== state.convMode) {
      // A private conversion must never silently become a submission.
      state.loadVersion++;
      state.convItem = null;
      $('conv-file-meta').textContent = '请选择文件';
      $('f-zh').value = $('f-en').value = '';
      $('conv-progress-wrap').classList.remove('show');
    }
    state.convMode = mode;
    document.querySelectorAll('[data-field-group]').forEach(el => {
      el.classList.toggle('is-hidden', (el.dataset.fieldGroup === 'community') !== publish);
    });
    $('conv-file-input').accept = publish ? '.cube' : '.cube,.3dl,.png,.wl3,.wl3l,.l84';
    $('accepted-types').textContent = publish ? '标准 3D .cube 文件 · 2–65 阶 · 最大 32 MiB' : '支持 .cube / .3dl / HaldCLUT PNG / .WL3 / .L84';
    $('workspace-title').textContent = publish ? '2. 填写投稿信息' : '2. 设置 Z5 名称和槽位';
    $('conv-mode-hint').textContent = publish
      ? '离线投稿仅保存在当前浏览器，自动归入你的主页。相机文件在下载时生成。'
      : '仅在本机转换，不会上传。下载后放入 SD 卡的 /LUT/ 文件夹。';
    renderConverterPreview();
    validateConverterForm();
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
        if(cat.id==='mine')return $('my-profile').click();
        state.category = cat.id;
        renderCategoryBar();
        renderGallery();
      };
      bar.appendChild(btn);
    }
  }

  function getFilteredLuts() {
    let list = LocalDB.getAllLuts();
    if(state.view==='profile')return list.filter(x=>x.authorId===profileId);
    if (state.category === 'mine') {
      list = list.filter(x => x.authorId===Accounts.current()?.id);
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
    else list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || Number(b.isUserUpload) - Number(a.isUserUpload));
    return list;
  }

  function updateHeroStats() {
    const all = LocalDB.getAllLuts();
    $('stat-total').textContent = all.length;
    $('stat-downloads').textContent = all.reduce((s, x) => s + x.downloads, 0).toLocaleString();
    $('stat-likes').textContent = all.reduce((s, x) => s + x.likes, 0).toLocaleString();
    $('basket-count').textContent = LocalDB.getBasket().length;
  }

  function refreshCamera() {
    $('basket-count').textContent = LocalDB.getBasket().length;
    const camera = LocalDB.getCamera();
    document.querySelectorAll('[data-camera]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.camera === camera));
    });
    $('open-basket').setAttribute('aria-label', '打开 ' + camera + ' 装卡篮');
    const basketIds = new Set(LocalDB.getBasket().map(x => x.lutId));

    document.querySelectorAll('.basket-toggle').forEach(button => {
      button.textContent = basketIds.has(button.dataset.id) ? '✓ ' + camera + ' 已选' : '+ ' + camera + ' 装卡篮';
    });
  }

  const previewObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected || !target.drawPreview) continue;
      previewObserver.unobserve(target);
      target.drawPreview();
      delete target.drawPreview;
    }
  }, { rootMargin: '320px' });

  function renderGallery() {
    updateHeroStats();
    const grid = $('lut-grid');
    const list = getFilteredLuts();
    if(state.view==='profile')profileSummary(list);
    previewObserver.disconnect();
    refreshCamera();
    if(!list.length&&state.view==='profile'){
      grid.innerHTML='<div class="empty-state">还没有发布作品。点击「＋ 投稿」，分享第一款预设吧。</div>';return;
    }
    if (!list.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">没有找到匹配的 LUT 预设，试试切换分类或前往「投稿」上传你的第一个预设。</div>`;
      return;
    }

    grid.innerHTML = '';
    for (const item of list) {
      const card = document.createElement('article');
      card.className = 'lut-card';

      card.innerHTML = `
        <div class="card-preview-wrap">
          <canvas width="${CARD_W}" height="${CARD_H}"></canvas>
          <div class="preview-badges">
            <span class="cat-tag">${CAT_LABEL[item.category] || '自定义'}</span>
            <div class="format-tags">
              <span class="fmt-tag fmt-yf4">YF4</span>
              <span class="fmt-tag fmt-l84">L84</span>
              <span class="fmt-tag fmt-src">${escapeHtml(item.sourceExt || 'CUBE')}</span>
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
            <button class="link author-link">${escapeHtml(item.author)} ›</button>
            <span>⬇ ${item.downloads.toLocaleString()}</span>
          </div>
          <div class="card-actions">
            <button class="like-btn ${item.liked ? 'liked' : ''}">♥ ${item.likes}</button>
            <div class="spacer"></div>
            <button class="btn-sm basket-toggle"></button>
            <button class="btn-sm btn-primary open-detail">详情 / 下载</button>
          </div>
        </div>
      `;

      // Render real-time LUT preview on canvas
      const canvas = card.querySelector('canvas');
      canvas.drawPreview = () => {
        if (!state.samplePixels) return;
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
      };
      previewObserver.observe(canvas);

      card.querySelector('.author-link').onclick=()=>openProfile(item.authorId);
      card.querySelector('.card-title').onclick = () => openDetailModal(item.id);
      card.querySelector('.open-detail').onclick = () => openDetailModal(item.id);
      card.querySelector('.like-btn').onclick = () => {
        const liked = LocalDB.toggleLike(item.id);
        toast(liked ? `已点赞「${item.zh}」` : `已取消点赞`);
        renderGallery();
      };
      const toggle = card.querySelector('.basket-toggle');
      toggle.dataset.id = item.id;
      toggle.onclick = () => {
        if (LocalDB.getBasket().some(x => x.lutId === item.id)) {
          LocalDB.removeFromBasket(item.id);
          toast(`已从装卡篮移除「${item.zh}」`);
        } else {
          const res = LocalDB.addToBasket(item.id);
          toast(res.ok ? `已加入装卡篮（默认 ${slotName(res.slot)}）` : res.reason);
        }
        refreshCamera();
      };

      grid.appendChild(card);
    }
    refreshCamera();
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
    $('dm-author').textContent=item.author+' ›';$('dm-author').onclick=()=>openProfile(item.authorId);
    $('dm-license').textContent = item.license || 'MIT';
    if (item.pack === 'z30') {
      const link = document.createElement('a');
      link.href='#';link.onclick=e=>{e.preventDefault();$('licenses').click()};
      link.textContent = '来源与许可';
      link.target = '_blank';
      link.rel = 'noopener';
      $('dm-license').replaceChildren(link);
    }
    $('dm-src-fmt').textContent = `${escapeHtml(item.sourceExt || 'CUBE')} (${formatSize(item.sourceSize)})`;
    $('dm-l84-size').textContent = item.l84Size ? formatSize(item.l84Size) : '按需实时生成 (~4.06 MiB)';
    $('dm-downloads').textContent = item.downloads.toLocaleString();
    $('dm-date').textContent = item.createdAt || '-';
    $('dm-likes').textContent = item.likes;
    $('dm-like-btn').classList.toggle('liked', !!item.liked);
    const select = $('dm-slot-select');
    select.replaceChildren();
    const basket = LocalDB.getBasket();
    const selected = basket.find(x => x.lutId === id);
    const preferred = item.builtinSlot || 1;
    let available;
    for (let i = 1; i <= 16; i++) {
      const used = basket.some(x => x.slot === i && x.lutId !== id);
      if (!used && !available) available = i;
      select.add(new Option(slotName(i) + (used ? ' · 已用' : ''), String(i)));
    }
    select.value = String(selected?.slot || (basket.some(x => x.slot === preferred) ? available : preferred) || 1);
    select.onchange = () => {
      const current = LocalDB.getBasket().find(x => x.lutId === id);
      if (!current) return;
      const next = Number(select.value);
      if (basket.some(x => x.slot === next && x.lutId !== id)) {
        select.value = String(current.slot);
        return toast('这个槽位已被占用，请选择其他编号。');
      }
      LocalDB.updateBasketSlot(id, next);
    };
    $('slot-label').textContent = LocalDB.getCamera() + ' 槽位';
    $('dm-progress-wrap').classList.remove('show');
    updateDetailBasketButton(id);
    renderDetailCompare();
    $('detail-modal').classList.add('open');
  }

  function updateDetailBasketButton(id) {
    const inBasket = LocalDB.getBasket().some(x => x.lutId === id);
    const camera = LocalDB.getCamera();
    $('dm-basket-btn').textContent = inBasket ? '✓ 已在 ' + camera + ' 装卡篮（移除）' : '+ 加入 ' + camera + ' 装卡篮';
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
    if (state.converting) return;
    const version = ++state.loadVersion;
    state.convItem = null;
    $('conv-progress-wrap').classList.remove('show');
    $('conv-file-meta').textContent = '正在读取…';
    validateConverterForm();
    renderConverterPreview();
    try {
      if (state.convMode === 'publish' && (!/\.cube$/i.test(file.name) || !file.size || file.size > 32 * 1024 ** 2))
        throw new Error('投稿需要原始 3D .cube 文件（最大 32 MiB）。');
      const { ext, parsed } = await readLutFile(file);
      if (version !== state.loadVersion) return;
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
      if (version !== state.loadVersion) return;
      $('conv-file-meta').textContent = '请选择文件';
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

  function validateConverterForm() {
    const hasFile = !!state.convItem;
    const zh = $('f-zh').value.trim();
    const en = $('f-en').value.trim();
    const slot = Number($('f-slot').value) || 1;
    let err = '';
    if (hasFile) {
      const dup = state.convItem.duplicateOf;
      if (dup && state.convMode !== 'local') {
        err = `检测到重复 LUT：与社区已有的「${dup.zh || dup.en}」色彩一致，请勿重复发布（可前往「转换」自行下载）`;
      } else {
        err = lutEngine.checkZh(zh) || lutEngine.checkEn(en) || (!zh && !en ? '请至少填写中文名或英文名' : '');
      }
    }
    $('conv-error').textContent = err;
    const btn = $('btn-conv-submit');
    if (state.convMode === 'local') btn.textContent = `本地转换并下载 ${slot}.L84`;
    else btn.textContent = '发布到我的主页';
    btn.disabled = !(hasFile && !err && !state.converting);
  }

  async function runConversion() {
    if (!state.convItem || state.converting || $('btn-conv-submit').disabled) return;
    state.converting = true;
    const publish = state.convMode === 'publish';
    const controls = document.querySelectorAll('#cube-workspace input, #cube-workspace select, #cube-workspace textarea, [data-format]');
    controls.forEach(el => el.disabled = true);
    validateConverterForm();
    const cancel = $('publish-cancel');
    const controller = new AbortController();
    cancel.onclick = () => controller.abort();
    let failure = '';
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

      if (!publish && state.convItem.ext === 'l84') {
        l84Blob = state.convItem.file;
        fill.style.width = '85%';
      } else if (!publish) {
        const it = { table: state.convItem.table, grid: state.convItem.grid, slot };
        txt.textContent = (publish ? '2/3 · Z5 · ' : '') + '正在生成机内缩略图…';
        const head = await lutEngine.buildFile(it.table, zh, en, state.thumbPixels);
        const full = await lutEngine.build64(it, head, f => {
          fill.style.width = Math.round(10 + f * 72) + '%';
          txt.textContent = (publish ? '2/3 · Z5 · ' : '') + `正在构建 L84 色彩查表 (${Math.round(f * 100)}%)...`;
        }, true);

        fill.style.width = '88%';
        txt.textContent = '正在执行四档取景参数拟合...';
        await new Promise(r => setTimeout(r, 15));
        const bytes = window.buildC140(full);
        window.Z5_WRITE_NAME24(bytes, zh, en);
        l84Blob = new Blob([bytes]);
      }
      if (!publish) {
        fill.style.width = '100%';
        triggerDownload(l84Blob, `${slot}.L84`);
        toast(`已生成并下载 ${slot}.L84 (${formatSize(l84Blob.size)})`);
        txt.textContent = '本地转换完成！';
      } else {
        fill.style.width = '94%';
        txt.textContent = '正在保存到本地主页…';
        await LocalDB.publishLut({
          zh,
          en,
          category: $('f-cat').value,
          desc: $('f-desc').value.trim(),
          license: $('f-license').value,

          sourceExt: state.convItem.ext,
          sourceName: state.convItem.file.name,
          sourceBlob: state.convItem.file,

          table: state.convItem.table
        });
        fill.style.width = '100%';
        toast('作品已发布到本地主页');
        state.converting = false;
        state.convItem = null;
        $('conv-file-meta').textContent = '请选择文件';
        $('search-input').value = state.query = '';
        state.category = 'all';
        state.sort = 'newest';
        document.querySelectorAll('.sort-btn').forEach(b => b.classList.toggle('active', b.dataset.sort === 'newest'));
        renderCategoryBar();
        openProfile(Accounts.current().id);
        txt.textContent = '发布完成！';
      }
    } catch (e) {
      failure = e.message;
      toast(failure);
      wrap.classList.remove('show');
    } finally {
      state.converting = false;
      cancel.classList.add('is-hidden');
      controls.forEach(el => el.disabled = false);
      validateConverterForm();
      if (failure) $('conv-error').textContent = failure;
    }
  }

  /* ---------- 16-Slot Camera Card Basket Drawer ---------- */
  function renderBasket() {
    const basket = LocalDB.getBasket();
    $('basket-count').textContent = basket.length;
    const camera = LocalDB.getCamera();
    $('basket-title').textContent = camera + ' 装卡篮 · ' + basket.length + '/16';
    $('basket-guide').textContent = '解压至 SD 卡根目录，文件位于 ' + (camera === 'Z30' ? '/Z30/LUT/' : '/LUT/');
    $('basket-export').textContent = '打包 ' + camera + '-LUT.zip';
    $('basket-clear').disabled = state.busy || !basket.length;
    const listEl = $('basket-list');
    const errEl = $('basket-error');
    const exportBtn = $('basket-export');

    if (!basket.length) {
      listEl.innerHTML = `<div class="empty-state">装卡篮还是空的。<br><small>在社区卡片点击「+ ${camera} 装卡篮」，最多选择 16 款预设。</small></div>`;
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
        <select class="basket-slot-select" aria-label="装卡槽位"></select>
        <div class="basket-item-info">
          <strong>${escapeHtml(lut.zh || lut.en)}</strong>
          <small>${escapeHtml(lut.en || '')} · ${CAT_LABEL[lut.category] || '自定义'}</small>
        </div>
        <button class="btn-ghost btn-sm remove-btn">移除</button>
      `;
      const sel = row.querySelector('select');
      for (let i = 1; i <= 16; i++) sel.add(new Option(slotName(i, camera), String(i)));
      sel.disabled = row.querySelector('.remove-btn').disabled = state.busy;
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
    const camera = LocalDB.getCamera();
    const zipName = camera + '-LUT.zip';
    let error = '';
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
        if (!lut) throw new Error('找不到篮中的预设，请刷新后重试。');
        const report = (f, msg) => {
          fill.style.width = Math.round((idx + f) * 100 / basket.length) + '%';
          txt.textContent = '[' + (idx + 1) + '/' + basket.length + '] ' + lut.zh + ' · ' + msg;
        };
        const yf4 = camera === 'Z30';
        report(0, '正在读取文件…');
        const data = yf4 ? await readYF4(lut) : new Blob([await resolveL84Bytes(lut, entry.slot, report)]);
        const name = (yf4 ? 'Z30/LUT/' : 'LUT/') + slotName(entry.slot, camera);
        files.push({ name, data, crc: lutEngine.crc32(new Uint8Array(await data.arrayBuffer())) });
        report(1, '已就绪');
      }
      txt.textContent = '正在打包 ' + zipName;
      triggerDownload(lutEngine.zip(files, true), zipName);
      basket.forEach(entry => LocalDB.incrementDownload(entry.lutId));
      toast('已打包 ' + files.length + ' 款预设，解压至 SD 卡根目录即可。');
      renderGallery();
    } catch (e) {
      error = '打包失败：' + e.message;
    } finally {
      state.busy = false;
      wrap.classList.remove('show');
      renderBasket();
      if (error) $('basket-error').textContent = error;
    }
  }

  /* ---------- Init ---------- */
  function initSlotSelects() {
    for (let i = 1; i <= 16; i++) $('f-slot').add(new Option(slotName(i, 'Z5'), String(i)));
    $('f-slot').value = '11';

  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab[data-view]').forEach(btn => {
      btn.onclick = () => switchView(btn.dataset.view);
    });
    $('brand-home').onclick = () => switchView('gallery');
    $('hero-go-convert').onclick = () => switchView('converter');
    $('hero-publish').onclick = () => switchView('publish');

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
      if (!state.activeDetailId || state.busy) return;
      const inBasket = LocalDB.getBasket().some(x => x.lutId === state.activeDetailId);
      if (inBasket) {
        LocalDB.removeFromBasket(state.activeDetailId);
        toast('已从装卡篮移除');
      } else {
        const res = LocalDB.addToBasket(state.activeDetailId, Number($('dm-slot-select').value));
        toast(res.ok ? `已加入装卡篮（${slotName(res.slot)}）` : res.reason);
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
    async function downloadAsset(kind) {
      const item = LocalDB.getLutById(state.activeDetailId);
      if (!item || state.busy) return;
      const yf4 = kind === 'yf4';
      const name = yf4 ? slotName($('dm-slot-select').value, 'Z30') : item.sourceName;
      const { sourceKey: key, sourceUrl: url } = item;
      const button = $(yf4 ? 'dm-dl-yf4' : 'dm-dl-src');
      state.busy = button.disabled = true;
      try {
        const blob=yf4?await readYF4(item):await sourceOf(item);
        if (!blob || blob.size !== (yf4 ? 17306112 : item.sourceSize))
          throw new Error('下载文件不完整，请稍后重试。');

        triggerDownload(blob, name);
        LocalDB.incrementDownload(item.id);
        if (state.activeDetailId === item.id)
          $('dm-downloads').textContent = LocalDB.getLutById(item.id).downloads.toLocaleString();
        renderGallery();
        toast(yf4 ? '请保存到 /Z30/LUT/' + name : '已下载 ' + name);
      } catch (error) {
        toast(error.message);
      } finally {
        state.busy = button.disabled = false;
      }
    }
    $('dm-dl-src').onclick = () => downloadAsset('source');
    $('dm-dl-yf4').onclick = () => downloadAsset('yf4');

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
    document.querySelectorAll('[data-format]').forEach(btn => {
      btn.onclick = () => {
        state.format = btn.dataset.format;
        switchView('converter');
      };
    });
    $('f-zh').oninput = $('f-en').oninput = $('f-slot').onchange = validateConverterForm;
    $('btn-conv-submit').onclick = runConversion;

    document.querySelectorAll('[data-camera]').forEach(btn => {
      btn.onclick = () => {
        if (state.busy || btn.dataset.camera === LocalDB.getCamera()) return;
        LocalDB.selectCamera(btn.dataset.camera);
        refreshCamera();
        toast('已切换到 ' + btn.dataset.camera + ' 装卡篮');
      };
    });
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
    community.then(()=>{
      if(state.view==='gallery'||state.view==='profile')renderGallery();
    });

    switchView('gallery');
    const samples = getBuiltInSamples();
    const initial = samples[0];
    state.activeSampleId = initial.id;
    await setGlobalSample(initial.src, `${initial.credit} · ${initial.license}`, initial.focusY);
  }

  let profileId=null,authMode,afterLogin;
  const dialog=$('account-dialog');
  function showAuth(mode,next){
    authMode=mode;afterLogin=next;
    const edit=mode==='edit',login=mode==='login',me=Accounts.current();
    $('auth-form').reset();
    $('auth-error').textContent='';
    $('auth-heading').textContent=edit?'编辑个人资料':login?'欢迎回来':'创建个人主页';
    $('confirm').textContent=edit?'保存资料':login?'登录':'注册并登录';
    $('toggle-auth').textContent=login?'没有账号？立即注册':'已有账号？去登录';
    $('toggle-auth').hidden=edit;
    $('user-field').hidden=login;
    $('bio-field').hidden=login;
    $('login-field').hidden=$('password-field').hidden=edit;
    $('pass').autocomplete=login?'current-password':'new-password';
    if(edit){$('username').value=me.name;$('bio').value=me.bio;}
    if(!dialog.open)dialog.showModal();
    $(login?'login-id':'username').focus();
  }
  $('toggle-auth').onclick=()=>showAuth(authMode==='login'?'register':'login',afterLogin);
  $('dismiss').onclick=()=>dialog.close();
  $('auth-form').onsubmit=async e=>{
    e.preventDefault();
    if($('confirm').disabled)return;
    const buttons=dialog.querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    try{
      await Accounts.sign(authMode,$('login-id').value,$('pass').value,$('username').value,$('bio').value);
      dialog.close();$('pass').value='';
      if(afterLogin==='publish')switchView('publish');
      else openProfile(Accounts.current().id);
      toast(authMode==='edit'?'资料已更新':'已登录 · '+Accounts.current().name);
    }catch(err){$('auth-error').textContent=err.message;}
    finally{buttons.forEach(b=>b.disabled=false);}
  };
  function openProfile(id){
    if(state.converting)return toast('请等待当前任务完成');
    $('detail-modal').classList.remove('open');state.activeDetailId=null;
    profileId=id;switchView('profile');
  }
  function profileSummary(list){
    const own=profileId===Accounts.current()?.id;
    const name=Accounts.name(profileId)||list[0]?.author||'摄影师';
    $('display').textContent=name;
    $('avatar').textContent=Array.from(name)[0];
    $('badge').textContent=own?'我的主页':profileId.startsWith('source:')?'预设来源 · 社区作品':'创作者主页';
    $('intro').textContent=Accounts.bio(profileId)||(own?'在这里收藏自己的调色作品。':'');
    $('owner').hidden=$('new-post').hidden=!own;
    $('numbers').replaceChildren();
    for(const [n,label] of [[list.length,'作品'],[list.reduce((s,x)=>s+x.likes,0),'获赞'],[list.reduce((s,x)=>s+x.downloads,0),'下载']]){
      const el=document.createElement('div');
      el.innerHTML='<b>'+Number(n)+'</b>'+label;
      $('numbers').append(el);
    }
  }
  $('back').onclick=()=>switchView('gallery');
  $('my-profile').onclick=()=>{
    if(state.converting)return toast('请等待当前任务完成');
    const user=Accounts.current();
    if(user)openProfile(user.id);else showAuth('login');
  };
  $('edit').onclick=()=>showAuth('edit');
  $('logout').onclick=()=>{
    Accounts.logout();state.convItem=null;state.loadVersion++;
    $('search-input').value=state.query='';state.category='all';renderCategoryBar();
    switchView('gallery');toast('已退出登录');
  };
  $('new-post').onclick=()=>switchView('publish');
  $('sample-lut').onclick=async()=>{
    const k=.04+Math.random()*.2;
    let cube='LUT_3D_SIZE 2\n';
    for(const b of [0,1])for(const g of [0,1])for(const r of [0,1])
      cube+=[r*(1-k)+k,g*(1-k/2),b*(1-k)+.035].join(' ')+'\n';
    await loadConverterFile(new File([cube],'Dusk.cube'));
    $('f-zh').value='暮色微光';$('f-desc').value='适合落日余晖下的街景和人像。';
    validateConverterForm();
  };
  boot();
})();
