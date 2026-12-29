async function hashPass(value) {
  const data = new TextEncoder().encode(`${value}:f4h_v1`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getCookie(cookieHeader, name) {
  const parts = (cookieHeader || '').split(';');
  for (const part of parts) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedPass = process.env.ADMIN_PASSWORD;
  if (!expectedPass) {
    return res.status(500).json({ error: 'Chybí ADMIN_PASSWORD na Vercelu.' });
  }

  const expectedToken = await hashPass(expectedPass);
  const actualToken = getCookie(req.headers.cookie, 'f4h_auth');
  if (!actualToken || actualToken !== expectedToken) {
    return res.status(401).json({ error: 'Přihlášení vypršelo — obnov stránku a přihlas se znovu.' });
  }

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || 'main';

  if (!token || !repo) {
    return res.status(500).json({
      error: `Chybí na Vercelu: ${!token ? 'GITHUB_TOKEN ' : ''}${!repo ? 'GITHUB_REPO' : ''}`.trim(),
    });
  }

  const state = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
  if (!state || typeof state !== 'object') {
    return res.status(400).json({ error: 'Neplatná data.' });
  }

  const url = `https://api.github.com/repos/${repo}/contents/data/site-config.json`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'Fit4Health-Admin',
  };

  try {
    let sha;
    const getRes = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const content = Buffer.from(JSON.stringify(state, null, 2), 'utf8').toString('base64');
    const putRes = await fetch(url, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: 'Aktualizace obsahu z /admin',
        content,
        branch,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!putRes.ok) {
      const errText = await putRes.text();
      return res.status(putRes.status).json({ error: `Chyba GitHub API (${putRes.status})`, details: errText });
    }

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Serverová chyba při ukládání na GitHub.' });
  }
}