// GET /api/files/<r2-key> -> Stream .L84 or source (.cube/.3dl/.png/.wl3) directly from Cloudflare R2
export async function onRequestGet({ params, request, env }) {
  if (!env.BUCKET) return new Response('R2 BUCKET binding missing', { status: 500 });

  const rawPath = Array.isArray(params.path) ? params.path.join('/') : String(params.path || '');
  const key = decodeURIComponent(rawPath);
  if (!key || key.includes('..')) return new Response('Invalid key', { status: 400 });

  const obj = await env.BUCKET.get(key);
  if (!obj) return new Response('File not found', { status: 404 });

  const url = new URL(request.url);
  const downloadName = url.searchParams.get('name');
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  if (downloadName) {
    headers.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`);
  }

  return new Response(obj.body, { headers });
}
