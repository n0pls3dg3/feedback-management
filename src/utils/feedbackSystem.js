import { categoryForDepartment } from './aiAnalysis.js';

export const CATEGORIES = ['Sản phẩm / chất lượng', 'Dịch vụ / thái độ', 'Thời gian xử lý', 'Giá / thanh toán', 'Giao nhận', 'Hệ thống / ứng dụng', 'Không gian / cơ sở vật chất', 'An toàn / bảo mật', 'Chưa xác định'];
export function caseCategories(record) {
  return record?.categories?.length ? record.categories : [record?.category || 'Chưa xác định'];
}
export const PRIORITIES = ['Khẩn cấp', 'Cao', 'Thông thường'];
export const SENTIMENTS = ['Tích cực', 'Trung lập', 'Tiêu cực', 'Hỗn hợp'];
const REVIEW = 'Chờ kiểm tra';
const ASSIGN = 'Chờ phân công';
const ACCEPT = 'Chờ nhận việc';
const HANDLE = 'Đang xử lý';
const EVALUATE = 'Chờ đánh giá';
const IMPROVE = 'Cải tiến';
const CLOSED = 'Đã khép lại';
export const STAGES = [REVIEW, ASSIGN, ACCEPT, HANDLE, EVALUATE, IMPROVE, CLOSED];
const hasImprovementPlan = (value) => value.improvement?.trim() && value.improvementOwner?.trim() && value.improvementDue && value.criteria?.trim();

export function isPurePositiveFeedback(analysis) {
  return Boolean(analysis && analysis.needs_review === false && analysis.discarded_issues === 0 &&
    Number.isInteger(analysis.predicted_stars) && analysis.predicted_stars >= 4 && analysis.predicted_stars <= 5 &&
    Array.isArray(analysis.issues) && analysis.issues.length === 0 &&
    Array.isArray(analysis.compliments) && analysis.compliments.length > 0 &&
    typeof analysis.source_text === 'string' && analysis.compliments.every(item =>
      item && typeof item.quote === 'string' && item.quote.trim() && analysis.source_text.includes(item.quote)));
}
export function closePositiveFeedback(previous, analysis, now = new Date().toISOString()) {
  if (!isPurePositiveFeedback(analysis)) throw Error('Chỉ tự đóng phản hồi thuần tích cực đã được AI xác minh.');
  const known = [...new Set(analysis.compliments.map(item => categoryForDepartment(item.department)))].filter(name => name !== 'Chưa xác định');
  const categories = known.length ? known : ['Chưa xác định'];
  return { ...previous, category: categories[0], categories, priority: 'Thông thường',
    summary: [...new Set(analysis.compliments.map(item => item.quote))].join('\n'),
    aiAnalysis: analysis, closureReason: 'positive_feedback', closedAt: now,
    stage: CLOSED, improvementNeeded: false, verified: false };
}

function positiveClosure(value) {
  return value?.closureReason === 'positive_feedback' && value.summary?.trim() &&
    typeof value.closedAt === 'string' && !Number.isNaN(Date.parse(value.closedAt)) && isPurePositiveFeedback(value.aiAnalysis);
}

