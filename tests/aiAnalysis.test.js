import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { analysisSchema, categoryForDepartment, verifyAnalysis } from '../src/utils/aiAnalysis.js';
import { analyzeFeedback, GROQ_URL } from '../server/groqAnalysis.mjs';
import { createAiMiddleware } from '../server/aiMiddleware.mjs';

const TEXT = 'Cà phê ngon nhưng chờ 30 phút, toilet bẩn.';
const output = () => ({ predicted_stars: 3, needs_review: false, issues: [{ quote: 'chờ 30 phút', department: 'Vận hành', action: 'Kiểm tra thời gian ra món.' }, { quote: 'toilet bẩn', department: 'Cơ sở vật chất', action: 'Kiểm tra vệ sinh toilet.' }] });
const completion = (result, finish_reason = 'stop') => ({ ok: true, json: async () => ({ choices: [{ finish_reason, message: { content: JSON.stringify(result) } }] }) });

test('mixed review keeps both complaints and exact quotes despite positive opening', () => {
  const result = verifyAnalysis(output(), TEXT);
  assert.equal(result.issues.length, 2);
  for (const issue of result.issues) assert.ok(TEXT.includes(issue.quote));
  assert.deepEqual(result.issues.map((issue) => issue.department), ['Vận hành', 'Cơ sở vật chất']);
});

test('positive-only feedback retains both verified compliments and their categories without inventing complaints', async () => {
  const text = 'Đồ uống ngon, nhân viên thân thiện';
  const result = await analyzeFeedback({ text }, { apiKey: 'test-key', fetchImpl: async (_url, options) => {
    const payload = JSON.parse(options.body);
    assert.ok(payload.messages[0].content.includes('Không bỏ trống compliments'));
    assert.ok(payload.response_format.json_schema.schema.required.includes('compliments'));
    return completion({ predicted_stars: 5, needs_review: false, issues: [], compliments: [
      { quote: 'Đồ uống ngon', department: 'Chất lượng sản phẩm', action: 'Duy trì chất lượng đồ uống.' },
      { quote: 'nhân viên thân thiện', department: 'Chăm sóc khách hàng', action: 'Ghi nhận thái độ thân thiện của nhân viên.' },
    ] });
  } });
  assert.deepEqual(result.issues, []);
  assert.equal(result.compliments.length, 2);
  assert.deepEqual(result.compliments.map(item => categoryForDepartment(item.department)), ['Sản phẩm / chất lượng', 'Dịch vụ / thái độ']);
  for (const item of result.compliments) assert.ok(text.includes(item.quote));
  assert.equal(result.needs_review, false);
});

