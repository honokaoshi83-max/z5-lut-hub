// POST /api/luts/:id/like -> Toggle like in Cloudflare D1
export async function onRequestPost({ params, request, env }) {
  if (!env.DB) return Response.json({ error: 'DB missing' }, { status: 500 });

  const lutId = String(params.id || '').slice(0, 64);
  let body = {};
  try { body = await request.json(); } catch {}
  const clientId = String(body.clientId || '').slice(0, 64);
  if (!lutId || !clientId) {
    return Response.json({ error: 'Missing lutId or clientId' }, { status: 400 });
  }

  const existing = await env.DB.prepare(
    'SELECT 1 FROM lut_likes WHERE lut_id = ? AND client_id = ?'
  ).bind(lutId, clientId).first();

  let liked;
  const delta = existing ? -1 : 1;
  if (existing) {
    await env.DB.prepare('DELETE FROM lut_likes WHERE lut_id = ? AND client_id = ?').bind(lutId, clientId).run();
    liked = false;
  } else {
    await env.DB.prepare('INSERT INTO lut_likes (lut_id, client_id, created_at) VALUES (?, ?, ?)').bind(
      lutId, clientId, new Date().toISOString()
    ).run();
    liked = true;
  }

  if (/^z(?:5|30)_builtin_/.test(lutId)) {
    await env.DB.prepare(
      `INSERT INTO seed_stats (lut_id, likes_delta, downloads_delta) VALUES (?, ?, 0)
       ON CONFLICT(lut_id) DO UPDATE SET likes_delta = likes_delta + ?`
    ).bind(lutId, delta, delta).run();
  } else {
    await env.DB.prepare('UPDATE luts SET likes = MAX(0, likes + ?) WHERE id = ?').bind(delta, lutId).run();
  }

  return Response.json({ liked, delta });
}
