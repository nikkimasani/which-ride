// Cloudflare Pages Function: GET /api/lyft?slat=..&slng=..&elat=..&elng=..
// Needs env vars LYFT_CLIENT_ID and LYFT_CLIENT_SECRET (from developer.lyft.com).

let cached = { token: null, expires: 0 };

async function getToken(env) {
  if (cached.token && Date.now() < cached.expires) return cached.token;
  const res = await fetch('https://api.lyft.com/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + btoa(`${env.LYFT_CLIENT_ID}:${env.LYFT_CLIENT_SECRET}`),
    },
    body: JSON.stringify({ grant_type: 'client_credentials', scope: 'public' }),
  });
  if (!res.ok) throw new Error(`Lyft auth failed (${res.status})`);
  const data = await res.json();
  cached = {
    token: data.access_token,
    expires: Date.now() + Math.max(60, (data.expires_in || 3600) - 120) * 1000,
  };
  return cached.token;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export async function onRequestGet({ request, env }) {
  if (!env.LYFT_CLIENT_ID || !env.LYFT_CLIENT_SECRET) {
    return json({ error: 'not_configured' }, 501);
  }
  const p = new URL(request.url).searchParams;
  const vals = ['slat', 'slng', 'elat', 'elng'].map((k) => Number(p.get(k)));
  if (vals.some((v) => !Number.isFinite(v))) return json({ error: 'bad_coordinates' }, 400);
  const [slat, slng, elat, elng] = vals;

  try {
    const token = await getToken(env);
    const url =
      `https://api.lyft.com/v1/cost?start_lat=${slat}&start_lng=${slng}` +
      `&end_lat=${elat}&end_lng=${elng}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return json({ error: 'lyft_error', status: res.status }, 502);
    const data = await res.json();
    const estimates = (data.cost_estimates || [])
      .filter((e) => e.is_valid_estimate !== false)
      .map((e) => {
        const a = Number(e.estimated_cost_cents_min) / 100;
        const b = Number(e.estimated_cost_cents_max) / 100;
        return {
          type: e.ride_type,
          name: e.display_name,
          min: Math.min(a, b),
          max: Math.max(a, b),
          surgePct: e.primetime_percentage || '0%',
          miles: e.estimated_distance_miles,
          seconds: e.estimated_duration_seconds,
        };
      });
    return json({ fetchedAt: new Date().toISOString(), estimates });
  } catch (err) {
    return json({ error: 'failed', message: String(err.message || err) }, 502);
  }
}
