export const config = {
  matcher: ['/admin', '/admin/', '/admin/:path*'],
};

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

const LOGIN_HTML = `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Přihlášení — Fit4Health Admin</title>
  <meta name="robots" content="noindex, nofollow" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100svh; display: grid; place-items: center; padding: 1.25rem;
      background: radial-gradient(circle at 75% 15%, rgba(212,175,122,0.12), transparent 50%), #0C0B0A;
      color: #F5F0E8; font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    }
    .card {
      width: min(410px, 100%); padding: 2.2rem 2rem; border-radius: 20px;
      background: #161310; border: 1px solid rgba(218,195,162,0.22);
      box-shadow: 0 28px 65px rgba(0,0,0,0.55);
    }
    .brand { font-family: 'Cormorant Garamond', Georgia, serif; font-size: 2.1rem; color: #D4AF7A; margin: 0 0 0.15rem; line-height: 1.05; }
    .sub { font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: #877D72; margin: 0 0 1.8rem; }
    label { display: block; font-size: 0.76rem; color: #AFA598; margin-bottom: 0.45rem; font-weight: 500; }
    .pw-wrap { position: relative; margin-bottom: 1rem; }
    input {
      width: 100%; padding: 0.82rem 3.8rem 0.82rem 0.95rem; border-radius: 10px;
      border: 1px solid rgba(218,195,162,0.28); background: #0C0B0A; color: #F5F0E8; font-size: 0.95rem;
    }
    input:focus { outline: none; border-color: #D4AF7A; }
    .toggle {
      position: absolute; right: 0.75rem; top: 50%; transform: translateY(-50%);
      background: none; border: 0; color: #AFA598; font-size: 0.76rem; cursor: pointer;
    }
    .submit {
      width: 100%; padding: 0.86rem 1.2rem; border-radius: 999px; border: 0;
      background: #D4AF7A; color: #0C0B0A; font-weight: 600; font-size: 0.9rem; cursor: pointer;
      transition: background 0.2s, transform 0.2s;
    }
    .submit:hover { background: #E5C697; }
    .submit:disabled { opacity: 0.65; cursor: not-allowed; }
    .err { display: none; margin: 0.85rem 0 0; font-size: 0.82rem; color: #e27f73; text-align: center; }
    .back { display: block; margin-top: 1.4rem; text-align: center; font-size: 0.8rem; color: #877D72; text-decoration: none; }
    .back:hover { color: #D4AF7A; }
  </style>
</head>
<body>
  <form class="card" id="loginForm">
    <h1 class="brand">Fit4Health</h1>
    <p class="sub">Administrace webu</p>
    <label for="pw">Heslo</label>
    <div class="pw-wrap">
      <input type="password" id="pw" autocomplete="current-password" required autofocus placeholder="Zadejte heslo…" />
      <button type="button" class="toggle" id="pwToggle">Zobrazit</button>
    </div>
    <button type="submit" class="submit" id="submitBtn">Přihlásit se</button>
    <p class="err" id="errBox"></p>
    <a href="/" class="back">← Zpět na web</a>
  </form>
  <script>
    const pw = document.getElementById('pw');
    const toggle = document.getElementById('pwToggle');
    const form = document.getElementById('loginForm');
    const btn = document.getElementById('submitBtn');
    const err = document.getElementById('errBox');
    toggle.addEventListener('click', () => {
      const show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Skrýt' : 'Zobrazit';
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Ověřuji…';
      try {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pw.value }),
        });
        if (res.ok) {
          window.location.reload();
        } else {
          const data = await res.json().catch(() => ({}));
          err.textContent = data.error || 'Nesprávné heslo.';
          err.style.display = 'block';
        }
      } catch {
        err.textContent = 'Chyba spojení se serverem.';
        err.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Přihlásit se';
      }
    });
  </script>
</body>
</html>`;

export default async function middleware(request) {
  const expectedPass = process.env.ADMIN_PASSWORD;
  if (!expectedPass) {
    return new Response('Admin je zablokovaný (chybí ADMIN_PASSWORD na Vercelu).', { status: 500 });
  }

  const expectedToken = await hashPass(expectedPass);
  const actualToken = getCookie(request.headers.get('cookie'), 'f4h_auth');

  if (actualToken && actualToken === expectedToken) {
    return new Response(null, {
      headers: { 'x-middleware-next': '1' },
    });
  }

  return new Response(LOGIN_HTML, {
    status: 401,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}