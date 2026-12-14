import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { loadEnv } from 'vite';
const env = { ...loadEnv('production', process.cwd(), ''), ...process.env };
for (const key of Object.keys(env)) assert.ok(!/^VITE_.*(?:SECRET|PASSWORD|TOKEN|API_KEY|DATABASE_URL)/i.test(key), `Do not expose a server credential as ${key}.`);
const files = await readdir('dist/assets');
assert.ok(!files.some((name) => /onlineReviews|\.json$/i.test(name)), 'Training source must not be published as a static asset.');
const publicText = await Promise.all(files.filter((name) => /\.(js|css)$/.test(name)).map((name) => readFile(`dist/assets/${name}`, 'utf8')));
for (const name of ['GROQ_API_KEY', 'DATABASE_URL', 'MVP_REVIEW_PASSWORD', 'MVP_SESSION_SECRET']) {
  const value = env[name];
  if (value?.length >= 12) assert.ok(!publicText.some((text) => text.includes(value)), `Server credential ${name} was included in the frontend.`);
}
const config = JSON.parse(await readFile('vercel.json', 'utf8'));
assert.equal(config.framework, 'vite'); assert.equal(config.outputDirectory, 'dist');
assert.match(config.functions['api/**/*.js'].includeFiles, /system-prompt-store/);
assert.match(config.functions['api/**/*.js'].includeFiles, /onlineReviews/);
for (const endpoint of ['ai/analyze', 'ai/status', 'auth/login', 'auth/session', 'auth/logout', 'store/operations', 'store/training', 'training/source']) {
  assert.equal(typeof (await import(`../api/${endpoint}.js`)).default, 'function');
}
const source = JSON.parse(await readFile('src/data/onlineReviews.json', 'utf8'));
assert.ok(Buffer.byteLength(JSON.stringify(source)) < 4400000, 'Training source is approaching the Vercel response-size limit; paginate it before deploying.');
console.log('Deploy checks passed: 8 API entry points, protected dataset, required server files, no server credentials in frontend.');
