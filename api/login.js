async function hashPass(value) {
  const data = new TextEncoder().encode(`${value}:f4h_v1`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedPass = process.env.ADMIN_PASSWORD;
  if (!expectedPass) {
    return res.status(500).json({ error: 'Chybí ADMIN_PASSWORD na Vercelu.' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  if (!body.password || body.password !== expectedPass) {
    return res.status(401).json({ error: 'Nesprávné heslo.' });
  }

  const token = await hashPass(expectedPass);
  res.setHeader(
    'Set-Cookie',
    `f4h_auth=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`
  );
  return res.status(200).json({ ok: true });
}