import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGE_KEY, localeFor, readLanguage, translate } from '../src/i18n/translate.js';
import { CATEGORIES, STAGES, createFeedback } from '../src/utils/feedbackSystem.js';

test('interface translations cover labels, dynamic notices and nested validation errors', () => {
  assert.equal(translate('Phản hồi khách hàng', 'en'), 'Customer feedback');
  assert.equal(translate('Chờ nhận việc', 'en'), 'Awaiting acceptance');
  assert.equal(translate('Đã nhập 24 feedback từ CSV.', 'en'), 'Imported 24 feedback entries from CSV.');
  assert.equal(translate('Lịch sử (3)', 'en'), 'History (3)');
  assert.equal(translate('1–20 trong 45 phản hồi', 'en'), '1–20 of 45 feedback entries');
  assert.equal(translate('Không nhập được CSV: CSV có tên cột trùng lặp.', 'en'), 'Could not import CSV: CSV contains duplicate column names.');
  assert.equal(translate(' ký tự', 'en'), ' characters');
});

test('switching interface language does not alter feedback, enum values or unknown text', () => {
  const feedback = createFeedback({ message: 'Đồ uống ngon, nhân viên thân thiện', channel: 'Trực tiếp' });
  const original = structuredClone({ feedback, categories: CATEGORIES, stages: STAGES });
  CATEGORIES.forEach((category) => translate(category, 'en'));
  STAGES.forEach((stage) => translate(stage, 'en'));
  assert.deepEqual({ feedback, categories: CATEGORIES, stages: STAGES }, original);
  assert.equal(translate(feedback.message, 'en'), feedback.message);
  assert.equal(translate('Phản hồi khách hàng', 'vi'), 'Phản hồi khách hàng');
  assert.equal(translate(5, 'en'), 5);
  assert.equal(translate(null, 'en'), null);
});

test('language preference uses a dedicated key with safe defaults and consistent locales', () => {
  assert.equal(readLanguage({ getItem(key) { assert.equal(key, LANGUAGE_KEY); return 'en'; } }), 'en');
  for (const stored of [null, 'vi', 'invalid']) assert.equal(readLanguage({ getItem: () => stored }), 'vi');
  assert.equal(readLanguage({ getItem() { throw Error('Storage blocked'); } }), 'vi');
  assert.equal(localeFor('en'), 'en-US');
  assert.equal(localeFor('vi'), 'vi-VN');
});
