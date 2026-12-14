import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { analyzeFeedback, AnalysisError, DEFAULT_MODEL } from './groqAnalysis.mjs';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
export function localRequest(request) {
  if (!LOOPBACK.has(request.socket.remoteAddress)) return false;
  try {
    const host = new URL(`http://${request.headers.host}`).hostname;
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) return false;
    if (request.headers.origin && new URL(request.headers.origin).host !== request.headers.host) return false;
    return true;
  } catch { return false; }
}
function send(response, status, body) { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); response.end(JSON.stringify(body)); }
async function readBody(request) {
  const chunks = []; let bytes = 0;
  for await (const chunk of request) { bytes += chunk.length; if (bytes > 50000) throw new AnalysisError('body_too_large', 'Nội dung gửi lên quá dài.', 413); chunks.push(Buffer.from(chunk)); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new AnalysisError('invalid_json', 'JSON đầu vào không hợp lệ.', 400); }
}
async function saveLocalKey(key) {
  const path = '.env.local';
  const previous = await readFile(path, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const lines = previous.split(/\r?\n/).filter((line) => !/^\s*(?:export\s+)?GROQ_API_KEY\s*=/.test(line));
  const temporary = `.env.groq-${randomUUID()}.local`;
  try {
    const content = lines.join('\n').trimEnd();
    await writeFile(temporary, `${content ? content + '\n' : ''}GROQ_API_KEY=${key}\n`, { mode: 0o600, flag: 'wx' });
    await rename(temporary, path);
    process.env.GROQ_API_KEY = key;
  } finally {
    await rm(temporary, { force: true });
  }
}

export function createAiMiddleware(getConfig = () => process.env, analyze = analyzeFeedback, saveKey) {
  let windowAt = 0, requests = 0, running = false;
  let saving = false;
  return async (request, response, next) => {
    const pathname = request.url?.split('?')[0];
    if (!pathname?.startsWith('/api/ai/')) return next();
    if (!localRequest(request)) return send(response, 403, { error: 'local_only', message: 'API AI bản mẫu chỉ nhận yêu cầu cùng nguồn từ máy cục bộ.' });
    const config = getConfig();
    if (pathname === '/api/ai/status' && request.method === 'GET') return send(response, 200, { configured: Boolean(config.GROQ_API_KEY?.trim()), provider: 'Groq', model: config.GROQ_MODEL || DEFAULT_MODEL, trained_on_uploaded_csv: false });
    if (pathname === '/api/ai/key' && saveKey) {
      if (request.method !== 'POST') return send(response, 405, { message: 'Chỉ hỗ trợ POST.' });
      if (!request.headers.origin) return send(response, 403, { message: 'Hãy lưu khóa từ trang web cục bộ.' });
      if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return send(response, 415, { message: 'Cần gửi application/json.' });
      if (saving) return send(response, 409, { message: 'Đang lưu khóa. Vui lòng thử lại.' });
      saving = true;
      try {
        const input = await readBody(request);
        const key = typeof input?.key === 'string' ? input.key.trim() : '';
        if (!/^gsk_[A-Za-z0-9]{20,160}$/.test(key)) return send(response, 400, { message: 'Nhập khóa Groq bắt đầu bằng gsk_.' });
        await saveKey(key);
        return send(response, 200, { configured: true });
      } catch (error) {
        if (error instanceof AnalysisError) return send(response, error.status, { message: error.message });
        return send(response, 500, { message: 'Không lưu được khóa Groq trên máy này.' });
      } finally {
        saving = false;
      }
    }
    if (pathname !== '/api/ai/analyze') return send(response, 404, { error: 'not_found', message: 'Không tìm thấy API.' });
    if (request.method !== 'POST') return send(response, 405, { error: 'method_not_allowed', message: 'Chỉ hỗ trợ POST.' });
    if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) return send(response, 415, { error: 'unsupported_media_type', message: 'Cần gửi application/json.' });
    if (running) return send(response, 429, { error: 'busy', message: 'Đang có yêu cầu AI. Hãy đợi kết quả trước.' });
    if (Date.now() - windowAt >= 60000) { windowAt = Date.now(); requests = 0; }
    if (++requests > 10) return send(response, 429, { error: 'rate_limited', message: 'Tối đa 10 yêu cầu mỗi phút trong bản mẫu.' });
    running = true;
    try { const input = await readBody(request); const result = await analyze(input, { apiKey: config.GROQ_API_KEY, model: config.GROQ_MODEL || DEFAULT_MODEL }); send(response, 200, result); }
    catch (cause) { const error = cause instanceof AnalysisError ? cause : new AnalysisError('internal_error', 'Không xử lý được yêu cầu AI.'); send(response, error.status, { error: error.code, message: error.message }); }
    finally { running = false; }
  };
}
export function aiApiPlugin(env) {
  const getConfig = () => ({ ...env, ...process.env });
  return {
    name: 'store-feedback-ai',
    configureServer(server) {
      const saveKey = getConfig().VITE_DATA_MODE === 'shared' ? undefined : saveLocalKey;
      server.middlewares.use(createAiMiddleware(getConfig, analyzeFeedback, saveKey));
    },
    configurePreviewServer(server) { server.middlewares.use(createAiMiddleware(getConfig)); },
  };
}
