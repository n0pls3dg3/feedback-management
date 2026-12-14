import { parseCsvRows } from './csv.js';
function hash(text) { let value = 2166136261; for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619); return (value >>> 0).toString(36); }
export function normalizeReview(row) {
  const get = (key) => String(row[key] ?? '').trim();
  if (!get('source') || !get('brand')) throw new Error('Mỗi dòng cần có source và brand.');
  const rating = get('stars');
  if (rating && (!Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5)) throw new Error('Điểm stars phải từ 1 đến 5 hoặc để trống.');
  const fields = ['source', 'channel', 'channel_detail', 'brand', 'city', 'branch_code', 'branch_name', 'review_id', 'review_date', 'date_precision', 'review_time_raw', 'review_text', 'owner_response', 'scraped_date', 'domain'];
  const result = Object.fromEntries(fields.map((key) => [key, get(key)]));
  const identity = result.review_id || hash(JSON.stringify([result.review_date, result.review_text, rating]));
  return { ...result, stars: rating ? Number(rating) : null, in_window: get('in_window') === '1', id: JSON.stringify([result.source, result.brand, result.branch_code, identity]), branchKey: JSON.stringify([result.city, result.brand, result.branch_code || result.branch_name || 'unmapped']), isApp: result.channel === 'ung_dung' || result.source === 'google_play' };
}
export function parseReviewCsv(input) {
  const rows = parseCsvRows(input);
  const header = rows.shift()?.map((value) => value.trim());
  if (!header || !['source', 'brand', 'review_text', 'stars'].every((name) => header.includes(name))) throw new Error('CSV cần các cột source, brand, review_text, stars.');
  if (new Set(header).size !== header.length) throw new Error('CSV có tên cột trùng lặp.');
  return rows.map((cells, index) => { if (cells.length !== header.length) throw new Error(`Dòng dữ liệu ${index + 1} không đủ hoặc thừa cột.`); return normalizeReview(Object.fromEntries(header.map((key, i) => [key, cells[i]]))); });
}
export function mergeReviews(existing, incoming) { const seen = new Set(existing.map((r) => r.id)); const added = []; for (const review of incoming) if (!seen.has(review.id)) { added.push(review); seen.add(review.id); } return { added, duplicates: incoming.length - added.length }; }
