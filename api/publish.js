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

function getCookie(req, name) {
  const raw = req.headers.cookie || '';
  const match = raw
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : '';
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

  try {
    const rawEnvPass = process.env.ADMIN_PASSWORD;
    const ADMIN_PASSWORD = typeof rawEnvPass === 'string' ? rawEnvPass.trim() : '';
    const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
    const GITHUB_REPO = process.env.GITHUB_REPO;
    const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
    const FILE_PATH = process.env.SITE_CONFIG_PATH || 'data/site-config.json';

    if (!ADMIN_PASSWORD || !GITHUB_TOKEN || !GITHUB_REPO) {
      return res.status(500).json({
        error: 'Chybí Vercel Environment Variables (ADMIN_PASSWORD, GITHUB_TOKEN, GITHUB_REPO).',
      });
    }

    // Ověření přes HttpOnly cookie f4h_auth (stejný hash jako login.js a middleware.js)
    const expectedToken = await hashPass(ADMIN_PASSWORD);
    const cookieToken = getCookie(req, 'f4h_auth');
    if (!cookieToken || !safeEqual(cookieToken, expectedToken)) {
      return res.status(401).json({ error: 'Neautorizováno — přihlas se znovu do /admin.' });
    }

    let body;
    try {
      body = parseBody(req);
    } catch {
      return res.status(400).json({ error: 'Neplatný JSON v požadavku.' });
    }

    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      return res.status(400).json({ error: 'Prázdná data k publikování.' });
    }

    const apiBase = `https://api.github.com/repos/${GITHUB_REPO}/contents/${FILE_PATH}`;
    const headers = {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    };

    // 1. Získat SHA existujícího souboru (pokud existuje)
    let sha;
    const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(GITHUB_BRANCH)}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    // 2. Zakódovat obsah do Base64
    const payload = JSON.stringify(body, null, 2);
    const contentBase64 = Buffer.from(payload, 'utf8').toString('base64');

    // 3. Commit do GitHubu
    const putBody = {
      message: 'Admin CMS update: site-config.json',
      content: contentBase64,
      branch: GITHUB_BRANCH,
      ...(sha ? { sha } : {}),
    };

    const putRes = await fetch(apiBase, {
      method: 'PUT',
      headers,
      body: JSON.stringify(putBody),
    });

    if (!putRes.ok) {
      const errText = await putRes.text();
      return res.status(putRes.status).json({ error: `GitHub API chyba: ${errText}` });
    }

    const result = await putRes.json();
    return res.status(200).json({ ok: true, commit: result.commit?.sha });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Interní chyba serveru' });
  }
}