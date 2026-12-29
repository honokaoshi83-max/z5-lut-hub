// Test accounts and submissions are local to this browser.

(function (root) {
  'use strict';

  const DB_KEY = 'nikon_profiles_demo_db_v1';
  const CLIENT_ID_KEY = 'nikon_profiles_demo_client_id';
  const IDB_NAME = 'nikon_profiles_demo_r2';
  const IDB_STORE = 'objects';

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

  function loadState(){
    const uid=Accounts.current()?.id||'guest';
    const db=JSON.parse(localStorage.getItem(DB_KEY)||'null')||{userLuts:[],statsPatch:{},private:{}};
    const own=db.private[uid]||{likedIds:[],basket:[],z30Basket:[],basketCamera:'Z5'};
    return {...own,userLuts:db.userLuts,statsPatch:db.statsPatch,uid};
  }
  function saveState({userLuts,statsPatch,uid,...own}){
    const db=JSON.parse(localStorage.getItem(DB_KEY)||'{}');
    const priv=db.private||{};
    priv[uid]=own;
    localStorage.setItem(DB_KEY,JSON.stringify({userLuts,statsPatch,private:priv}));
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
  const basketKey = state => state.basketCamera === 'Z30' ? 'z30Basket' : 'basket';
  const LocalDB = {
    getAllLuts() {
      const state = loadState();
      const seeds = [...snapshot,...root.Z5_SEED_LUTS].map(item => {
        const patch = (state.statsPatch && state.statsPatch[item.id]) || { likesDelta: 0, downloadsDelta: 0 };
        return Object.assign({}, item, {
          authorId:'source:'+item.author,
          sourceUrl: item.sourceUrl || '/assets/cubes/' + encodeURIComponent(item.sourceName),
          yf4Url: item.yf4Url || '/api/files/catalog-v1%2F' + item.id + '.YF4',
          yf4Digest: window.NikonCatalog[item.id],
          likes: Math.max(0, item.likes + (patch.likesDelta || 0)),
          downloads: Math.max(0, item.downloads + (patch.downloadsDelta || 0)),
          liked: (state.likedIds || []).includes(item.id)
        });
      });
      const userItems = (state.userLuts || []).map(item => Object.assign({}, item, {
        author: Accounts.name(item.authorId),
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
      const isSeed = [...snapshot,...root.Z5_SEED_LUTS].some(x => x.id === id);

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
      const isSeed = [...snapshot,...root.Z5_SEED_LUTS].some(x => x.id === id);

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

    async publishLut({zh,en,category,desc,license,sourceBlob,table}){
      const author=Accounts.current();
      if(!author)throw Error('请先登录');
      const id=crypto.randomUUID(),sourceKey=id+'_src';
      await LocalR2.put(sourceKey,sourceBlob);
      const state=loadState();
      if(state.uid!==author.id)throw Error('账号已切换，请重新投稿');
      state.userLuts.unshift({id,zh,en,category,desc,license,sourceExt:'CUBE',sourceKey,
        sourceName:sourceBlob.name,sourceSize:sourceBlob.size,authorId:author.id,
        tableB64:uint16TableToBase64(table),createdAt:new Date().toLocaleDateString('sv-SE'),
        isUserUpload:true,likes:0,downloads:0});
      saveState(state);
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
