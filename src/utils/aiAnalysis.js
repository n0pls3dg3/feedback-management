export const AI_DEPARTMENTS = ['Chất lượng sản phẩm', 'Chăm sóc khách hàng', 'Vận hành', 'Giao nhận', 'Kỹ thuật', 'Tài chính', 'Cơ sở vật chất', 'An toàn / bảo mật', 'Quản lý'];
export function analysisSchema() {
  const finding = { type: 'object', additionalProperties: false, required: ['quote', 'department', 'action'], properties: { quote: { type: 'string' }, department: { type: 'string', enum: AI_DEPARTMENTS }, action: { type: 'string' } } };
  return { type: 'object', additionalProperties: false, required: ['predicted_stars', 'needs_review', 'issues', 'compliments'], properties: {
    predicted_stars: { type: 'integer', enum: [1, 2, 3, 4, 5] }, needs_review: { type: 'boolean' },
    issues: { type: 'array', items: finding },
    compliments: { type: 'array', items: finding },
  } };
}
function exactQuote(text, proposed) {
  const quote = proposed.trim();
  if (!quote) return null;
  if (text.includes(quote)) return quote;
  const escaped = quote.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  return new RegExp(escaped, 'iu').exec(text)?.[0] || null;
}
export function verifyAnalysis(result, text) {
  const departments = AI_DEPARTMENTS;
  if (!departments || !result || !Number.isInteger(result.predicted_stars) || result.predicted_stars < 1 || result.predicted_stars > 5 || typeof result.needs_review !== 'boolean' || !Array.isArray(result.issues) || result.issues.length > 50) throw new Error('AI trả dữ liệu sai cấu trúc.');
  let discarded = 0;
  if (result.compliments !== undefined && (!Array.isArray(result.compliments) || result.compliments.length > 50)) throw new Error('AI trả dữ liệu sai cấu trúc.');
  function findings(items) {
    const verified = [], seen = new Set();
    for (const issue of items) {
      if (!issue || typeof issue.quote !== 'string' || !departments.includes(issue.department) || typeof issue.action !== 'string' || !issue.action.trim() || issue.action.length > 1500) { discarded++; continue; }
      const quote = exactQuote(text, issue.quote);
      if (!quote) { discarded++; continue; }
      const key = JSON.stringify([quote, issue.department]);
      if (!seen.has(key)) { verified.push({ quote, department: issue.department, action: issue.action.trim() }); seen.add(key); }
    }
    return verified;
  }
  const issues = findings(result.issues), compliments = findings(result.compliments || []);
  return { predicted_stars: result.predicted_stars, needs_review: result.needs_review || discarded > 0 || issues.some((issue) => issue.department === 'An toàn / bảo mật'), issues, compliments, discarded_issues: discarded };
}
export function categoryForDepartment(department) {
  return ({ 'Pha chế': 'Sản phẩm / chất lượng', 'Chất lượng sản phẩm': 'Sản phẩm / chất lượng', 'Phục vụ': 'Dịch vụ / thái độ', 'Chăm sóc khách hàng': 'Dịch vụ / thái độ', 'Vận hành': 'Thời gian xử lý', 'Vệ sinh': 'Không gian / cơ sở vật chất', 'Cơ sở vật chất': 'Không gian / cơ sở vật chất', 'Giao nhận': 'Giao nhận', 'Kỹ thuật': 'Hệ thống / ứng dụng', 'Tài chính': 'Giá / thanh toán', 'An toàn / bảo mật': 'An toàn / bảo mật' })[department] || 'Chưa xác định';
}
