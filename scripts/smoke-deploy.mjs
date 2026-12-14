const [target, flag] = process.argv.slice(2);
try {
  const base = new URL(target);
  if (base.username || base.password || base.search || base.hash || (base.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(base.hostname))) throw Error('Use an HTTPS deployment URL, without credentials or query strings.');
  if (!process.env.MVP_REVIEW_PASSWORD) throw Error('Set MVP_REVIEW_PASSWORD locally before running this check.');
  async function call(path, options = {}) {
    const response = await fetch(new URL(path, base), { redirect: 'error', signal: AbortSignal.timeout(65000), ...options });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  }
  const anonymous = await call('/api/store/operations');
  if (anonymous.response.status !== 401) throw Error(`Anonymous API expected 401, received ${anonymous.response.status}. Check deployment protection and server configuration.`);
  const login = await call('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base.origin }, body: JSON.stringify({ username: 'admin', password: process.env.MVP_REVIEW_PASSWORD }) });
  if (!login.response.ok) throw Error(`Login failed (${login.response.status}). Check review credentials, DATABASE_URL and db:setup.`);
  const cookie = login.response.headers.getSetCookie().find((value) => value.startsWith('feedback_review_session='))?.split(';')[0];
  if (!cookie) throw Error('The login response did not set a session cookie.');
  for (const path of ['/api/auth/session', '/api/store/operations', '/api/store/training', '/api/training/source', '/api/ai/status']) {
    const result = await call(path, { headers: { Cookie: cookie } });
    if (!result.response.ok) throw Error(`Smoke check failed: ${path} (${result.response.status}).`);
    console.log(`PASS ${path}`);
  }
  if (flag === '--ai') {
    const result = await call('/api/ai/analyze', { method: 'POST', headers: { Cookie: cookie, Origin: base.origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'Chờ hỗ trợ 30 phút, nhà vệ sinh bẩn.' }) });
    if (!result.response.ok || !Array.isArray(result.data.issues)) throw Error(`Live AI check failed (${result.response.status}).`);
    console.log('PASS live AI analysis');
  }
  const logout = await call('/api/auth/logout', { method: 'POST', headers: { Cookie: cookie, Origin: base.origin } });
  if (!logout.response.ok) throw Error('Logout check failed.');
  console.log('Smoke checks passed. No operational records were created or changed.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
