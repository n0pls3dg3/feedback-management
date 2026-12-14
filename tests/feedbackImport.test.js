import test from 'node:test';
import assert from 'node:assert/strict';
import { createImportedFeedbacks, FEEDBACK_CSV_TEMPLATE, parseFeedbackCsv } from '../src/utils/feedbackImport.js';
import { validateStore } from '../server/storeValidation.mjs';

test('feedback CSV preserves quoted commas, newlines, quotes and source names', () => {
  const rows = parseFeedbackCsv('\uFEFFsrc,fb\r\nFacebook,"Chậm, quá lâu\nKhách nói ""cần hỗ trợ"""\r\n\r\nGoogle Maps,Đồ uống ngon');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].message, 'Chậm, quá lâu\nKhách nói "cần hỗ trợ"');
  assert.equal(rows[0].channel, 'Mạng xã hội');
  assert.equal(rows[1].source, 'Google Maps');
  assert.equal(rows[1].channel, 'Nền tảng đánh giá');
  assert.equal(parseFeedbackCsv(FEEDBACK_CSV_TEMPLATE).length, 2);
});

test('feedback CSV rejects invalid files before any feedback is saved', () => {
  for (const input of ['fb,src', 'feedback,source\nx,y', 'fb,src\n,Facebook', 'fb,src\nNội dung,', 'fb,src\nx,y,z', 'fb,src,src\nx,y,z', 'fb,src\n"chưa đóng,y', `fb,src\n${'x'.repeat(16001)},Facebook`, `fb,src\nx,${'y'.repeat(201)}`]) {
    assert.throws(() => parseFeedbackCsv(input));
  }
  assert.throws(() => parseFeedbackCsv('fb,src\n' + 'x,y\n'.repeat(5001)), /5.000/);
});

test('CSV batch is accepted by shared storage while preserving existing feedback and cases', () => {
  const existing = createImportedFeedbacks(parseFeedbackCsv('fb,src\nCũ,Email'));
  const incoming = createImportedFeedbacks(parseFeedbackCsv(FEEDBACK_CSV_TEMPLATE));
  const previous = { feedbacks: existing, cases: {} };
  const next = { feedbacks: [...incoming, ...existing], cases: {} };
  const result = validateStore('operations', next, previous, { full_name: 'Quản lý' });
  assert.deepEqual(result, next);
  assert.equal(new Set(result.feedbacks.map((item) => item.id)).size, 3);
  assert.equal(result.feedbacks[0].rating, null);
  assert.equal(result.feedbacks[0].source, 'Google Maps');
  assert.throws(() => validateStore('operations', { ...next, feedbacks: [{ ...incoming[0], source: 'x'.repeat(201) }, ...existing] }, previous, {}), /Nguồn feedback/);
});
