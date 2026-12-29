// One community record owns the CUBE, Z5 L84 and Z30 YF4 together.
import '../../js/catalog.js';

const MAX_SOURCE_BYTES = 32 * 1024 * 1024;
const catalogPayloads = {
  "88e6185068788c8877720f3128eba39fbdefc3fcfcde3d71142428726de03b16": "z5_builtin_7",
  "f0563fc209a32c07cff74f44e80be6d1db22b37d0587516fd1b5b0392c690f18": "lut_1798523223008_nvmqb8",
  "382406bf5d87344f7038f5ad6e0225fe0dd49305063485adabad6cb87437270f": "z5_builtin_3",
  "9111e8c7f9f3976c6202fc13125ee61fedef27620c5d4de9f10a74e42fcf09df": "lut_1798515220025_7wspqi",
  "2fe9ab315df55a111427cf6b0b11678892f31283a72136f89d75db6699fac4b5": "z5_builtin_9",
  "2a236a510ac5197a2a3a91e2c32597705fe76c5452882e0a4175c00341a44358": "z5_builtin_6",
  "ac9bc87d859dbf7a35732ea42d685099a85c3bfc38624d62d8794e7351121703": "z5_builtin_10",
  "636146786e55e4b4c889f1f32140b2e223e46750cb554732a3e68d191413fc5d": "z5_builtin_2",
  "34d5fb41d05dc1b95b8b80d24c7b11a031ace1eb66fb04dc462988bebdf51f9c": "lut_1798523044104_nfqmh3",
  "716e221ed6a7473790230a75a3fe5db3dd39a058cd31201231e72222f05ce782": "z5_builtin_8",
  "4633a03f64da99cee8c58acba1e492fb58dee5fa2e515e844f21f590128b26b4": "z5_builtin_4",
  "46ec9aa1fc547263c0c3669d261584bbc282bf6db1231f8d43aa95afc2d15a7a": "lut_1798517041090_y3pcxo",
  "c493d97ffebb298364b32b3c50b41428482e4252f2a85975e5e0c213474f2095": "z5_builtin_5",
  "7b105d6b4668e5acc7d98349c49c114cdf2d59f1cbe2c3d09c8ad85adc6ab217": "z5_builtin_1"
};

const registrySQL = `CREATE TABLE IF NOT EXISTS lut_formats (
  lut_id TEXT PRIMARY KEY,
  yf4_digest TEXT NOT NULL UNIQUE,
  payload_hash TEXT NOT NULL UNIQUE,
  table_hash TEXT NOT NULL UNIQUE
)`;
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const fileUrl = key => '/api/files/' + encodeURIComponent(key);
const invalid = (error, status = 400) => Response.json({ error }, { status });

