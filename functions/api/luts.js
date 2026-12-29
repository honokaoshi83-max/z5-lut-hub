// One community record owns the CUBE, Z5 L84 and Z30 YF4 together.
import '../../js/catalog.js';

const MAX_SOURCE_BYTES = 32 * 1024 * 1024;
const catalogPayloads = {
  "c63cf78c66b9413a98aa09e4414e0dd563158847ee67d000b4a7e93d2249f5e5": "z30_builtin_fuji-nc",
  "e07b19d2c0304adf7d415f1d0b4ae070655da6095ae345debe014b2a03a825b8": "z30_builtin_fuji-cc",
  "e00c6f4a6a764f608abf3bc675e348506ef245446f4db857d5db17b6bd58f673": "z30_builtin_fuji-nn",
  "667648e6ee88415db3956733fc3c5767f203197adf168d86adc28a61bea71e14": "z30_builtin_fuji-ra",
  "967f881fc597133869dee0a699f117c81ba05b37031d69c32b309eeeef2ea926": "z30_builtin_kodak-portra-400",
  "b361a3c16e6b242044e2a7861cdf8d27f8dd0232b72c0dd682866bf730ac36fe": "z30_builtin_kodak-5207e",
  "8b73cc8a9202f041647ba0bae7cf0c5e678af6285acdf2390293e5702e646faf": "z30_builtin_kodak-5219t",
  "311798f9ea2973b4d8633eb47e68a49667f26667a8a9fa6c7d6f2f3611e718fe": "z30_builtin_kodak-colorplus-200",
  "6783dc618d63b75ec462a0993e9a29bae612ca86206d5b4aa3c22a1add92e85a": "z30_builtin_kodak-gold-200",
  "2d2702479e661dce9899e5c9abb6c8f928990859e9c3bc968a47d891da9ddeb1": "z30_builtin_leica-mtone",
  "c33977e3a7f8197c22fcd69122e2467bfed506f58ec0151b55b1af28ba4d25ce": "z30_builtin_leica-qclassic",
  "ae2f60149994317297b3bec0f6d57ad6460205acd5003d656f3bbf5a2a69b24b": "z30_builtin_ricoh-gr3-p",
  "d28dc5f6ca64b6cc2515f743e51e9d6c83eae79e1f345d6e6e5d8f4a7f1e45a6": "z30_builtin_ricoh-gr3-n",
  "3e80e8d6ee87161f04c769f1c0ba9ed5dffa9fc40a477c1510aa73e665b0c91d": "z30_builtin_ricoh-gr3-hibw",
  "5e5ee582e51ccd510b59c1e1bfd037f5be8f8888716dfb93155abe4ecef3227a": "z30_builtin_cold-white-portrait",
  "54740b9c18be149a747006c1d4d49cdf3e49614d49f90ab3019713290d6f6aa0": "z30_builtin_sony-fl-film",
  "8ae28de6aab32f9b8ace48abc1e8f9fa73c345e1285fc41f88f7304feb65e29b": "z30_builtin_fuji-pro400h",
  "91cc75a99e2ee990ee642a51b359a2ec752e47ff38a94ebc10cf0577419ae3bd": "z30_builtin_fuji-velvia-50",
  "c661df20408177156c44cd70ba4cbdb1b37216e4a3bb6e6a7f3ae56452ff334c": "z30_builtin_fuji-acros-100",
  "74d35eeedb5c89998047e633aa33cc8c8c87f0ebfb3706d61569b84bfe77488d": "z30_builtin_kodak-ektar-100",
  "8d2dd7728176736441803faa7f4d4aab69ab4e5fd457540ca7efccbbb3d4c5b3": "z30_builtin_kodachrome-64",
  "4815e80790c98523c94042153f457cbf61d941ec5b36e499b210cc104c18fcbb": "z30_builtin_kodak-trix-400",
  "4cdac7b2677a192d38beb99efd45b8d10714d4b6137ef27b1c8e8a3df97706bd": "z30_builtin_leica-ccd",
  "b600fcdbbf545a423e3be919b43e48b81a431952a120cc5ab7c007fe82ae3880": "z30_builtin_leica-mono",
  "788c2abc4cc38cf0de3f09fa28d887fdcfd802a66f177a4b127ffd115ed8d2d6": "z30_builtin_hasselblad-natural",
  "51ac750799bf9b44bb33182a02c5162aa0f246f32dbdabc9f8a983cbe0b7e3fa": "z30_builtin_hasselblad-portrait",
  "8d75911299a4e7b4134b00b48dae7aa8a37fbcb9aea4f1680f90c2f82c84d232": "z30_builtin_cinema-teal",
  "776af80750d2cb8142adc3798a3424b902b27242a43ba788c0e783f96a8617a4": "z30_builtin_airy-day",
  "98f3622c0a527b56e766e04924bfa2a3aa2c514a00963b4243b0017ec292ba0f": "z30_builtin_film-look",
  "71b696db67c0bf7580333bb8b3477b3a38fd1f801f5aab3c51ab78d18833aded": "z30_builtin_night-scenery",
  "f7c4e45f579e9758d1995963d925bdfe4220443b6897e626c4d5bbc6931321f3": "z30_builtin_natural-landscape",
  "7e8fad96e2ee60aa667672796e4ea3cb5dd14a3f793b832666823f920ea97bfb": "z30_builtin_vintage-portrait",
  "60a11c9af78030a7d554e614bd7bca69c150b3f6eef5c113179933987602e7fe": "z30_builtin_soft-matte",
  "f77fb71ba5c6d850a227a89d586659815d47983783c0f21882f63127047964f1": "z30_builtin_moonlight",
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
  "cfe241bf6e8dfd0b808dd05593791fdf5f633296a43cbc84dd0b3e9515ac28a0": "富士 NC 经典负片",
  "bfa0a70b693b2210c349d7f682508c2486904a199e84dbfebe2975d3aa2922b2": "富士 CC 经典正片",
  "e26fa43beaa66449e196276b08d4b8074a678263b1d6eb270ff2d26231c38646": "富士 NN 怀旧负片",
  "fb38c53597f74eef4ee3b07c2ed4c3c60ffe20dcae3b8af23bdf501e96947421": "富士 REALA ACE",
  "58b25d02299117dc56eeb50327a95b47e08cc54f5c1fc0d81e58b9f87d17d6c0": "柯达 Portra 400",
  "e826689598ca246a37198389c10a5159e37c2cbe2961a40d56d20f50d39a5d39": "柯达 5207 电影卷",
  "f6cee5a65fb954ced24b056e08c1b2c5e2b592e644b6bb97e90605eb4795d032": "柯达 5219 / 800T 夜景",
  "e24d60ccef369c63f97f7148e757439833b8a646afd81af6167e99ae2f20f680": "柯达 ColorPlus 200",
  "62d62be5bc4fb7153dcaad3f066b48092e20c4fcbc56f08a46832c07bad6f005": "柯达金 200",
  "d80c09581febebaf4a56f53a84b611fcda89afc1477750bd5fd8b838c0c42947": "徕卡 M Tone",
  "10bd9a8874125dd30b31fa56e5affe1718a32c3314fc3b22b4801a757dbef316": "徕卡 Q Classic",
  "e8c02b7df9e2d173e40be0f87ffd69134078f49121afbbfc97e58fbcaa97effb": "理光 GR3 正片",
  "8b47b4699a3494bbe1be10ae29a71c9871ce05ecc3ead841f17b203f41798b90": "理光 GR3 负片",
  "7a3a0c918dbf2d7c1c95e41abbb797fd82ebb6873b75e2f1dbd240488b900991": "理光 GR3 高反差黑白",
  "bd5df0fed18d78b432def93ba3935996fba8c0e5da1d8b804459f949ad1ffe1d": "干净冷白皮人像",
  "5f1514e52d19cc90f0542a354e722aa42e550c9e8556c7d5820d3c8d0e2b816c": "索尼 FL 胶片",
  "99c6f3e4bc8f2efb9117bd182c12293adeff5562ebe865717046b2b9aa3e9cec": "富士 Pro 400H",
  "9e4718c504722f29f325f2c971dfda2631c8c836d146d85410ef67b9a273db40": "富士 Velvia 50 风光",
  "afec1b282e72ebb89a6fb897b57002c336e9a0d3510eb058c5ef8796e880b413": "富士 Acros 100 黑白",
  "4519ec971c98ed3b8f5bea03c4ee311e03ae502c647b608dee5b6014cd2befe8": "柯达 Ektar 100",
  "937475ef714e1a4e0114a571300ec17fe8d13d448beb65f50d6d7b1beecf2799": "柯达 Kodachrome 64",
  "61cfa6dddd059d243e119472026fc3c8e3ea99e755b92c614377cc40c0e9cef1": "柯达 Tri-X 400 黑白",
  "7590d00906977fbfc3d66ca7b13dc35f4828c457c96985f996ff3aa78bb62e68": "徕卡 CCD",
  "4a2e232f46f2d314cdb11a9190c9d1488e27055263651585603381a79c1bb5e6": "徕卡黑白",
  "9d56101c66b631934b5179c230af40f334bc0f19dc7fd8e56eb85472a4d595ad": "哈苏自然",
  "998b3bce3190ec54a34dadb519e2baa27b8ac3c5dd39151a7f6f55117d1d466c": "哈苏人像",
  "8fbdd66bc45071c1f7100bb06b2275d1718f032ad2b8816fb03ea2ff82e11e3f": "电影青橙 · Z30 版",
  "7507428258238537ade7cc043e2ef00419251c532076d76f555cb87e5e3bb4f3": "日系空气",
  "740cdecd55ec883691face6e6c4bbf6f0684194cbc3bd92c3d6712bef4744b1c": "电影质感",
  "e695c69d9bda47743799320f58bdd49bb94462c073794f6a8d083e021f9af9d3": "夜景风光",
  "0846ad2564458f46d3f9e9fa76b289a84ef51cba57e897321b358eb371601295": "风光自然",
  "ffbf81ef1e2eafcf20b538b058bab21bbe02d3fa7e1ddb6593f422b4abbe52a1": "复古人像",
  "dbb96ce0853d094da2f77d0bebae5dd2c8e5d4ef9ca51ecdc51a63721212dccb": "柔和哑光",
  "9bfec8edd89f65b8509dd20150ec3e818e125c0bbbad65c64f7a1fab5ed8adc6": "月光冷调",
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
