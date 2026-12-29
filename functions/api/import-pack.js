// One-time, write-once import into an isolated namespace.
const ids = new Set(["fuji-nc", "fuji-cc", "fuji-nn", "fuji-ra", "kodak-portra-400", "kodak-5207e", "kodak-5219t", "kodak-colorplus-200", "kodak-gold-200", "leica-mtone", "leica-qclassic", "ricoh-gr3-p", "ricoh-gr3-n", "ricoh-gr3-hibw", "cold-white-portrait", "sony-fl-film", "fuji-pro400h", "fuji-velvia-50", "fuji-acros-100", "kodak-ektar-100", "kodachrome-64", "kodak-trix-400", "leica-ccd", "leica-mono", "hasselblad-natural", "hasselblad-portrait", "cinema-teal", "airy-day", "film-look", "night-scenery", "natural-landscape", "vintage-portrait", "soft-matte", "moonlight"]);
export async function onRequestPost({request,env}) {
  const token = new TextEncoder().encode(request.headers.get('X-Import') || '');
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256',token))]
    .map(x=>x.toString(16).padStart(2,'0')).join('');
  if (digest !== "a6c9a4c3dacbdc9b085919764d70b3669c7dc3a9673648b51a4f77f6aa1dcc3b") return new Response(null,{status:403});
  const name = new URL(request.url).searchParams.get('name') || '';
  const [id,ext] = name.split('.');
  const size = Number(request.headers.get('content-length'));
  if (!ids.has(id) || name !== id+'.'+ext || !(
    (ext==='cube' && size>0 && size<2000000) || (ext==='YF4' && size===17306112) ||
    (ext==='L84' && size===4259840))) return new Response(null,{status:400});
  const result = await env.BUCKET.put('z30-pack/'+name,request.body,{
    onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/octet-stream'}
  });
  return new Response(result?'stored':'exists');
}
