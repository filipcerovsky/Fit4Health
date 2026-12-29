export const config = {
  matcher: ['/admin', '/admin/:path*'],
};

export default function middleware(request) {
  const expectedPass = process.env.ADMIN_PASSWORD;
  if (!expectedPass) {
    return new Response('Admin je zablokovaný (chybí ADMIN_PASSWORD na Vercelu).', { status: 500 });
  }

  const auth = request.headers.get('authorization');
  if (auth && auth.startsWith('Basic ')) {
    try {
      const decoded = atob(auth.slice(6));
      const idx = decoded.indexOf(':');
      const pass = idx >= 0 ? decoded.slice(idx + 1) : '';
      if (pass === expectedPass) {
        return;
      }
    } catch {
      // Neplatný Authorization header
    }
  }

  return new Response('Přístup odepřen', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="Fit4Health Admin", charset="UTF-8"',
    },
  });
}