function validYF4(data) {
  const v = new DataView(data);
  const word = pos => v.getUint32(pos, true);
  const tag = pos => String.fromCharCode(...new Uint8Array(data, pos, 4));
  return tag(0) === 'ZYF4' && word(4) === 5 && word(8) === 1024 && word(12) === 17305088 &&
    tag(96) === 'MP01' && !(word(100) & 4) && tag(240) === 'HS01' &&
    tag(512) === 'RG01' && tag(912) === 'YS01' && new Uint8Array(data, 16, 32).some(Boolean);
}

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

  await env.DB.prepare(registrySQL).run();
  const [lutsRes, seedStatsRes, likesRes] = await Promise.all([
    env.DB.prepare(
      `SELECT id, zh, en, category, desc, license, author, source_ext, source_name,
              source_key, l84_key, source_size, l84_size, table_b64, likes, downloads, created_at, yf4_digest
       FROM luts LEFT JOIN lut_formats ON lut_formats.lut_id = luts.id
       ORDER BY created_at DESC, luts.id DESC LIMIT 200`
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
    l84Url: row.l84_key ? fileUrl(row.l84_key) : fileUrl('catalog-v1/' + row.id + '.L84'),
    yf4Url: fileUrl((row.yf4_digest ? 'yf4/' : 'catalog-v1/') + row.id + '.YF4'),
    yf4Digest: row.yf4_digest || globalThis.NikonCatalog[row.id],
    sourceSize: row.source_size,
    l84Size: row.l84_size || 4259840,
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

  if (Number(request.headers.get('content-length')) > MAX_SOURCE_BYTES + 22 * 1024 * 1024)
    return invalid('投稿文件过大', 413);
  let form;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: '无效的表单请求' }, { status: 400 });
  }

  const metaRaw = form.get('meta');
  const sourceFile = form.get('sourceFile');
  const l84File = form.get('l84File');

  const yf4File = form.get('yf4File');
  if (!metaRaw || !sourceFile?.size || l84File?.size !== 4259840 || yf4File?.size !== 17306112)
    return invalid('投稿需要完整的 CUBE、L84 和 YF4，请刷新页面后重试。');
  if (sourceFile.size > MAX_SOURCE_BYTES) return invalid('源文件不能超过 32 MiB。', 413);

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

  const sourceExt = 'CUBE';
  if (String(meta.sourceExt).toUpperCase() !== sourceExt || !/\.cube$/i.test(sourceFile.name))
    return invalid('请上传原始 CUBE 文件。');
  const header = await sourceFile.slice(0, 65536).text();
  const size = Number(/^\s*LUT_3D_SIZE[ \t]+(\d+)\s*(?:#.*)?$/m.exec(header)?.[1]);
  if (!(size >= 2 && size <= 65)) return invalid('请使用标准 2–65 阶 3D CUBE。');
  const l84Header = await l84File.slice(0, 4).text();
  const l84Tag = await l84File.slice(65520, 65524).text();
  if (l84Header !== 'WL3L' || !['Z84A', 'Z8NU'].includes(l84Tag)) return invalid('无效的 L84 文件。');
  const yf4 = await yf4File.arrayBuffer();
  if (!validYF4(yf4)) return invalid('无效的 YF4 照片 LUT。');
  const digest = hex(new Uint8Array(yf4, 16, 32));
  // Check the actual compressed table too, ignoring name, preview and all other header fields.
  const payloadHash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(yf4, 1024))));
  const duplicate = () => invalid('YF4 或预设色彩与社区已有文件重复，请勿重复投稿。', 409);
  if (Object.values(globalThis.NikonCatalog).includes(digest) || catalogPayloads[payloadHash]) return duplicate();
  await env.DB.prepare(registrySQL).run();
  if (await env.DB.prepare('SELECT lut_id FROM lut_formats WHERE yf4_digest = ? OR payload_hash = ?')
    .bind(digest, payloadHash).first()) return duplicate();

  const tableB64 = String(meta.tableB64 || '');
  if (tableB64.length !== 39304 || /[^A-Za-z0-9+/]/.test(tableB64)) {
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
  const sourceKey = `sources/${id}.cube`;
  const l84Key = `l84/${id}.L84`;
  const yf4Key = `yf4/${id}.YF4`;
  const sourceName = sourceFile.name.slice(0, -5).slice(0, 115) + '.cube';
  const createdAt = new Date().toISOString().slice(0, 10);
  const l84Size = l84File.size;
  const category = String(meta.category || 'film').slice(0, 24);
  const desc = String(meta.desc || '').trim().slice(0, 300);
  const license = String(meta.license || 'CC BY 4.0').slice(0, 32);
  const author = String(meta.author || 'Nikon 摄影师').trim().slice(0, 24);

  const clientId = String(meta.clientId || '').slice(0, 64);
  const statements = [
    env.DB.prepare('INSERT INTO lut_formats (lut_id,yf4_digest,payload_hash,table_hash) VALUES (?,?,?,?)')
      .bind(id, digest, payloadHash, tableHash),
    env.DB.prepare(`INSERT INTO luts (id, zh, en, category, desc, license, author, source_ext, source_name,
      source_key, l84_key, source_size, l84_size, table_b64, likes, downloads, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`)
      .bind(id, zh || en, en || 'CUSTOM', category, desc, license, author, sourceExt, sourceName,
        sourceKey, l84Key, sourceFile.size, l84Size, tableB64, createdAt)
  ];
  if (clientId) statements.push(env.DB.prepare(
    'INSERT OR IGNORE INTO lut_likes (lut_id, client_id, created_at) VALUES (?, ?, ?)'
  ).bind(id, clientId, createdAt));

  // Only expose the new record once all three files exist. The unique indexes also
  // protect against simultaneous submissions that passed the earlier checks.
  try {
    const opts = { httpMetadata: { contentType: 'application/octet-stream' } };
    await env.BUCKET.put(sourceKey, sourceFile.stream(), opts);
    await env.BUCKET.put(l84Key, l84File.stream(), opts);
    await env.BUCKET.put(yf4Key, yf4, opts);
    await env.DB.batch(statements);
  } catch (error) {
    await env.BUCKET.delete([sourceKey, l84Key, yf4Key]);
    if (/UNIQUE constraint failed/.test(error.message)) return duplicate();
    console.error('Submission failed', error);
    return invalid('投稿失败，请稍后重试。', 500);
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
    l84Url: fileUrl(l84Key),
    yf4Url: fileUrl(yf4Key),
    yf4Digest: digest,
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
