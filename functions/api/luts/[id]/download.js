// POST /api/luts/:id/download -> Increment download counter in Cloudflare D1
export async function onRequestPost({ params, env }) {
  if (!env.DB) return Response.json({ error: 'DB missing' }, { status: 500 });

  const lutId = String(params.id || '').slice(0, 64);
  if (!lutId) return Response.json({ error: 'Missing lutId' }, { status: 400 });

  if (/^z(?:5|30)_builtin_/.test(lutId)) {
    await env.DB.prepare(
      `INSERT INTO seed_stats (lut_id, likes_delta, downloads_delta) VALUES (?, 0, 1)
       ON CONFLICT(lut_id) DO UPDATE SET downloads_delta = downloads_delta + 1`
    ).bind(lutId).run();
  } else {
    await env.DB.prepare('UPDATE luts SET downloads = downloads + 1 WHERE id = ?').bind(lutId).run();
  }

  return Response.json({ ok: true });
}
