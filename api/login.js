async function hashPass(value) {
  const data = new TextEncoder().encode(`${value}:f4h_v1`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}');
  }
  return {};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawEnvPass = process.env.ADMIN_PASSWORD;
  const expectedPass = typeof rawEnvPass === 'string' ? rawEnvPass.trim() : '';
  if (!expectedPass) {
    return res.status(500).json({ error: 'Chybí ADMIN_PASSWORD na Vercelu.' });
  }

  let body;
  try {
    body = parseBody(req);
  } catch {
    return res.status(400).json({ error: 'Neplatný JSON v požadavku.' });
  }

  const inputPass = typeof body.password === 'string' ? body.password : '';
  if (!inputPass) {
    return res.status(401).json({ error: 'Zadej heslo.' });
  }

  const [expectedToken, inputToken] = await Promise.all([
    hashPass(expectedPass),
    hashPass(inputPass),
  ]);

  if (!safeEqual(inputToken, expectedToken)) {
    return res.status(401).json({ error: 'Nesprávné heslo.' });
  }

  const host = req.headers.host || '';
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const secureFlag = isLocal ? '' : '; Secure';

  res.setHeader(
    'Set-Cookie',
    `f4h_auth=${expectedToken}; Path=/; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=604800`
  );

  return res.status(200).json({ ok: true });
}