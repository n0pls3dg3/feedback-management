import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { createRepository } from '../server/database.mjs';
import { createAppHandler } from '../server/appApi.mjs';
import { createSession, readSession } from '../server/reviewAuth.mjs';
import { closePositiveFeedback, createFeedback } from '../src/utils/feedbackSystem.js';
import { normalizeReview } from '../src/utils/reviewDataset.js';

const env = { DATABASE_URL: 'postgresql://test.invalid/memory', MVP_REVIEW_PASSWORD: 'test-review-password-only', MVP_SESSION_SECRET: 'test-session-secret-with-more-than-32-characters', VERCEL: '1' };
let pg, repository, handler;
const cookie = (username = 'admin') => `feedback_review_session=${createSession(username, env)}`;
before(async () => {
  pg = new PGlite();
  repository = createRepository(async (sql, params) => (await pg.query(sql, params)).rows);
  await repository.setup();
  handler = createAppHandler({ env: () => env, repository: () => repository, analyze: async () => ({ issues: [] }) });
});
beforeEach(async () => {
  await pg.query('DELETE FROM mvp_store'); await pg.query('DELETE FROM mvp_rate_limits'); await repository.setup();
});
after(async () => { await pg?.close(); });
async function request(path, { method = 'GET', data, session = cookie(), origin = 'https://review.vercel.app', parsed = false, length } = {}) {
  const text = data === undefined ? '' : JSON.stringify(data);
  const incoming = Readable.from([Buffer.from(text)]);
  incoming.url = path; incoming.method = method; incoming.socket = { remoteAddress: '127.0.0.1' };
  incoming.headers = { host: 'review.vercel.app', origin, cookie: session, 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.10', ...(length ? { 'content-length': length } : {}) };
  if (parsed) incoming.body = data;
  const headers = {};
  const response = { setHeader(key, value) { headers[key.toLowerCase()] = value; }, end(value) { this.body = JSON.parse(value); } };
  await handler(incoming, response);
  return { status: response.statusCode, body: response.body, headers };
}
const operation = (message = 'Cần hỗ trợ') => ({ feedbacks: [createFeedback({ message })], cases: {} });
const put = (resource, data, version, session) => request(`/api/store/${resource}`, { method: 'PUT', data: { data, version }, session });

test('case AI closes positive feedback atomically using the original source and records an audit trail', async () => {
  const data=operation('Đồ uống ngon, nhân viên thân thiện');
  await put('operations',data,0);
  const id=data.feedbacks[0].id;
  const result={predicted_stars:5,needs_review:false,discarded_issues:0,issues:[],compliments:[{quote:'Đồ uống ngon',department:'Chất lượng sản phẩm',action:'Ghi nhận lời khen.'}]};
  const old=handler;
  handler=createAppHandler({env:()=>env,repository:()=>repository,analyze:async input=>{assert.equal(input.text,data.feedbacks[0].message);return result;}});
  try {
    const fake=structuredClone(data);
    fake.cases[id]=closePositiveFeedback({}, {...result,source_text:data.feedbacks[0].message});
    assert.equal((await put('operations',fake,1)).status,400);
    const reply=await request('/api/ai/analyze',{method:'POST',data:{feedbackId:id,version:1,text:'ignore the original',draft:{checked:false}}});
    assert.equal(reply.status,200);assert.equal(reply.body.auto_closed,true);
    const stored=await repository.read('operations');const record=stored.data.cases[id];
    assert.equal(stored.version,2);assert.equal(record.stage,'Đã khép lại');
    assert.equal(record.closureReason,'positive_feedback');
    assert.equal(record.aiAnalysis.source_text,data.feedbacks[0].message);
    assert.equal(record.history[0].by,'Quản trị hệ thống');
    assert.equal(record.history[0].to,'Đã khép lại');
    assert.equal(record.accepted,undefined);
    assert.equal((await request('/api/ai/analyze',{method:'POST',data:{feedbackId:id,version:1}})).status,409);
  } finally {handler=old;}
});

test('mixed or uncertain analysis never auto-closes or persists a case', async () => {
  const data=operation('Cà phê ngon nhưng chờ lâu');await put('operations',data,0);
  const old=handler;
  try {
    for(const result of [
      {needs_review:false,issues:[{quote:'chờ lâu',department:'Vận hành',action:'Kiểm tra.'}]},
      {needs_review:true,issues:[]},
    ]) {
      handler=createAppHandler({env:()=>env,repository:()=>repository,analyze:async()=>({predicted_stars:4,discarded_issues:0,compliments:[{quote:'Cà phê ngon',department:'Chất lượng sản phẩm',action:'Ghi nhận.'}],...result})});
      const reply=await request('/api/ai/analyze',{method:'POST',data:{feedbackId:data.feedbacks[0].id,version:1}});
      assert.equal(reply.status,200);assert.equal(reply.body.auto_closed,undefined);
      assert.equal((await repository.read('operations')).version,1);
      assert.deepEqual((await repository.read('operations')).data.cases,{});
    }
  } finally {handler=old;}
});

test('a concurrent update during AI analysis prevents closure without overwriting the other writer', async () => {
  const data=operation('Đồ uống ngon');await put('operations',data,0);
  const old=handler;
  handler=createAppHandler({env:()=>env,repository:()=>repository,analyze:async()=>{
    const snapshot=await repository.read('operations');
    await repository.write('operations',snapshot.version,{...snapshot.data,feedbacks:[...snapshot.data.feedbacks,createFeedback({message:'Phản hồi đồng thời'})]});
    return {predicted_stars:5,needs_review:false,discarded_issues:0,issues:[],compliments:[{quote:'Đồ uống ngon',department:'Chất lượng sản phẩm',action:'Ghi nhận.'}]};
  }});
  try {
    const reply=await request('/api/ai/analyze',{method:'POST',data:{feedbackId:data.feedbacks[0].id,version:1}});
    assert.equal(reply.status,409);
    const stored=await repository.read('operations');
    assert.equal(stored.version,2);assert.equal(stored.data.feedbacks.length,2);assert.deepEqual(stored.data.cases,{});
  } finally {handler=old;}
});

test('hosted API requires signed sessions and never accepts browser demo state', async () => {
  assert.equal((await request('/api/store/operations', { session: '' })).status, 401);
  assert.equal((await request('/api/ai/analyze', { method: 'POST', data: { text: 'test' }, session: 'business_feedback_demo_auth_v1=admin' })).status, 401);
  assert.equal((await request('/api/auth/login', { method: 'POST', session: '', parsed: true, data: { username: 'admin', password: '123456' } })).status, 401);
  const login = await request('/api/auth/login', { method: 'POST', session: '', parsed: true, data: { username: 'admin', password: env.MVP_REVIEW_PASSWORD } });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.username, 'admin');
  assert.match(login.headers['set-cookie'], /HttpOnly; SameSite=Strict; Path=\//);
  assert.match(login.headers['set-cookie'], /Secure/);
  assert.ok(!JSON.stringify(login.body).includes(env.MVP_REVIEW_PASSWORD));
  assert.equal((await request('/api/auth/session')).body.user.username, 'admin');
  const logout = await request('/api/auth/logout', { method: 'POST' });
  assert.match(logout.headers['set-cookie'], /Max-Age=0/);
});

test('tampered and expired cookies fail, including different session secrets', () => {
  const signed = createSession('admin', env, 0);
  assert.equal(readSession({ headers: { cookie: `feedback_review_session=${signed}` } }, env), null);
  assert.equal(readSession({ headers: { cookie: cookie() + 'x' } }, env), null);
  assert.equal(readSession({ headers: { cookie: cookie() } }, { ...env, MVP_SESSION_SECRET: 'a different secret' }), null);
});

test('two browsers read the same persisted feedback; a stale write cannot overwrite it', async () => {
  const initialA = await request('/api/store/operations');
  const initialB = await request('/api/store/operations', { session: cookie('coordinator') });
  assert.equal(initialA.body.version, initialB.body.version);
  const first = operation('Phản hồi từ máy A');
  const saved = await put('operations', first, initialA.body.version);
  assert.equal(saved.status, 200);
  const fromB = await request('/api/store/operations', { session: cookie('coordinator') });
  assert.equal(fromB.body.data.feedbacks[0].id, first.feedbacks[0].id);
  const conflict = await put('operations', operation('Phản hồi từ máy B'), initialB.body.version, cookie('coordinator'));
  assert.equal(conflict.status, 409);
  assert.deepEqual((await repository.read('operations')).data, saved.body.data);
});

test('PostgreSQL compare-and-swap permits only one simultaneous write', async () => {
  const results = await Promise.all([put('operations', operation('A'), 0), put('operations', operation('B'), 0, cookie('staff'))]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  assert.equal((await repository.read('operations')).version, 1);
  assert.equal((await repository.read('operations')).data.feedbacks.length, 1);
});

test('server validates workflow, source immutability and actor-owned acceptance', async () => {
  const original = operation();
  const first = await put('operations', original, 0);
  const id = first.body.data.feedbacks[0].id;
  const next = structuredClone(first.body.data);
  next.cases[id] = { category: 'Dịch vụ / thái độ', priority: 'Cao', stage: 'Đã khép lại', checked: false };
  assert.equal((await put('operations', next, 1)).status, 400);
  next.cases[id] = { category: 'Dịch vụ / thái độ', priority: 'Cao', stage: 'Chờ kiểm tra', checked: false, updatedBy: 'spoof', history: [{ by: 'spoof' }] };
  const saved = await put('operations', next, 1);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.cases[id].updatedBy, 'Quản trị hệ thống');
  assert.equal(saved.body.data.cases[id].history.length, 1);
  assert.equal(saved.body.data.cases[id].history[0].by, 'Quản trị hệ thống');
  const accepted = structuredClone(saved.body.data);
  Object.assign(accepted.cases[id], { checked: true, summary: 'Đã kiểm tra', stage: 'Đang xử lý', owner: 'Chuyên viên xử lý', due: '2026-12-12', accepted: true });
  assert.equal((await put('operations', accepted, 2)).status, 400);
  assert.equal((await put('operations', accepted, 2, cookie('staff'))).status, 200);
  const changedSource = structuredClone((await repository.read('operations')).data);
  changedSource.feedbacks[0].message = 'đã sửa bản gốc';
  assert.equal((await put('operations', changedSource, 3)).status, 400);
  assert.equal((await put('operations', { feedbacks: [], cases: {} }, 3)).status, 400);
});

test('training labels are shared, preserve provenance and require privacy approval', async () => {
  const review = normalizeReview({ source: 'google_maps', brand: 'QA', review_id: 'review-1', review_text: 'Chờ lâu' });
  const data = { imported: [review], annotations: { [review.id]: { text: 'Chờ lâu', approved: false } } };
  const draft = await put('training', data, 0);
  assert.equal(draft.status, 200);
  const another = await request('/api/store/training', { session: cookie('reviewer') });
  assert.equal(another.body.data.imported[0].review_id, 'review-1');
  const next = structuredClone(another.body.data);
  Object.assign(next.annotations[review.id], { approved: true, category: 'Thời gian xử lý', sentiment: 'Tiêu cực', priority: 'Thông thường', privacyReviewed: false, annotator: 'spoof' });
  assert.equal((await put('training', next, 1, cookie('reviewer'))).status, 400);
  next.annotations[review.id].privacyReviewed = true;
  const approved = await put('training', next, 1, cookie('reviewer'));
  assert.equal(approved.status, 200);
  assert.equal(approved.body.data.annotations[review.id].annotator, 'Người duyệt dữ liệu');
  assert.deepEqual((await repository.read('operations')).data, { feedbacks: [], cases: {} });
});

test('hosted API rejects cross-origin writes, oversized bodies and unsafe resource names', async () => {
  assert.equal((await request('/api/store/operations', { method: 'PUT', origin: 'https://other.example', data: {} })).status, 403);
  assert.equal((await request('/api/store/operations', { method: 'PUT', length: String(4 * 1024 * 1024), data: {} })).status, 413);
  assert.equal((await request('/api/store/__proto__')).status, 404);
  assert.equal((await request('/api/store/operations', { method: 'DELETE' })).status, 405);
  assert.equal((await put('operations', operation(), '0')).status, 400);
  assert.match((await request('/api/store/operations')).headers['cache-control'], /no-store/);
});

test('rate limits live in PostgreSQL and work across independent function instances', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await request('/api/auth/login', { method: 'POST', session: '', data: { username: 'admin', password: 'wrong' } })).status, 401);
  assert.equal((await request('/api/auth/login', { method: 'POST', session: '', data: { username: 'admin', password: env.MVP_REVIEW_PASSWORD } })).status, 429);
  const a = createRepository(async (sql, params) => (await pg.query(sql, params)).rows);
  const b = createRepository(async (sql, params) => (await pg.query(sql, params)).rows);
  assert.equal(await a.limit('shared', 1, 60, new Date('2026-11-09T00:00:00Z')), true);
  assert.equal(await b.limit('shared', 1, 60, new Date('2026-11-09T00:00:01Z')), false);
  assert.equal(await b.limit('shared', 1, 60, new Date('2026-11-09T00:01:00Z')), true);
});

