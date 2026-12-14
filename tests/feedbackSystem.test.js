import test from 'node:test';
import assert from 'node:assert/strict';
import { caseStage, closePositiveFeedback, createFeedback, isPurePositiveFeedback, validateCase, suggestFeedback, feedbackCsv, workflowQueues } from '../src/utils/feedbackSystem.js';

const complete = { stage: 'Đã khép lại', category: 'Dịch vụ / thái độ', priority: 'Cao', checked: true, summary: 'Khách chờ hỗ trợ', owner: 'Điều phối viên', due: '2026-11-06', accepted: true, action: 'Đã hỗ trợ', outcome: 'Đã xử lý', evaluation: 'Rà soát nội bộ', evaluationSource: 'internal', improvementNeeded: true, improvement: 'Hướng dẫn tiếp nhận', improvementOwner: 'Quản lý', improvementDue: '2026-11-07', criteria: 'Đúng thời gian hẹn', evidence: 'Biên bản kiểm tra', playbook: 'Đã cập nhật hướng dẫn', verified: true };

test('verified positive feedback closes without invented assignment, acceptance or recovery evidence', () => {
  const feedback = createFeedback({message:'Đồ uống ngon, nhân viên thân thiện'});
  const analysis = {predicted_stars:5,needs_review:false,discarded_issues:0,issues:[],source_text:feedback.message,compliments:[
    {quote:'Đồ uống ngon',department:'Chất lượng sản phẩm',action:'Ghi nhận lời khen.'},
    {quote:'nhân viên thân thiện',department:'Chăm sóc khách hàng',action:'Ghi nhận lời khen.'},
  ]};
  const closed = closePositiveFeedback({checked:false},analysis,'2026-11-12T02:00:00.000Z');
  assert.equal(caseStage(closed),'Đã khép lại');
  assert.doesNotThrow(()=>validateCase(closed));
  for (const key of ['owner','accepted','action','outcome','evaluation','customerEvidence']) assert.equal(closed[key],undefined,key);
  assert.deepEqual(closed.categories,['Sản phẩm / chất lượng','Dịch vụ / thái độ']);
  assert.ok(workflowQueues([feedback],{[feedback.id]:closed}).every(queue=>queue.length===0));
  for (const change of [{needs_review:true},{discarded_issues:1},{predicted_stars:3},{compliments:[]},{issues:[{quote:'chờ lâu'}]}]) {
    const unsafe={...analysis,...change};
    assert.equal(isPurePositiveFeedback(unsafe),false);
    assert.throws(()=>closePositiveFeedback({},unsafe),/thuần tích cực/);
    assert.throws(()=>validateCase({...closed,aiAnalysis:unsafe}),/thuần tích cực/);
  }
  assert.throws(()=>validateCase({...closed,consent:false,customerPhone:'0912345678'}),/đồng ý/);
});
test('single-store feedback needs only content and does not invent a rating', () => {
  const record = createFeedback({ message: 'Chờ hỗ trợ lâu', rating: '' });
  assert.equal(record.rating, null);
  assert.ok(record.id.startsWith('FB-'));
  assert.ok(!Object.hasOwn(record, 'organization'));
  assert.ok(!Object.hasOwn(record, 'unit'));
  assert.throws(() => createFeedback({ message: '  ' }), /nội dung/);
  assert.ok(!Object.hasOwn(createFeedback({ message: 'Phản hồi', organization: 'Legacy', unit: 'Legacy' }), 'organization'));
  assert.throws(() => createFeedback({ message: 'B', rating: 0 }), /1 đến 5/);
});
test('generic rules flag safety while ordinary positive space comments remain normal', () => {
  assert.equal(suggestFeedback('Rò rỉ dữ liệu khách hàng').priority, 'Khẩn cấp');
  assert.equal(suggestFeedback('Không gian vui tươi').priority, 'Thông thường');
  assert.equal(suggestFeedback('').category, 'Chưa xác định');
});
test('workflow gates human review, assignment, acceptance, resolution and verified improvement', () => {
  assert.equal(validateCase(complete), complete);
  for (const [key, value] of [['checked', false], ['owner', ''], ['due', ''], ['accepted', false], ['action', ''], ['outcome', ''], ['evaluation', ''], ['criteria', ''], ['evidence', ''], ['verified', false]]) assert.throws(() => validateCase({ ...complete, [key]: value }), undefined, key);
  assert.throws(() => validateCase({ ...complete, due: '2026-02-30' }), /không hợp lệ/);
});
test('customer scoring and personalization require evidence, consent and voluntary linkage', () => {
  assert.throws(() => validateCase({ ...complete, benchmark: 5 }), /đánh giá từ khách/);
  assert.throws(() => validateCase({ ...complete, evaluationSource: 'customer' }), /bằng chứng khách/);
  assert.throws(() => validateCase({ ...complete, preference: 'Giao buổi sáng' }), /đồng ý/);
  assert.throws(() => validateCase({ ...complete, repeatTransaction: 'bill-1' }), /mã case/);
  assert.doesNotThrow(() => validateCase({ ...complete, evaluationSource: 'customer', customerEvidence: 'Khách đánh giá qua QR', benchmark: 4 }));
});
test('case stage follows saved milestones even when an older record has a stale stage', () => {
  const record = { ...complete, stage: 'Chờ kiểm tra', checked: false, owner: '', due: '', accepted: false, action: '', outcome: '', evaluation: '', evaluationSource: '', improvement: '', evidence: '', verified: false };
  assert.equal(caseStage(record), 'Chờ kiểm tra');
  record.checked = true;
  assert.equal(caseStage(record), 'Chờ phân công');
  Object.assign(record, { owner: complete.owner, due: complete.due });
  assert.equal(caseStage(record), 'Chờ nhận việc');
  record.accepted = true;
  assert.equal(caseStage(record), 'Đang xử lý');
  Object.assign(record, { action: complete.action, outcome: complete.outcome });
  assert.equal(caseStage(record), 'Chờ đánh giá');
  Object.assign(record, { evaluation: complete.evaluation, evaluationSource: complete.evaluationSource });
  assert.equal(caseStage(record), 'Cải tiến');
  assert.doesNotThrow(() => validateCase({ ...record, stage: caseStage(record) }));
  assert.equal(caseStage({ ...record, improvementNeeded: false }), 'Đã khép lại');
  assert.equal(caseStage({ ...record, improvement: complete.improvement, evidence: complete.evidence, verified: true }), 'Đã khép lại');
});
test('operational CSV escapes formulas and quotes, excludes preferences and transaction identifiers', () => {
  const item = createFeedback({ message: '=1+1\nKhách nói "xin chào"' });
  const csv = feedbackCsv([item], { [item.id]: { preference: 'SECRET-PREFERENCE', repeatTransaction: 'SECRET-BILL' } });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes('""xin chào""'));
  assert.ok(!csv.includes('SECRET-'));
  assert.equal(feedbackCsv([], {}).split('\r\n').length, 1);
});

test('single-store reports retain legacy feedback without company or branch columns', () => {
  const legacy = { ...createFeedback({ message: 'Cần hỗ trợ' }), organization: 'Legacy company', unit: 'Legacy branch' };
  const original = structuredClone(legacy);
  const csv = feedbackCsv([legacy], {});
  assert.ok(!csv.includes('organization'));
  assert.ok(!csv.includes('Legacy company'));
  assert.ok(csv.includes('Cần hỗ trợ'));
  assert.deepEqual(legacy, original);
});
