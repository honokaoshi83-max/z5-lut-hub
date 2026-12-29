/* Hybrid Storage Adapter:
 * - Online Mode (Cloudflare Pages + D1 + R2): automatically activated when /api/health returns ok:true
 * - Offline Fallback (LocalDB localStorage + LocalR2 IndexedDB): works seamlessly on file:// or local static preview
 */
(function (root) {
  'use strict';

  const DB_KEY = 'z5_lut_hub_db_v1';
  const CLIENT_ID_KEY = 'z5_lut_hub_client_id';
  const IDB_NAME = 'z5_lut_hub_r2';
  const IDB_STORE = 'objects';

  function getClientId() {
    let cid = localStorage.getItem(CLIENT_ID_KEY);
    if (!cid) {
      cid = 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(CLIENT_ID_KEY, cid);
    }
    return cid;
  }

  function openIdb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  const LocalR2 = {
    async put(key, blob) {
      const db = await openIdb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(blob, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
    async get(key) {
      const db = await openIdb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }
  };

  function defaultState() {
    return {
      userLuts: [],
      statsPatch: {},
      likedIds: [],
      basket: [], // Preserve the original Z5 basket.
      z30Basket: [],
      basketCamera: 'Z5',
      authorName: 'Nikon 摄影师'
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) return defaultState();
      return Object.assign(defaultState(), JSON.parse(raw));
    } catch {
      return defaultState();
    }
  }

  function saveState(state) {
    localStorage.setItem(DB_KEY, JSON.stringify(state));
  }

  function base64ToUint16Table(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Uint16Array(bytes.buffer);
  }

  function uint16TableToBase64(table) {
    const bytes = new Uint8Array(table.buffer, table.byteOffset, table.byteLength);
    let bin = '';
    const chunk = 8192;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  const tableCache = new Map();
  let cloudOnline = false;
  let cloudData = { userLuts: [], statsPatch: {}, likedIds: [] };

  const basketKey = state => state.basketCamera === 'Z30' ? 'z30Basket' : 'basket';
  const LocalDB = {
    isCloudOnline: () => cloudOnline,
    getState: loadState,
    saveState,

    async initCloud() {
      if (location.protocol !== 'http:' && location.protocol !== 'https:') return false;
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) return false;
        const info = await res.json();
        if (!info || !info.ok) return false;
        cloudOnline = true;
        await this.refreshFromCloud();
        return true;
      } catch {
        cloudOnline = false;
        return false;
      }
    },

    async refreshFromCloud() {
      if (!cloudOnline) return;
      const cid = getClientId();
      const res = await fetch('/api/luts?clientId=' + encodeURIComponent(cid), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      cloudData = {
        userLuts: data.userLuts || [],
        statsPatch: data.statsPatch || {},
        likedIds: data.likedIds || []
      };
    },

    getAllLuts() {
      const state = cloudOnline ? cloudData : loadState();
      const seeds = (root.Z5_SEED_LUTS || []).map(item => {
        const patch = (state.statsPatch && state.statsPatch[item.id]) || { likesDelta: 0, downloadsDelta: 0 };
        return Object.assign({}, item, {
          sourceUrl: item.sourceUrl || 'assets/cubes/' + encodeURIComponent(item.sourceName),
          yf4Url: item.yf4Url || '/api/files/catalog-v1%2F' + item.id + '.YF4',
          yf4Digest: window.NikonCatalog[item.id],
          likes: Math.max(0, item.likes + (patch.likesDelta || 0)),
          downloads: Math.max(0, item.downloads + (patch.downloadsDelta || 0)),
          liked: (state.likedIds || []).includes(item.id)
        });
      });
      const userItems = (state.userLuts || []).map(item => Object.assign({}, item, {
        liked: (state.likedIds || []).includes(item.id)
      }));
      return [...userItems, ...seeds];
    },

    getLutById(id) {
      return this.getAllLuts().find(x => x.id === id) || null;
    },

    getTable(lut) {
      if (tableCache.has(lut.id)) return tableCache.get(lut.id);
      const t = base64ToUint16Table(lut.tableB64);
      tableCache.set(lut.id, t);
      return t;
    },

    toggleLike(id) {
      const isSeed = (root.Z5_SEED_LUTS || []).some(x => x.id === id);

      if (cloudOnline) {
        const idx = cloudData.likedIds.indexOf(id);
        const liked = idx < 0;
        if (liked) cloudData.likedIds.push(id);
        else cloudData.likedIds.splice(idx, 1);

        if (isSeed) {
          if (!cloudData.statsPatch[id]) cloudData.statsPatch[id] = { likesDelta: 0, downloadsDelta: 0 };
          cloudData.statsPatch[id].likesDelta += liked ? 1 : -1;
        } else {
          const u = cloudData.userLuts.find(x => x.id === id);
          if (u) u.likes = Math.max(0, (u.likes || 0) + (liked ? 1 : -1));
        }

        fetch(`/api/luts/${encodeURIComponent(id)}/like`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientId: getClientId() })
        }).catch(() => {});
        return liked;
      }

      const state = loadState();
      const idx = state.likedIds.indexOf(id);
      let liked;
      if (idx >= 0) {
        state.likedIds.splice(idx, 1);
        liked = false;
      } else {
        state.likedIds.push(id);
        liked = true;
      }
      if (isSeed) {
        if (!state.statsPatch[id]) state.statsPatch[id] = { likesDelta: 0, downloadsDelta: 0 };
        state.statsPatch[id].likesDelta += liked ? 1 : -1;
      } else {
        const u = state.userLuts.find(x => x.id === id);
        if (u) u.likes = Math.max(0, (u.likes || 0) + (liked ? 1 : -1));
      }
      saveState(state);
      return liked;
    },

    incrementDownload(id) {
      const isSeed = (root.Z5_SEED_LUTS || []).some(x => x.id === id);

      if (cloudOnline) {
        if (isSeed) {
          if (!cloudData.statsPatch[id]) cloudData.statsPatch[id] = { likesDelta: 0, downloadsDelta: 0 };
          cloudData.statsPatch[id].downloadsDelta += 1;
        } else {
          const u = cloudData.userLuts.find(x => x.id === id);
          if (u) u.downloads = (u.downloads || 0) + 1;
        }
        fetch(`/api/luts/${encodeURIComponent(id)}/download`, { method: 'POST' }).catch(() => {});
        return;
      }

      const state = loadState();
      if (isSeed) {
        if (!state.statsPatch[id]) state.statsPatch[id] = { likesDelta: 0, downloadsDelta: 0 };
        state.statsPatch[id].downloadsDelta += 1;
      } else {
        const u = state.userLuts.find(x => x.id === id);
        if (u) u.downloads = (u.downloads || 0) + 1;
      }
      saveState(state);
    },

    async publishLut({ zh, en, category, desc, license, author, sourceExt, sourceName, sourceBlob, l84Blob, yf4Blob, table }) {
      const tableB64 = uint16TableToBase64(table);

      if (cloudOnline) {
        const form = new FormData();
        form.append('meta', JSON.stringify({
          zh, en, category, desc, license, author, sourceExt, sourceName, tableB64,
          clientId: getClientId()
        }));
        form.append('sourceFile', sourceBlob, sourceName);
        form.append('l84File', l84Blob, 'converted.L84');
        form.append('yf4File', yf4Blob, 'converted.YF4');

        const res = await fetch('/api/luts', { method: 'POST', body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '云端发布失败');

        cloudData.userLuts.unshift(data);
        if (!cloudData.likedIds.includes(data.id)) cloudData.likedIds.push(data.id);
        tableCache.set(data.id, table);

        const st = loadState();
        if (author) { st.authorName = author; saveState(st); }
        return data;
      }

      const id = 'user_' + Date.now();
      const srcKey = id + '_src';
      const l84Key = id + '_l84';
      const yf4Key = id + '_yf4';
      const yf4Digest = [...new Uint8Array(await yf4Blob.slice(16, 48).arrayBuffer())]
        .map(b => b.toString(16).padStart(2, '0')).join('');
      await LocalR2.put(yf4Key, yf4Blob);
      await LocalR2.put(srcKey, sourceBlob);
      if (l84Blob) await LocalR2.put(l84Key, l84Blob);

      const record = {
        id,
        zh,
        en,
        category,
        desc: desc || '社区用户分享的预设',
        license: license || 'CC BY 4.0',
        author: author || loadState().authorName || 'Nikon 摄影师',
        sourceExt: sourceExt.toUpperCase(),
        sourceName,
        sourceKey: srcKey,
        l84Key, yf4Key, yf4Digest,
        l84Size: l84Blob ? l84Blob.size : 0,
        sourceSize: sourceBlob.size,
        likes: 1,
        downloads: 0,
        createdAt: new Date().toISOString().slice(0, 10),
        isUserUpload: true,
        tableB64
      };

      const state = loadState();
      state.userLuts.unshift(record);
      state.likedIds.push(id);
      if (author) state.authorName = author;
      saveState(state);
      tableCache.set(id, table);
      return record;
    },

    getCamera() {
      return loadState().basketCamera === 'Z30' ? 'Z30' : 'Z5';
    },

    selectCamera(camera) {
      const state = loadState();
      state.basketCamera = camera === 'Z30' ? 'Z30' : 'Z5';
      saveState(state);
    },

    getBasket() {
      const state = loadState();
      return state[basketKey(state)];
    },

    addToBasket(lutId, preferred) {
      const state = loadState();
      const basket = state[basketKey(state)];
      if (basket.some(x => x.lutId === lutId)) return { ok: false, reason: '已在装卡篮中' };
      if (basket.length >= 16) return { ok: false, reason: '每台相机最多支持 16 个槽位' };
      const used = new Set(basket.map(x => x.slot));
      if (preferred && used.has(preferred)) return { ok: false, reason: '该槽位已使用，请换一个编号。' };
      let slot = preferred || 1;
      while (used.has(slot)) slot++;
      basket.push({ lutId, slot });
      saveState(state);
      return { ok: true, slot };
    },

    updateBasketSlot(lutId, slot) {
      const state = loadState();
      const item = state[basketKey(state)].find(x => x.lutId === lutId);
      if (item) {
        item.slot = Math.max(1, Math.min(16, Number(slot) || 1));
        saveState(state);
      }
    },

    removeFromBasket(lutId) {
      const state = loadState();
      state[basketKey(state)] = state[basketKey(state)].filter(x => x.lutId !== lutId);
      saveState(state);
    },

    clearBasket() {
      const state = loadState();
      state[basketKey(state)] = [];
      saveState(state);
    }
  };

  root.Z5Storage = { LocalR2, LocalDB, base64ToUint16Table, uint16TableToBase64 };
})(typeof window !== 'undefined' ? window : globalThis);
