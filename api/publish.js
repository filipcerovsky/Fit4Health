export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { password, message, edits } = req.body || {};

    const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
    const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
    const GITHUB_REPO = process.env.GITHUB_REPO; // např. "tvoje-jmeno/tvuj-web"
    const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
    const FILE_PATH = process.env.VISUAL_CONFIG_PATH || 'visual-edits.json';

    if (!ADMIN_PASSWORD || !GITHUB_TOKEN || !GITHUB_REPO) {
      return res.status(500).json({ error: 'Chybí Vercel Environment Variables (ADMIN_PASSWORD, GITHUB_TOKEN, GITHUB_REPO).' });
    }

    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({ error: 'Špatné admin heslo.' });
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
    const getRes = await fetch(`${apiBase}?ref=${GITHUB_BRANCH}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    // 2. Zakódovat obsah do Base64
    const payload = JSON.stringify(
      { updatedAt: new Date().toISOString(), edits: edits || {} },
      null,
      2
    );
    const contentBase64 = Buffer.from(payload, 'utf8').toString('base64');

    // 3. Commit do GitHubu
    const putBody = {
      message: message || 'Visual editor update',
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