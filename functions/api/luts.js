// GET /api/luts  -> list user-uploaded LUTs + global seed_stats + liked IDs for client
// POST /api/luts -> upload source file (.cube/.3dl/.png/.wl3) + converted .L84 to R2 and save metadata to D1

const MAX_SOURCE_BYTES = 8 * 1024 * 1024; // 8 MiB
const MAX_L84_BYTES = 6 * 1024 * 1024;    // 6 MiB (standard Z84A is ~4.06 MiB)
const ALLOWED_EXTS = new Set(['CUBE', '3DL', 'PNG', 'WL3', 'WL3L', 'L84']);

const BUILTIN_LUT_HASHES = {
  '7fdbec1544af432c69cde772c7e01db454a5035f49360a0ce7f91103abfcf87e': '经典胶片',
  'd75c29eb48b8d0a8455c759605b567abd764193d458439bf8607310f5718e2bc': '电影青橙',
  '7194a933540e6ce5a43863b7792dc0e9488d0b31fd1fb7d362379b757db9fa27': '日系清透',
  '6f3759521e9434f99364ad27c33311eb3ef922ecb58612847beacaa21f5f0a9b': '人像柔光',
  'a30f95c67a6ba01d0cb4493aba5ca3c12032be9b6f963f617bbc2e9fd3c2012f': '风光浓郁',
  '6a312b5797d545bd7d61d3442613cd3f7e35c2bfa087bf34b0bd87bec838d71c': '复古暖调',
  'cd7789ea184ff3dc13f29e4b2b16b6479de5d4c3c26d119ae54c4d35d461b178': '冷峻蓝调',
  'bbd4545c3bb08c937ab13920a715e573f416d1f0d104b4524e2af62fad817e5c': '黑白经典',
  '6d19b1ef235b4d3b4cd190300d2f3a6f4ccff48559e20eec064dcf86d2ebfd18': '哑光褪色',
  '061b9b954a28b1eaaf5eac3a22e44f62839a95ad0a4de29c4d03f0dfca9c1b57': '暖调负片'
};

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return Response.json({ error: 'D1 binding (DB) not configured' }, { status: 500 });
  }

  const url = new URL(request.url);
  const clientId = (url.searchParams.get('clientId') || '').slice(0, 64);

  const [lutsRes, seedStatsRes, likesRes] = await Promise.all([
    env.DB.prepare(
      `SELECT id, zh, en, category, desc, license, author, source_ext, source_name,
              source_key, l84_key, source_size, l84_size, table_b64, likes, downloads, created_at
       FROM luts ORDER BY created_at DESC LIMIT 200`
    ).all(),
    env.DB.prepare('SELECT lut_id, likes_delta, downloads_delta FROM seed_stats').all(),
    clientId
      ? env.DB.prepare('SELECT lut_id FROM lut_likes WHERE client_id = ?').bind(clientId).all()
      : Promise.resolve({ results: [] })
  ]);

  const userLuts = (lutsRes.results || []).map(row => ({
    id: row.id,
    zh: row.zh,
    en: row.en,
    category: row.category,
    desc: row.desc,
    license: row.license,
    author: row.author,
    sourceExt: row.source_ext,
    sourceName: row.source_name,
    sourceUrl: row.source_key ? `/api/files/${encodeURIComponent(row.source_key)}?name=${encodeURIComponent(row.source_name)}` : '',
    l84Url: row.l84_key ? `/api/files/${encodeURIComponent(row.l84_key)}` : '',
    sourceSize: row.source_size,
    l84Size: row.l84_size,
    tableB64: row.table_b64,
    likes: row.likes,
    downloads: row.downloads,
    createdAt: row.created_at,
    isUserUpload: true
  }));

  const statsPatch = {};
  for (const row of (seedStatsRes.results || [])) {
    statsPatch[row.lut_id] = {
      likesDelta: row.likes_delta || 0,
      downloadsDelta: row.downloads_delta || 0
    };
  }

  const likedIds = (likesRes.results || []).map(r => r.lut_id);

  return Response.json({ userLuts, statsPatch, likedIds });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.BUCKET) {
    return Response.json({ error: 'D1 (DB) or R2 (BUCKET) binding missing' }, { status: 500 });
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: '无效的表单请求' }, { status: 400 });
  }

  const metaRaw = form.get('meta');
  const sourceFile = form.get('sourceFile');
  const l84File = form.get('l84File');

  if (!metaRaw || !sourceFile) {
    return Response.json({ error: '缺少必要字段（meta / sourceFile）' }, { status: 400 });
  }

  let meta;
  try {
    meta = JSON.parse(String(metaRaw));
  } catch {
    return Response.json({ error: 'meta JSON 格式错误' }, { status: 400 });
  }

  const zh = String(meta.zh || '').trim().slice(0, 24);
  const en = String(meta.en || '').trim().slice(0, 24);
  if (!zh && !en) {
    return Response.json({ error: '请填写中文名或英文名' }, { status: 400 });
  }

  const sourceExt = String(meta.sourceExt || 'CUBE').toUpperCase();
  if (!ALLOWED_EXTS.has(sourceExt)) {
    return Response.json({ error: '不支持的源文件格式' }, { status: 400 });
  }

  if (sourceFile.size > MAX_SOURCE_BYTES || (l84File && l84File.size > MAX_L84_BYTES)) {
    return Response.json({ error: '文件超出体积限制' }, { status: 413 });
  }

  let l84Buf = null;
  if (l84File) {
    l84Buf = await l84File.arrayBuffer();
    const magic = new TextDecoder('ascii').decode(new Uint8Array(l84Buf, 0, 4));
    if (magic !== 'WL3L') {
      return Response.json({ error: '无效的 .L84 文件头' }, { status: 400 });
    }
  }

  const tableB64 = String(meta.tableB64 || '');
  if (tableB64.length < 30000 || tableB64.length > 50000) {
    return Response.json({ error: '无效的 17³ 色表数据' }, { status: 400 });
  }

  // Server-side duplicate detection (checks 10 built-in presets + existing D1 community LUTs)
  const tableHash = await sha256Hex(tableB64);
  if (BUILTIN_LUT_HASHES[tableHash]) {
    return Response.json(
      { error: `该 LUT 与站内已有预设「${BUILTIN_LUT_HASHES[tableHash]}」色彩重复，请勿重复发布` },
      { status: 409 }
    );
  }
  const existingDup = await env.DB.prepare(
    'SELECT id, zh, en FROM luts WHERE table_b64 = ? LIMIT 1'
  ).bind(tableB64).first();
  if (existingDup) {
    return Response.json(
      { error: `该 LUT 与社区已有的「${existingDup.zh || existingDup.en}」色彩重复，请勿重复发布` },
      { status: 409 }
    );
  }

  const id = 'lut_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const safeExt = sourceExt.toLowerCase();
  const sourceKey = `sources/${id}.${safeExt}`;
  const l84Key = l84Buf ? `l84/${id}.L84` : (safeExt === 'l84' ? sourceKey : '');
  const sourceName = String(meta.sourceName || `${en || id}.${safeExt}`).slice(0, 120);
  const createdAt = new Date().toISOString().slice(0, 10);

  const srcBuf = await sourceFile.arrayBuffer();
  const puts = [
    env.BUCKET.put(sourceKey, srcBuf, {
      httpMetadata: {
        contentType: safeExt === 'png' ? 'image/png' : 'application/octet-stream',
        cacheControl: 'public, max-age=31536000, immutable'
      }
    })
  ];
  if (l84Buf) {
    puts.push(
      env.BUCKET.put(l84Key, l84Buf, {
        httpMetadata: {
          contentType: 'application/octet-stream',
          cacheControl: 'public, max-age=31536000, immutable'
        }
      })
    );
  }
  await Promise.all(puts);

  const l84Size = l84Buf ? l84Buf.byteLength : (safeExt === 'l84' ? srcBuf.byteLength : 0);
  const category = String(meta.category || 'film').slice(0, 24);
  const desc = String(meta.desc || '').trim().slice(0, 300);
  const license = String(meta.license || 'CC BY 4.0').slice(0, 32);
  const author = String(meta.author || 'Z5 摄影师').trim().slice(0, 24);

  await env.DB.prepare(
    `INSERT INTO luts (id, zh, en, category, desc, license, author, source_ext, source_name,
                       source_key, l84_key, source_size, l84_size, table_b64, likes, downloads, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`
  ).bind(
    id, zh || en, en || 'CUSTOM', category, desc, license, author, sourceExt, sourceName,
    sourceKey, l84Key, sourceFile.size, l84Size, tableB64, createdAt
  ).run();

  const clientId = String(meta.clientId || '').slice(0, 64);
  if (clientId) {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO lut_likes (lut_id, client_id, created_at) VALUES (?, ?, ?)'
    ).bind(id, clientId, createdAt).run();
  }

  return Response.json({
    id,
    zh: zh || en,
    en: en || 'CUSTOM',
    category,
    desc,
    license,
    author,
    sourceExt,
    sourceName,
    sourceUrl: `/api/files/${encodeURIComponent(sourceKey)}?name=${encodeURIComponent(sourceName)}`,
    l84Url: l84Key ? `/api/files/${encodeURIComponent(l84Key)}` : '',
    sourceSize: sourceFile.size,
    l84Size,
    tableB64,
    likes: 1,
    downloads: 0,
    createdAt,
    isUserUpload: true,
    liked: true
  }, { status: 201 });
}