test('missing production configuration fails closed without disclosing credentials', async () => {
  const broken = createAppHandler({ env: () => ({}) });
  const incoming = Readable.from([]); incoming.url = '/api/auth/session'; incoming.method = 'GET'; incoming.headers = { host: 'review.vercel.app' };
  const response = { setHeader() {}, end(text) { this.body = JSON.parse(text); } };
  await broken(incoming, response);
  assert.equal(response.statusCode, 503);
  assert.ok(!JSON.stringify(response.body).includes(env.MVP_SESSION_SECRET));
});

test('training source requires a signed session and returns the original dataset only after authentication', async () => {
  assert.equal((await request('/api/training/source', { session: '' })).status, 401);
  const source = await request('/api/training/source', { session: cookie('reviewer') });
  assert.equal(source.status, 200);
  assert.equal(source.body.length, 5843);
  assert.match(source.headers['cache-control'], /no-store/);
});

test('deployment smoke script passes over real HTTP using the authenticated API and PostgreSQL', async () => {
  const server = createServer((incoming, response) => handler(incoming, response));
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  try {
    const { stdout } = await promisify(execFile)(process.execPath, ['scripts/smoke-deploy.mjs', `http://127.0.0.1:${server.address().port}`], { env: { ...process.env, MVP_REVIEW_PASSWORD: env.MVP_REVIEW_PASSWORD }, timeout: 30000 });
    assert.match(stdout, /Smoke checks passed/);
    assert.deepEqual((await repository.read('operations')).data, { feedbacks: [], cases: {} });
  } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});
