// Vercel Serverless Function: GET /api/lyft?slat=..&slng=..&elat=..&elng=..
// Needs env vars LYFT_CLIENT_ID and LYFT_CLIENT_SECRET (from developer.lyft.com).

let cached = { token: null, expires: 0 };

async function getToken() {
  if (cached.token && Date.now() < cached.expires) return cached.token;
  const basic = Buffer.from(`${process.env.LYFT_CLIENT_ID}:${process.env.LYFT_CLIENT_SECRET}`).toString('base64');
  const res = await fetch('https://api.lyft.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${basic}` },
    body: JSON.stringify({ grant_type: 'client_credentials', scope: 'public' }),
  });
  if (!res.ok) throw new Error(`Lyft auth failed (${res.status})`);
  const data = await res.json();
  cached = { token: data.access_token, expires: Date.now() + Math.max(60, (data.expires_in || 3600) - 120) * 1000 };
  return cached.token;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.LYFT_CLIENT_ID || !process.env.LYFT_CLIENT_SECRET) return res.status(501).json({ error: 'not_configured' });
  const q = req.query || {};
  const [slat, slng, elat, elng] = ['slat', 'slng', 'elat', 'elng'].map((k) => Number(q[k]));
  if ([slat, slng, elat, elng].some((v) => !Number.isFinite(v))) return res.status(400).json({ error: 'bad_coordinates' });
  try {
    const token = await getToken();
    const r = await fetch(`https://api.lyft.com/v1/cost?start_lat=${slat}&start_lng=${slng}&end_lat=${elat}&end_lng=${elng}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return res.status(502).json({ error: 'lyft_error', status: r.status });
    const data = await r.json();
    const estimates = (data.cost_estimates || [])
      .filter((e) => e.is_valid_estimate !== false)
      .map((e) => {
        const a = Number(e.estimated_cost_cents_min) / 100;
        const b = Number(e.estimated_cost_cents_max) / 100;
        return { type: e.ride_type, name: e.display_name, min: Math.min(a, b), max: Math.max(a, b),
          surgePct: e.primetime_percentage || '0%', miles: e.estimated_distance_miles, seconds: e.estimated_duration_seconds };
      });
    return res.status(200).json({ fetchedAt: new Date().toISOString(), estimates });
  } catch (err) {
    return res.status(502).json({ error: 'failed', message: String(err.message || err) });
  }
};
