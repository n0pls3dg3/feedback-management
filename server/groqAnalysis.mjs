import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analysisSchema, verifyAnalysis } from '../src/utils/aiAnalysis.js';

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const DEFAULT_MODEL = 'openai/gpt-oss-20b';
export const PROJECT_ROOT = fileURLToPath(new URL('../', import.meta.url));
const PROMPT_FILE = 'system-prompt-store.txt';
export class AnalysisError extends Error { constructor(code, message, status = 500) { super(message); this.code = code; this.status = status; } }
async function loadPrompt(root) {
  try { const prompt = (await readFile(resolve(root, 'config/ai', PROMPT_FILE), 'utf8')).replace(/^\uFEFF/, '').trim(); if (!prompt || prompt.length > 20000) throw Error('invalid'); return prompt; }
  catch { throw new AnalysisError('prompt_unavailable', 'Không đọc được system prompt phía server.', 503); }
}
export function safeProviderError(status) {
  const messages = { 401: 'Khóa Groq không hợp lệ. Kiểm tra GROQ_API_KEY phía server.', 402: 'Tài khoản Groq không đủ số dư.', 403: 'Tài khoản Groq không được phép dùng model này.', 413: 'Nội dung vượt hạn mức Groq.', 429: 'Groq đang giới hạn yêu cầu. Hãy thử lại sau.' };
  return new AnalysisError('provider_error', messages[status] || 'Groq không xử lý được yêu cầu. Hãy thử lại sau.', status === 429 ? 429 : 502);
}
export async function analyzeFeedback(input, { apiKey, model = DEFAULT_MODEL, fetchImpl = fetch, root = PROJECT_ROOT } = {}) {
  if (typeof input?.text !== 'string' || input.text.length > 8000) throw new AnalysisError('invalid_text', 'Nội dung phải là văn bản, tối đa 8.000 ký tự.', 400);
  const prompt = await loadPrompt(root);
  if (!input.text.trim()) return { predicted_stars: null, needs_review: true, issues: [], compliments: [], discarded_issues: 0, metadata: { provider: 'none', model: null, analyzed_at: new Date().toISOString(), prompt_hash: null } };
  if (!apiKey?.trim()) throw new AnalysisError('missing_api_key', 'Chưa cấu hình GROQ_API_KEY phía server.', 503);
  let response;
  try {
    response = await fetchImpl(GROQ_URL, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(50000), headers: { Authorization: `Bearer ${apiKey.trim()}`, 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({
      model, messages: [{ role: 'system', content: prompt }, { role: 'user', content: input.text }],
      response_format: { type: 'json_schema', json_schema: { name: 'review_analysis', strict: true, schema: analysisSchema() } }, reasoning_effort: 'low', max_completion_tokens: 1800,
    }) });
  } catch (cause) { throw new AnalysisError(cause.name === 'TimeoutError' || cause.name === 'AbortError' ? 'timeout' : 'network_error', cause.name === 'TimeoutError' || cause.name === 'AbortError' ? 'Groq chưa phản hồi trong 50 giây.' : 'Không kết nối được Groq. Kiểm tra mạng phía server.', 502); }
  if (!response.ok) { await response.body?.cancel?.(); throw safeProviderError(response.status); }
  try {
    const completion = await response.json();
    const choice = completion.choices?.[0];
    if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string' || !choice.message.content.trim()) throw Error('incomplete');
    const result = verifyAnalysis(JSON.parse(choice.message.content), input.text);
    return { ...result, metadata: { provider: 'Groq', model, analyzed_at: new Date().toISOString(), prompt_hash: createHash('sha256').update(prompt).digest('hex') } };
  } catch { throw new AnalysisError('invalid_response', 'Groq chưa trả JSON đầy đủ hoặc dữ liệu không hợp lệ. Hãy thử lại.', 502); }
}
