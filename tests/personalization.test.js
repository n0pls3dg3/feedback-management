import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeedback, feedbackCsv, isValidCustomerPhone, normalizeCustomerPhone, validateCase } from '../src/utils/feedbackSystem.js';
import { validateStore } from '../server/storeValidation.mjs';
import { translate } from '../src/i18n/translate.js';

const draft = { stage: 'Chờ kiểm tra', category: 'Dịch vụ / thái độ', priority: 'Thông thường', consent: true, preference: 'Matcha ít đường, sữa hạt' };

test('phone numbers accept local and international formatting without losing leading zeroes', () => {
  assert.equal(normalizeCustomerPhone(' 0912 345 678 '), '0912345678');
  assert.equal(normalizeCustomerPhone('+84 (912) 345-678'), '+84912345678');
  for (const phone of ['0912345678', '0912 345 678', '+84 (912) 345-678', '+1 202-555-0123']) assert.equal(isValidCustomerPhone(phone), true, phone);
  for (const phone of ['', '1234567', '1'.repeat(16), '0912abc678', '0912+345678', null, 912345678]) assert.equal(isValidCustomerPhone(phone), false, String(phone));
});

test('saving preferences requires a valid phone number and customer consent', () => {
  assert.throws(() => validateCase(draft), /số điện thoại/);
  assert.throws(() => validateCase({ ...draft, customerPhone: 'abc' }), /không hợp lệ/);
  assert.throws(() => validateCase({ ...draft, customerPhone: {} }), /không hợp lệ/);
  assert.throws(() => validateCase({ ...draft, customerPhone: '0912345678', consent: false }), /đồng ý/);
  assert.throws(() => validateCase({ ...draft, customerPhone: '0912345678', preference: '', consent: false }), /đồng ý/);
  assert.doesNotThrow(() => validateCase({ ...draft, customerPhone: '0912 345 678' }));
  assert.doesNotThrow(() => validateCase({ ...draft, customerPhone: '', preference: '', consent: false }));
});

test('shared storage retains preferences with the normalized customer phone number', () => {
  const item = createFeedback({ message: 'Khách muốn đồ uống ít đường' });
  const previous = { feedbacks: [item], cases: {} };
  const data = { feedbacks: [item], cases: { [item.id]: { ...draft, customerPhone: '0912 345 678' } } };
  const result = validateStore('operations', data, previous, { full_name: 'Điều phối viên' });
  assert.equal(result.cases[item.id].customerPhone, '0912345678');
  assert.equal(result.cases[item.id].preference, draft.preference);
  assert.equal(result.cases[item.id].consent, true);
  assert.equal(data.cases[item.id].customerPhone, '0912 345 678');
  assert.deepEqual(result.feedbacks, previous.feedbacks);
  assert.throws(() => validateStore('operations', { ...data, cases: { [item.id]: draft } }, previous, {}), /số điện thoại/);
});

test('operational reports exclude phone numbers and preferences', () => {
  const item = createFeedback({ message: 'Phản hồi mẫu' });
  const csv = feedbackCsv([item], { [item.id]: { ...draft, customerPhone: '0912345678' } });
  assert.ok(!csv.includes('0912345678'));
  assert.ok(!csv.includes(draft.preference));
  assert.equal(translate('Số điện thoại khách hàng', 'en'), 'Customer phone number');
  assert.equal(translate('Cần nhập số điện thoại khách hàng trước khi lưu sở thích.', 'en'), 'Enter the customer phone number before saving preferences.');
});