test('mixed praise and complaints stay separate, fabricated praise is discarded, and older results remain compatible', () => {
  const good = { quote: 'Cà phê ngon', department: 'Chất lượng sản phẩm', action: 'Duy trì chất lượng cà phê.' };
  const result = verifyAnalysis({ ...output(), compliments: [good, good, { ...good, quote: 'nhân viên thân thiện' }] }, TEXT);
  assert.equal(result.issues.length, 2);
  assert.deepEqual(result.compliments, [good]);
  assert.equal(result.discarded_issues, 1);
  assert.equal(result.needs_review, true);
  assert.deepEqual(verifyAnalysis(output(), TEXT).compliments, []);
  assert.throws(() => verifyAnalysis({ ...output(), compliments: {} }, TEXT), /cấu trúc/);
});
test('quote validation preserves source spelling, case and whitespace and escapes regex characters', () => {
  const text = 'Chờ  30 PHÚT rồi; app (v2) bị lỗi.';
  const result = verifyAnalysis({ predicted_stars: 2, needs_review: false, issues: [{ quote: 'chờ 30 phút', department: 'Vận hành', action: 'Kiểm tra.' }, { quote: 'app (v2) bị lỗi', department: 'Kỹ thuật', action: 'Kiểm tra lỗi.' }] }, text);
  assert.equal(result.issues[0].quote, 'Chờ  30 PHÚT');
  assert.equal(result.issues[1].quote, 'app (v2) bị lỗi');
});
test('fabricated quotes or unsupported departments are discarded and force manual review', () => {
  const result = verifyAnalysis({ ...output(), issues: [...output().issues, { quote: 'Máy pha bị hỏng', department: 'Pha chế', action: 'Thay máy.' }, { quote: 'toilet bẩn', department: 'Hacker', action: 'Thử.' }] }, TEXT);
  assert.equal(result.issues.length, 2);
  assert.equal(result.discarded_issues, 2);
  assert.equal(result.needs_review, true);
  assert.throws(() => verifyAnalysis({ ...output(), predicted_stars: '3' }, TEXT), /cấu trúc/);
  assert.deepEqual(analysisSchema().properties.issues.items.properties.department.enum.includes('Cơ sở vật chất'), true);
});
test('empty review returns unknown stars without contacting provider or requiring key', async () => {
  let called = false;
  const result = await analyzeFeedback({ text: '   ' }, { fetchImpl: async () => { called = true; } });
  assert.equal(called, false);
  assert.equal(result.predicted_stars, null);
  assert.equal(result.needs_review, true);
  assert.deepEqual(result.issues, []);
});
test('Groq request uses the single-store prompt, user-only text, strict schema, safe endpoint and server-side credential', async () => {
  const secret = 'test-server-credential';
  const result = await analyzeFeedback({ text: TEXT, stars: 5 }, { apiKey: secret, fetchImpl: async (url, options) => {
    assert.equal(url, GROQ_URL);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, `Bearer ${secret}`);
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'openai/gpt-oss-20b');
    assert.equal(payload.reasoning_effort, 'low');
    assert.ok(payload.messages[0].content.includes('một cửa hàng duy nhất.'));
    assert.equal(payload.messages[1].content, TEXT);
    assert.equal(payload.response_format.json_schema.strict, true);
    assert.ok(!JSON.stringify(payload).includes(secret));
    assert.ok(!Object.hasOwn(payload, 'stars'));
    return completion(output());
  } });
  assert.equal(result.metadata.provider, 'Groq');
  assert.equal(result.metadata.prompt_hash.length, 64);
  assert.ok(!JSON.stringify(result).includes(secret));
});
test('provider error bodies never leak secrets and incomplete JSON never becomes a valid result', async () => {
  await assert.rejects(analyzeFeedback({ text: TEXT }, { apiKey: 'secret', fetchImpl: async () => ({ ok: false, status: 401, body: { cancel: async () => {} }, json: async () => { throw Error('must not read raw provider error'); } }) }), (error) => error.status === 502 && !error.message.includes('secret'));
  await assert.rejects(analyzeFeedback({ text: TEXT }, { apiKey: 'secret', fetchImpl: async () => completion(output(), 'length') }), /chưa trả JSON đầy đủ/);
  await assert.rejects(analyzeFeedback({ text: TEXT }, { apiKey: 'secret', fetchImpl: async () => { throw Error('secret private response'); } }), (error) => error.code === 'network_error' && !error.message.includes('secret'));
  await assert.rejects(analyzeFeedback({ text: TEXT }), (error) => error.code === 'missing_api_key');
});
function mockRequest({ method = 'POST', url = '/api/ai/analyze', remoteAddress = '127.0.0.1', origin = 'http://localhost:5173', chunks = [Buffer.from(JSON.stringify({ text: TEXT }))] } = {}) {
  const request = Readable.from(chunks); request.method = method; request.url = url; request.socket = { remoteAddress }; request.headers = { host: 'localhost:5173', origin, 'content-type': 'application/json' }; return request;
}
async function invoke(handler, request = mockRequest()) {
  let status; let body;
  const response = { writeHead: (value) => { status = value; }, end: (value) => { body = JSON.parse(value); } };
  await handler(request, response, () => { status = 999; });
  return { status, body };
}
test('API status exposes configuration state but never the credential', async () => {
  const handler = createAiMiddleware(() => ({ GROQ_API_KEY: 'private-value' }));
  const { status, body } = await invoke(handler, mockRequest({ method: 'GET', url: '/api/ai/status' }));
  assert.equal(status, 200); assert.equal(body.configured, true); assert.equal(body.trained_on_uploaded_csv, false);
  assert.ok(!JSON.stringify(body).includes('private-value'));
  assert.ok(!Object.hasOwn(body, 'profiles'));
});
test('middleware blocks remote and cross-origin access and rejects invalid input', async () => {
  const handler = createAiMiddleware(() => ({}));
  assert.equal((await invoke(handler, mockRequest({ remoteAddress: '192.168.0.9' }))).status, 403);
  assert.equal((await invoke(handler, mockRequest({ origin: 'https://outside.example' }))).status, 403);
  assert.equal((await invoke(handler, mockRequest({ chunks: [Buffer.from('{broken')] }))).status, 400);
  assert.equal((await invoke(handler, mockRequest({ method: 'GET' }))).status, 405);
  assert.equal((await invoke(handler, mockRequest({ chunks: [Buffer.alloc(50001)] }))).status, 413);
});
test('UTF-8 split across network chunks remains intact and only ten requests per minute are allowed', async () => {
  const bytes = Buffer.from(JSON.stringify({ text: TEXT }));
  const splitIndex = bytes.indexOf(Buffer.from('à')) + 1;
  const handler = createAiMiddleware(() => ({}), async (input) => { assert.equal(input.text, TEXT); return { ok: true }; });
  assert.equal((await invoke(handler, mockRequest({ chunks: [bytes.subarray(0, splitIndex), bytes.subarray(splitIndex)] }))).status, 200);
  for (let i = 0; i < 9; i++) assert.equal((await invoke(handler, mockRequest())).status, 200);
  assert.equal((await invoke(handler, mockRequest())).status, 429);
});

test('legacy industry selections cannot change the single-store AI prompt or schema', async () => {
  const captured = [];
  for (const profile of ['business', 'cafe', '__proto__']) {
    const result = await analyzeFeedback({ text: TEXT, profile }, { apiKey: 'test-only', fetchImpl: async (_url, options) => { captured.push(JSON.parse(options.body)); return completion(output()); } });
    assert.equal(result.issues.length, 2);
    assert.ok(!Object.hasOwn(result.metadata, 'profile'));
  }
  assert.deepEqual(captured[0], captured[1]);
  assert.deepEqual(captured[0], captured[2]);
});