export function caseStage(value) {
  if (positiveClosure(value)) return CLOSED;
  if (!value?.checked || !value.summary?.trim()) return REVIEW;
  if (!value.owner?.trim() || !value.due) return ASSIGN;
  if (!value.accepted) return ACCEPT;
  if (!value.action?.trim() || !value.outcome?.trim()) return HANDLE;
  if (!value.evaluation?.trim() || !value.evaluationSource ||
      (value.evaluationSource === 'customer' && !value.customerEvidence?.trim())) return EVALUATE;
  if (value.improvementNeeded !== false && !(hasImprovementPlan(value) && value.verified && value.evidence?.trim() && value.playbook?.trim())) return IMPROVE;
  return CLOSED;
}
export const WORKFLOW = ['Tiếp nhận feedback', 'Phân tích và hồ sơ nháp', 'Nhân viên kiểm tra', 'Phân công và xác nhận nhận việc', 'Phản hồi và giải quyết', 'Đánh giá kết quả', 'Cải tiến và cập nhật playbook', 'Cá nhân hóa và đo quay lại'];
export function workflowQueues(feedbacks, cases) {
  const queues = WORKFLOW.map(() => []);
  const stepByStage = { [REVIEW]: 2, [ASSIGN]: 3, [ACCEPT]: 3, [HANDLE]: 4, [EVALUATE]: 5, [IMPROVE]: 6 };
  for (const feedback of feedbacks) {
    const record = cases[feedback.id];
    const step = record ? stepByStage[caseStage(record)] : 1;
    if (step !== undefined) queues[step].push(feedback);
  }
  return queues;
}
export function suggestFeedback(message) {
  const text = String(message || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const rules = [['An toàn / bảo mật', /\bdi ung\b|\bngo doc\b|ro ri du lieu|mat an toan|bao mat/], ['Thời gian xử lý', /cho lau|doi lau|tre hen|cham tre|cham chap/], ['Giá / thanh toán', /thanh toan|hoan tien|gia ca|hoa don/], ['Giao nhận', /giao hang|van chuyen|that lac/], ['Hệ thống / ứng dụng', /ung dung|\bapp\b|dang nhap|he thong loi/], ['Dịch vụ / thái độ', /nhan vien|thai do|phuc vu|ho tro/], ['Không gian / cơ sở vật chất', /khong gian|ve sinh|ban ghe|bai xe/], ['Sản phẩm / chất lượng', /san pham|chat luong|hu hong|do uong|bac xiu/]];
  const category = rules.find(([, pattern]) => pattern.test(text))?.[0] || 'Chưa xác định';
  return { category, priority: category === 'An toàn / bảo mật' ? 'Khẩn cấp' : 'Thông thường', summary: String(message || '').trim().slice(0, 240) };
}
export function createFeedback(input, now = new Date()) {
  const message = String(input.message || '').trim();
  if (!message) throw new Error('Cần nội dung phản hồi.');
  const rating = input.rating === '' || input.rating == null ? null : Number(input.rating);
  if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) throw new Error('Điểm trải nghiệm từ 1 đến 5 hoặc để trống.');
  return { id: 'FB-' + crypto.randomUUID(), channel: String(input.channel || 'Trực tiếp'), message, rating, receivedAt: now.toISOString() };
}
export function feedbackCsv(feedbacks, cases) {
  const header = ['id','channel','source','receivedAt','rating','message','stage','category','priority','owner','due','action','outcome','evaluation','improvement','improvementOwner','improvementDue'];
  const cell = (value) => { const text = String(value ?? ''); return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replaceAll('"','""') + '"'; };
  return '\uFEFF' + [header, ...feedbacks.map((item) => { const data = {...item, ...suggestFeedback(item.message), ...cases[item.id], stage: caseStage(cases[item.id])}; data.category = caseCategories(data).join(' | '); return header.map((key) => data[key]); })].map((row) => row.map(cell).join(',')).join('\r\n');
}
export function normalizeCustomerPhone(value) {
  return typeof value === 'string' ? value.trim().replace(/[\s().-]/g, '') : '';
}
export function isValidCustomerPhone(value) {
  return typeof value === 'string' && value.length <= 32 && /^\+?\d{8,15}$/.test(normalizeCustomerPhone(value));
}
export function validateCase(value) {
  if (!STAGES.includes(value.stage)) throw new Error('Trạng thái không hợp lệ.');
  if (!CATEGORIES.includes(value.category)) throw new Error('Nhóm phản hồi không hợp lệ.');
  if (value.categories !== undefined && (
    !Array.isArray(value.categories) || value.categories[0] !== value.category ||
    value.categories.some((category) => !CATEGORIES.includes(category)) ||
    new Set(value.categories).size !== value.categories.length ||
    (value.categories.length > 1 && value.categories.includes('Chưa xác định'))
  )) throw new Error('Danh sách nhóm phản hồi không hợp lệ.');
  if (!['Khẩn cấp', 'Cao', 'Thông thường'].includes(value.priority)) throw new Error('Mức ưu tiên không hợp lệ.');
  if (value.closureReason === 'positive_feedback' && (!positiveClosure(value) || value.stage !== CLOSED)) throw Error('Chỉ tự đóng phản hồi thuần tích cực đã được AI xác minh.');
  const stageIndex = positiveClosure(value) ? -1 : STAGES.indexOf(value.stage);
  if (stageIndex >= STAGES.indexOf(ASSIGN) && (!value.checked || !value.summary?.trim())) throw new Error('Cần nhân viên xác nhận kiểm tra và tóm tắt hồ sơ.');
  if (stageIndex >= STAGES.indexOf(ACCEPT) && (!value.owner?.trim() || !value.due)) throw new Error('Cần người phụ trách và hạn xử lý.');
  if (stageIndex >= STAGES.indexOf(HANDLE) && !value.accepted) throw new Error('Người được phân công cần xác nhận nhận việc.');
  if (stageIndex >= STAGES.indexOf(EVALUATE) && (!value.action?.trim() || !value.outcome?.trim())) throw new Error('Cần ghi hành động và kết quả xử lý.');
  if (stageIndex >= STAGES.indexOf(IMPROVE) && (!value.evaluation?.trim() || !value.evaluationSource)) throw new Error('Cần ghi đánh giá kết quả và nguồn đánh giá.');
  if (value.evaluationSource === 'customer' && !value.customerEvidence?.trim()) throw new Error('Cần bằng chứng khách đã đánh giá sau xử lý. Điểm phản hồi gốc không phải điểm phục hồi.');
  if (value.stage === CLOSED && value.improvementNeeded && !hasImprovementPlan(value)) throw new Error('Cải tiến cần biện pháp, người phụ trách, hạn và tiêu chí kiểm chứng.');
  if (value.stage === 'Đã khép lại' && value.improvementNeeded && (!value.evidence?.trim() || !value.playbook?.trim() || !value.verified)) throw new Error('Cần bằng chứng hiệu quả, xác nhận kiểm chứng và cập nhật playbook trước khi khép lại.');
  if (value.verified && (!value.improvementNeeded || !value.improvement?.trim() || !value.criteria?.trim() || !value.evidence?.trim() || !value.playbook?.trim())) throw new Error('Xác nhận kiểm chứng cần kế hoạch, tiêu chí, bằng chứng và cập nhật playbook.');
  if (value.preference?.trim() && !value.consent) throw new Error('Chỉ lưu sở thích phục vụ khi khách đồng ý.');
  if (value.customerPhone !== undefined && (typeof value.customerPhone !== 'string' || value.customerPhone.trim() && !isValidCustomerPhone(value.customerPhone))) throw new Error('Số điện thoại khách hàng không hợp lệ. Nhập từ 8 đến 15 chữ số, có thể bắt đầu bằng +.');
  if (value.customerPhone?.trim() && !value.consent) throw new Error('Chỉ lưu số điện thoại và sở thích phục vụ khi khách đồng ý.');
  if (value.preference?.trim() && !value.customerPhone?.trim()) throw new Error('Cần nhập số điện thoại khách hàng trước khi lưu sở thích.');
  if (value.repeatTransaction?.trim() && !value.caseToken?.trim()) throw new Error('Cần mã case / QR tự nguyện để liên kết giao dịch quay lại.');
  if (value.benchmark !== '' && value.benchmark != null && (!Number.isInteger(Number(value.benchmark)) || Number(value.benchmark) < 1 || Number(value.benchmark) > 5)) throw new Error('Điểm đánh giá sau xử lý phải từ 1–5.');
  if (value.benchmark !== '' && value.benchmark != null && value.evaluationSource !== 'customer') throw new Error('Chỉ lưu điểm sau xử lý khi có đánh giá từ khách.');
  for (const date of [value.due, value.improvementDue].filter(Boolean)) if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Hạn xử lý không hợp lệ.');
  return value;
}
