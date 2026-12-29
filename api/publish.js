export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Ověření hesla stejného jako v middleware.js
  const expectedPass = process.env.ADMIN_PASSWORD;
  if (!expectedPass) {
    return res.status(500).json({ error: 'Chybí ADMIN_PASSWORD na Vercelu.' });
  }

  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Basic ')) {
    return res.status(401).json({ error: 'Neautorizováno.' });
  }

  try {
    const decoded = Buffer.from(auth.slice(6), 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    const pass = idx >= 0 ? decoded.slice(idx + 1) : '';
    if (pass !== expectedPass) {
      return res.status(401).json({ error: 'Neplatné heslo.' });
    }
  } catch {
    return res.status(401).json({ error: 'Neplatná autorizace.' });
  }

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || 'main';

  if (!token || !repo) {
    return res.status(500).json({ error: 'Chybí GITHUB_TOKEN nebo GITHUB_REPO na Vercelu.' });
  }

  const state = req.body;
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
      return res.status(putRes.status).json({ error: 'Chyba GitHub API', details: errText });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Serverová chyba při ukládání na GitHub.' });
  }
}