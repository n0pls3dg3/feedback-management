import { readTrainingSource } from './trainingSource.mjs';
import { createHash } from 'node:crypto';
import { database, EMPTY_STORES } from './database.mjs';
import { configured, createSession, passwordMatches, readSession, sameOrigin, sessionCookie } from './reviewAuth.mjs';
import { validateStore } from './storeValidation.mjs';
import { findDemoAccount } from '../src/data/demoAccounts.js';
import { analyzeFeedback, AnalysisError, DEFAULT_MODEL } from './groqAnalysis.mjs';
import { closePositiveFeedback, isPurePositiveFeedback } from '../src/utils/feedbackSystem.js';

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
function send(response, status, body) {
  response.setHeader('Cache-Control', 'private, no-store'); response.setHeader('Vary', 'Cookie'); response.setHeader('X-Content-Type-Options', 'nosniff');
  response.statusCode = status; response.setHeader('Content-Type', 'application/json; charset=utf-8'); response.end(JSON.stringify(body));
}
async function body(request, limit) {
  if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Cần gửi application/json.');
  if (Number(request.headers['content-length']) > limit) throw new HttpError(413, 'Dữ liệu gửi lên vượt giới hạn MVP.');
  let text;
  if (request.body !== undefined) text = typeof request.body === 'string' ? request.body : Buffer.isBuffer(request.body) ? request.body.toString('utf8') : JSON.stringify(request.body);
  else { const chunks = []; let length = 0; for await (const chunk of request) { length += Buffer.byteLength(chunk); if (length > limit) throw new HttpError(413, 'Dữ liệu gửi lên vượt giới hạn MVP.'); chunks.push(Buffer.from(chunk)); } text = Buffer.concat(chunks).toString('utf8'); }
  if (Buffer.byteLength(text) > limit) throw new HttpError(413, 'Dữ liệu gửi lên vượt giới hạn MVP.');
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'JSON đầu vào không hợp lệ.'); }
}
export function createAppHandler({ env = () => process.env, repository = database, analyze = analyzeFeedback } = {}) {
  return async (request, response) => {
    try {
      const config = env();
      if (!sameOrigin(request)) throw new HttpError(403, 'Chỉ nhận yêu cầu cùng nguồn.');
      const route = new URL(request.url, 'http://internal').pathname.replace(/\/$/, '');
      if (route === '/api/auth/logout') {
        if (request.method !== 'POST') throw new HttpError(405, 'Chỉ hỗ trợ POST.');
        response.setHeader('Set-Cookie', sessionCookie('', Boolean(config.VERCEL || request.socket?.encrypted))); return send(response, 200, { ok: true });
      }
      if (!configured(config)) throw new HttpError(503, 'Chưa cấu hình bản nghiệm thu. Kiểm tra DATABASE_URL, MVP_REVIEW_PASSWORD và MVP_SESSION_SECRET.');
      const db = repository(config);
      if (route === '/api/auth/login') {
        if (request.method !== 'POST') throw new HttpError(405, 'Chỉ hỗ trợ POST.');
        const address = config.VERCEL ? request.headers['x-forwarded-for'] || 'unknown' : request.socket?.remoteAddress || 'local';
        const key = createHash('sha256').update(String(address)).digest('hex');
        if (!await db.limit(`login:${key}`, 10, 600)) throw new HttpError(429, 'Đăng nhập quá nhiều lần. Hãy đợi 10 phút.');
        const input = await body(request, 4096);
        const user = findDemoAccount(typeof input?.username === 'string' ? input.username.trim() : '');
        if (!user || !passwordMatches(input.password, config.MVP_REVIEW_PASSWORD)) throw new HttpError(401, 'Tên đăng nhập hoặc mật khẩu không chính xác.');
        response.setHeader('Set-Cookie', sessionCookie(createSession(user.username, config), Boolean(config.VERCEL || request.socket?.encrypted)));
        return send(response, 200, { user });
      }
      const user = readSession(request, config);
      if (!user) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      if (route === '/api/auth/session' && request.method === 'GET') return send(response, 200, { user });
      if (route === '/api/training/source' && request.method === 'GET') return send(response, 200, await readTrainingSource());
      if (route === '/api/ai/status' && request.method === 'GET') return send(response, 200, { configured: Boolean(config.GROQ_API_KEY?.trim()), provider: 'Groq', model: config.GROQ_MODEL || DEFAULT_MODEL, trained_on_uploaded_csv: false });
      if (route === '/api/ai/analyze') {
        if (request.method !== 'POST') throw new HttpError(405, 'Chỉ hỗ trợ POST.');
        if (!await db.limit(`ai:${user.username}`, 10, 60)) throw new HttpError(429, 'Tối đa 10 yêu cầu AI mỗi phút cho mỗi tài khoản.');
        const input = await body(request, 50000);
        const options = { apiKey: config.GROQ_API_KEY, model: config.GROQ_MODEL || DEFAULT_MODEL };
        if (input?.feedbackId !== undefined) {
          const snapshot = await db.read('operations');
          if (!Number.isSafeInteger(input.version) || input.version !== snapshot.version) throw new HttpError(409, 'Dữ liệu đã thay đổi. Hãy tải lại hồ sơ trước khi phân tích.');
          const feedback = snapshot.data.feedbacks.find(item => item.id === input.feedbackId);
          if (!feedback) throw new HttpError(404, 'Không tìm thấy phản hồi cần phân tích.');
          const analysis = { ...await analyze({ text: feedback.message }, options), source_text: feedback.message };
          if (!isPurePositiveFeedback(analysis)) return send(response, 200, analysis);
          const record = closePositiveFeedback({ ...snapshot.data.cases[feedback.id], ...(input.draft || {}) }, analysis);
          const next = { ...snapshot.data, cases: { ...snapshot.data.cases, [feedback.id]: record } };
          let data;
          try { data = validateStore('operations', next, snapshot.data, user, record.closedAt, { positiveClosureId: feedback.id }); }
          catch (cause) { throw new HttpError(400, cause.message); }
          const saved = await db.write('operations', snapshot.version, data);
          if (!saved) throw new HttpError(409, 'Dữ liệu đã thay đổi. Hãy tải lại hồ sơ trước khi phân tích.');
          return send(response, 200, { ...analysis, auto_closed: true });
        }
        return send(response, 200, await analyze(input, options));
      }
      const resource = route.startsWith('/api/store/') ? route.slice('/api/store/'.length) : '';
      if (!Object.hasOwn(EMPTY_STORES, resource)) throw new HttpError(404, 'Không tìm thấy API.');
      if (request.method === 'GET') return send(response, 200, await db.read(resource));
      if (request.method !== 'PUT') throw new HttpError(405, 'Chỉ hỗ trợ GET hoặc PUT.');
      if (!await db.limit(`write:${user.username}`, 60, 60)) throw new HttpError(429, 'Lưu quá nhanh. Hãy thử lại sau.');
      const input = await body(request, 3 * 1024 * 1024);
      if (!Number.isSafeInteger(input?.version) || input.version < 0) throw new HttpError(400, 'Phiên bản dữ liệu không hợp lệ.');
      const previous = await db.read(resource);
      if (previous.version !== input.version) throw new HttpError(409, 'Dữ liệu đã được người khác cập nhật. Bản nhập của bạn vẫn còn; hãy sao chép nội dung cần giữ, trở lại danh sách và mở lại hồ sơ mới nhất.');
      let data;
      try { data = validateStore(resource, input.data, previous.data, user); } catch (cause) { throw new HttpError(400, cause.message); }
      const result = await db.write(resource, input.version, data);
      if (!result) throw new HttpError(409, 'Có cập nhật đồng thời. Bản nhập vẫn còn; hãy trở lại danh sách và mở lại dữ liệu mới nhất.');
      return send(response, 200, result);
    } catch (error) {
      const known = error instanceof HttpError || error instanceof AnalysisError;
      return send(response, known ? error.status : 503, { message: known ? error.message : 'Dịch vụ lưu trữ chưa sẵn sàng. Kiểm tra kết nối Neon và chạy npm run db:setup.' });
    }
  };
}
export const handleRequest = createAppHandler();
