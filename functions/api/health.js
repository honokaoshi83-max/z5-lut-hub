// GET /api/health - Verify Cloudflare D1 & R2 bindings
export async function onRequestGet({ env }) {
  const hasD1 = Boolean(env && env.DB);
  const hasR2 = Boolean(env && env.BUCKET);
  let dbReady = false;

  if (hasD1) {
    try {
      await env.DB.prepare('SELECT 1 FROM luts LIMIT 1').first();
      dbReady = true;
    } catch {
      dbReady = false;
    }
  }

  return Response.json({
    ok: hasD1 && hasR2 && dbReady,
    mode: 'cloudflare',
    d1: hasD1,
    dbReady,
    r2: hasR2
  });
}
