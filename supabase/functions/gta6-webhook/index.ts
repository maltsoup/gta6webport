const WEBHOOK = Deno.env.get('DISCORD_WEBHOOK_URL') ?? '';

const SITE_ORIGINS = new Set([
  'https://grandtheftgta.127broadband.net',
  'https://www.grandtheftgta.127broadband.net',
  'https://maltsoup.github.io',
  'http://127.0.0.1:8000',
  'http://localhost:8000',
  'http://127.0.0.1:8080',
  'http://localhost:8080',
  'http://127.0.0.1:8811',
  'http://localhost:8811',
]);

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = origin && SITE_ORIGINS.has(origin)
    ? origin
    : 'https://grandtheftgta.127broadband.net';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function clip(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

async function lookupLocation(ip: string): Promise<{ country: string; city: string }> {
  if (!ip || ip === 'unknown') return { country: 'unknown', city: '' };
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return { country: 'unknown', city: '' };
    const data = await res.json();
    if (!data?.success) return { country: 'unknown', city: '' };
    const country = data.country_code
      ? `${data.country_code} — ${data.country}`
      : 'unknown';
    const city = [data.city, data.region].filter(Boolean).join(', ');
    return { country, city };
  } catch {
    return { country: 'unknown', city: '' };
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const headers = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers });
  }
  if (!origin || !SITE_ORIGINS.has(origin)) {
    return new Response('Forbidden', { status: 403, headers });
  }
  if (!WEBHOOK) {
    return new Response('Webhook not configured', { status: 500, headers });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(await req.text());
  } catch {
    // A missing or invalid body is fine; the request headers are the useful part.
  }

  const ip = req.headers.get('cf-connecting-ip')
    || req.headers.get('x-real-ip')
    || (req.headers.get('x-forwarded-for') ?? '').split(',').pop()?.trim()
    || 'unknown';
  const headerCountry = req.headers.get('cf-ipcountry') || '';
  const location = headerCountry ? { country: headerCountry, city: '' } : await lookupLocation(ip);
  const userAgent = clip(req.headers.get('user-agent'), 400);
  const page = clip(payload.page, 500) || 'unknown';
  const referrer = clip(payload.referrer, 500);
  const language = clip(payload.language, 80);
  const timezone = clip(payload.timezone, 80);

  const fields: Array<Record<string, unknown>> = [
    { name: 'IP', value: `\`${ip}\``, inline: true },
    { name: 'Country', value: location.country, inline: true },
  ];
  if (location.city) fields.push({ name: 'Location', value: location.city, inline: true });
  fields.push({ name: 'Page', value: page, inline: false });
  if (referrer) fields.push({ name: 'Referrer', value: referrer, inline: false });
  if (language || timezone) {
    fields.push({ name: 'Client', value: [language, timezone].filter(Boolean).join(' · '), inline: true });
  }
  if (userAgent) fields.push({ name: 'User agent', value: userAgent, inline: false });

  const message = {
    username: 'GTA6 site',
    allowed_mentions: { parse: [] },
    embeds: [{
      title: 'GTA6 opening started',
      color: 0xe8b44a,
      timestamp: new Date().toISOString(),
      fields,
    }],
  };

  const res = await fetch(WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
  });

  if (!res.ok) {
    const retry = res.headers.get('retry-after');
    return new Response(JSON.stringify({ ok: false, status: res.status }), {
      status: res.status === 429 ? 429 : 502,
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        ...(retry ? { 'Retry-After': retry } : {}),
      },
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
});
