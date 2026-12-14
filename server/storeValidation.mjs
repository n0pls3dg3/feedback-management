import { caseStage, normalizeCustomerPhone, validateCase } from '../src/utils/feedbackSystem.js';
import { validateAnnotation } from '../src/utils/trainingData.js';

const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const safeKey = (key) => typeof key === 'string' && key.length < 300 && !['__proto__', 'prototype', 'constructor'].includes(key);
const channels = ['Trực tiếp', 'Email', 'Hotline', 'Website / QR', 'Mạng xã hội', 'Nền tảng đánh giá'];
function assert(condition, message) { if (!condition) throw Error(message); }
export function validateStore(resource, next, previous, user, now = new Date().toISOString(), { positiveClosureId } = {}) {
  assert(object(next), 'Dữ liệu lưu không hợp lệ.');
  const data = structuredClone(next);
  if (resource === 'operations') {
    assert(Array.isArray(data.feedbacks) && object(data.cases), 'Dữ liệu feedback không hợp lệ.');
    assert(data.feedbacks.length <= 5000, 'Bản MVP hỗ trợ tối đa 5.000 feedback.');
    const existing = new Map(previous.feedbacks.map((item) => [item.id, item]));
    const ids = new Set();
    for (const item of data.feedbacks) {
      assert(object(item) && safeKey(item.id) && /^FB-[\w-]+$/.test(item.id) && !ids.has(item.id), 'Mã feedback không hợp lệ hoặc bị trùng.');
      ids.add(item.id);
      if (existing.has(item.id)) assert(same(item, existing.get(item.id)), 'Không được sửa phản hồi gốc đã tiếp nhận.');
      else {
        assert(typeof item.message === 'string' && item.message.trim() && item.message.length <= 16000, 'Feedback cần nội dung, tối đa 16.000 ký tự.');
        assert(channels.includes(item.channel), 'Kênh tiếp nhận không hợp lệ.');
        assert(item.source === undefined || typeof item.source === 'string' && item.source.trim() && item.source.length <= 200, 'Nguồn feedback cần có nội dung, tối đa 200 ký tự.');
        assert(item.rating === null || Number.isInteger(item.rating) && item.rating >= 1 && item.rating <= 5, 'Điểm khách hàng cần từ 1 đến 5 hoặc để trống.');
        assert(typeof item.receivedAt === 'string' && !Number.isNaN(Date.parse(item.receivedAt)), 'Thời điểm tiếp nhận không hợp lệ.');
      }
    }
    for (const id of existing.keys()) assert(ids.has(id), 'Bản MVP không hỗ trợ xóa feedback.');
    for (const id of Object.keys(previous.cases)) assert(Object.hasOwn(data.cases, id), 'Không được xóa hồ sơ đã lưu.');
    for (const [id, item] of Object.entries(data.cases)) {
      assert(safeKey(id) && ids.has(id) && object(item), 'Hồ sơ phải liên kết feedback hợp lệ.');
      const before = previous.cases[id];
      if (same(item, before)) continue;
      if (item.closureReason === 'positive_feedback') {
        assert(id === positiveClosureId || before?.closureReason === 'positive_feedback' && same(item.aiAnalysis, before.aiAnalysis) && item.closedAt === before.closedAt,
          'Cần phân tích AI trên server trước khi tự đóng hồ sơ tích cực.');
        assert(item.aiAnalysis?.source_text === existing.get(id)?.message || item.aiAnalysis?.source_text === data.feedbacks.find(feedback => feedback.id === id)?.message,
          'Kết quả AI phải thuộc đúng phản hồi gốc.');
      }
      validateCase(item);
      if (item.accepted && (!before?.accepted || before.owner !== item.owner)) assert(item.owner === user.full_name, 'Người được giao cần tự xác nhận nhận việc.');
      const stage = caseStage(item);
      data.cases[id] = { ...item, ...(item.customerPhone !== undefined ? { customerPhone: normalizeCustomerPhone(item.customerPhone) } : {}), stage, updatedBy: user.full_name, updatedAt: now, history: [...(before?.history || []), { at: now, by: user.full_name, from: caseStage(before), to: stage }] };
    }
    return { feedbacks: data.feedbacks, cases: data.cases };
  }
  assert(resource === 'training' && Array.isArray(data.imported) && object(data.annotations), 'Dữ liệu huấn luyện không hợp lệ.');
  assert(data.imported.length <= 5000, 'Bản MVP hỗ trợ tối đa 5.000 mẫu nhập thêm.');
  const priorImports = new Map(previous.imported.map((item) => [item.id, item]));
  const seen = new Set();
  for (const item of data.imported) {
    assert(object(item) && safeKey(item.id) && !seen.has(item.id) && typeof item.review_text === 'string', 'Mẫu nguồn không hợp lệ.');
    seen.add(item.id);
    if (priorImports.has(item.id)) assert(same(item, priorImports.get(item.id)), 'Không được sửa mẫu nguồn đã nhập.');
  }
  for (const id of priorImports.keys()) assert(seen.has(id), 'Không được xóa mẫu nguồn đã nhập.');
  for (const id of Object.keys(previous.annotations)) assert(Object.hasOwn(data.annotations, id), 'Không được xóa nhãn đã lưu.');
  for (const [id, item] of Object.entries(data.annotations)) {
    assert(safeKey(id) && object(item), 'Nhãn không hợp lệ.');
    if (same(item, previous.annotations[id])) continue;
    item.annotator = user.full_name; item.updatedAt = now;
    validateAnnotation(item, Boolean(item.approved));
  }
  return { imported: data.imported, annotations: data.annotations };
}
