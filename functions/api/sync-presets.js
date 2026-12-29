// One-time import. Only the 16 pre-verified binaries below can be written.
const allowed = {
  "lut_1798515220025_7wspqi.L84": "2f548cfb6bd6bc9b8ebe9dd93f989068023bea2fc8a6d6ab3e00989f4a1e42a8",
  "lut_1798515220025_7wspqi.YF4": "06e72cd106423a4a7364a7c63d309a2eee0c224b79358ae0b1df1e294141928d",
  "lut_1798517041090_y3pcxo.L84": "fdc84cca313b567c09cfebe5d736d3ea253d5babe264c01fa1be9714a93d4af2",
  "lut_1798517041090_y3pcxo.YF4": "be4cba211094212cac07fc45dde8c6f90600efa43ea6da4e7458d39c2937f0e2",
  "lut_1798523044104_nfqmh3.YF4": "e700844763b21c55fdf3383d11f2ac7fc93d4283d04092bcdc00492593fa2eb9",
  "lut_1798523223008_nvmqb8.YF4": "bd6a21cd549b66e52a104ffdc08d231789ba5c0213b89e67fc51a92be8e0fd20",
  "z5_builtin_1.YF4": "342883b0c04ef0c5fb31abff4b534b14bef99ad120eb33e5693b331bdc2077f8",
  "z5_builtin_10.YF4": "dc308b9964d242609f5e690bb50b715b421434a0a56eb29038b14f5fd74bc955",
  "z5_builtin_2.YF4": "b7449f31ed0a1b2ee4b85317ad7cd0fde7392349f83418080f8407298ee9bc78",
  "z5_builtin_3.YF4": "947b1f7456fc9d3576ca9c465fbe09146b13768522abb52b83f20e41a95eedba",
  "z5_builtin_4.YF4": "046c14e55f4e8cde34ab6c5afd71076ea5641ab050635fa2516ea47cbd7f2900",
  "z5_builtin_5.YF4": "16424b7d1f2b2164041ed8c3ad1846246f506a6cfafffa4070320a583ee9221f",
  "z5_builtin_6.YF4": "0ba9fb69d2be050ccd585154050f4cb31f7321257c65f9d6ebf7ad4e98db2c82",
  "z5_builtin_7.YF4": "61ca7837619fd04d44c97747e28ef4bde5267d232ac95cf988c4261430d79845",
  "z5_builtin_8.YF4": "e5a5eea34126a9d54f2385e1c6d6a447c17579f9a278a48af5f708b4ba7a8d03",
  "z5_builtin_9.YF4": "acac7c779e0f464880135ee9dd2f89209b66e3f21c8076f511c93989c0e7622d"
};
export async function onRequestPost({request, env}) {
  const name = new URL(request.url).searchParams.get('name');
  if (!Object.hasOwn(allowed, name)) return new Response(null, {status:404});
  const size = name.endsWith('.L84') ? 4259840 : 17306112;
  if (Number(request.headers.get('content-length')) !== size) return new Response(null, {status:400});
  const data = await request.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256',data))]
    .map(b=>b.toString(16).padStart(2,'0')).join('');
  if (hash !== allowed[name]) return new Response(null, {status:400});
  const key = 'catalog-v1/' + name;
  const result = await env.BUCKET.put(key, data, {
    onlyIf: {etagDoesNotMatch:'*'}, httpMetadata: {contentType:'application/octet-stream'}
  });
  return new Response(result ? 'stored' : 'exists');
}
