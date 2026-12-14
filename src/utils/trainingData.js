import { CATEGORIES, PRIORITIES, SENTIMENTS } from './feedbackSystem.js';
export function normalizedText(text) { return String(text || '').normalize('NFKC').toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
export function splitForText(text) {
  let hash = 2166136261;
  for (const char of normalizedText(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const bucket = (hash >>> 0) % 100;
  return bucket < 80 ? 'train' : bucket < 90 ? 'validation' : 'test';
}
export function validateAnnotation(value, approve = true) {
  if (!value.text?.trim()) throw new Error('Mẫu cần nội dung để huấn luyện; không dùng review chỉ có điểm.');
  if (approve && (!CATEGORIES.includes(value.category) || value.category === 'Chưa xác định' || !PRIORITIES.includes(value.priority) || !SENTIMENTS.includes(value.sentiment))) throw new Error('Cần gán đầy đủ nhãn chủ đề, sắc thái và ưu tiên.');
  if (approve && (!value.privacyReviewed || !value.annotator?.trim())) throw new Error('Cần người duyệt và xác nhận đã rà soát thông tin cá nhân.');
  return value;
}
export function prepareTrainingExamples(reviews, annotations) {
  const groups = new Map(); let invalid = 0;
  for (const review of reviews) {
    const annotation = annotations[review.id];
    if (!annotation?.approved) continue;
    if (!review.review_text?.trim()) { invalid++; continue; }
    try { validateAnnotation(annotation); } catch { invalid++; continue; }
    const textKey = normalizedText(annotation.text);
    if (!textKey) { invalid++; continue; }
    const labels = { category: annotation.category, sentiment: annotation.sentiment, priority: annotation.priority };
    const signature = JSON.stringify(labels), previous = groups.get(textKey);
    if (previous) { previous.count++; if (previous.signature !== signature) previous.conflict = true; continue; }
    groups.set(textKey, { signature, count: 1, conflict: false, example: { id: review.id, text: annotation.text.trim(), labels, split: splitForText(annotation.text), provenance: { source: review.source, source_review_id: review.review_id, domain: review.domain || 'unspecified', annotated_by: annotation.annotator, annotated_at: annotation.updatedAt } } });
  }
  const values = [...groups.values()];
  return { examples: values.filter((item) => !item.conflict).map((item) => item.example), conflicts: values.filter((item) => item.conflict).length, duplicates: values.reduce((sum, item) => sum + item.count - 1, 0), invalid };
}
export function trainingJsonl(examples, split) {
  if (!['train', 'validation', 'test'].includes(split)) throw new Error('Tập dữ liệu không hợp lệ.');
  return examples.filter((item) => item.split === split).map((item) => JSON.stringify(item)).join('\n');
}
