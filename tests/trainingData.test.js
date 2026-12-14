import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeReview, parseReviewCsv, mergeReviews } from '../src/utils/reviewDataset.js';
import { validateAnnotation, prepareTrainingExamples, splitForText, trainingJsonl } from '../src/utils/trainingData.js';
import { readStore, writeStore } from '../src/utils/localStore.js';
const review = (id, text = 'Nhân viên hỗ trợ tốt') => normalizeReview({ source: 'google_maps', brand: 'Brand', review_id: id, review_text: text, stars: '5' });
const label = (text = 'Nhân viên hỗ trợ tốt') => ({ text, category: 'Dịch vụ / thái độ', sentiment: 'Tích cực', priority: 'Thông thường', privacyReviewed: true, annotator: 'Người duyệt', updatedAt: '2026-11-05T10:00:00Z', approved: true });

test('CSV parser handles multiline Vietnamese, escaped quotes and rejects malformed input atomically', () => {
  const rows = parseReviewCsv('\uFEFFsource,brand,review_text,stars\r\ngoogle_maps,"Nhãn, A","Nói ""xin chào""\nHỗ trợ tốt",5\r\n');
  assert.equal(rows[0].review_text, 'Nói "xin chào"\nHỗ trợ tốt');
  assert.throws(() => parseReviewCsv('source,brand,review_text,stars\na,b,"open,1'), /chưa đóng/);
  assert.throws(() => parseReviewCsv('source,brand,review_text,stars\na,b,text,0'), /1 đến 5/);
});
test('source dataset reconciles all records but exports no examples without human labels', () => {
  const rows = JSON.parse(readFileSync(new URL('../src/data/onlineReviews.json', import.meta.url), 'utf8')).map(normalizeReview);
  assert.equal(rows.length, 5843);
  assert.equal(rows.filter((item) => !item.review_text).length, 1518);
  assert.equal(new Set(rows.map((item) => item.id)).size, 5843);
  assert.equal(mergeReviews(rows, rows).added.length, 0);
  assert.equal(prepareTrainingExamples(rows, {}).examples.length, 0);
});
test('annotation approval needs independent labels and privacy review; source stars are not labels', () => {
  assert.throws(() => validateAnnotation({ ...label(), sentiment: '' }), /gán đầy đủ/);
  assert.throws(() => validateAnnotation({ ...label(), privacyReviewed: false }), /rà soát/);
  assert.throws(() => validateAnnotation({ ...label(), text: '' }), /nội dung/);
  assert.doesNotThrow(() => validateAnnotation({ text: 'Ghi chú nháp' }, false));
});
test('training output excludes draft, invalid and rating-only source records', () => {
  const a = review('a'), b = review('b', ''), c = review('c', 'Một nội dung khác');
  const result = prepareTrainingExamples([a, b, c], { [a.id]: { ...label(), approved: false }, [b.id]: label(), [c.id]: { ...label(), privacyReviewed: false } });
  assert.equal(result.examples.length, 0);
  assert.equal(result.invalid, 2);
});
test('normalized duplicate text stays in one split and exports once; conflicting labels are excluded', () => {
  const a = review('a'), b = review('b', 'NHÂN VIÊN HỖ TRỢ TỐT!!!');
  const annotations = { [a.id]: label(), [b.id]: label(b.review_text) };
  const result = prepareTrainingExamples([a, b], annotations);
  assert.equal(result.examples.length, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(splitForText(a.review_text), splitForText(b.review_text));
  annotations[b.id].sentiment = 'Tiêu cực';
  const conflict = prepareTrainingExamples([a, b], annotations);
  assert.equal(conflict.conflicts, 1);
  assert.equal(conflict.examples.length, 0);
});
test('JSONL exports only its selected split, retaining labels and source provenance', () => {
  const a = review('a');
  const result = prepareTrainingExamples([a], { [a.id]: label() });
  const example = result.examples[0];
  assert.equal(JSON.parse(trainingJsonl(result.examples, example.split)).labels.sentiment, 'Tích cực');
  assert.equal(JSON.parse(trainingJsonl(result.examples, example.split)).provenance.source_review_id, 'a');
  for (const split of ['train', 'validation', 'test'].filter((value) => value !== example.split)) assert.equal(trainingJsonl(result.examples, split), '');
});
test('training storage and operational storage remain isolated; no implicit dataset migration', () => {
  const old = globalThis.localStorage, memory = new Map();
  globalThis.localStorage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  try {
    writeStore('coffee_city_feedback_v1', { imported: [review('old')], cases: { old: {} } });
    writeStore('business_feedback_training_v1', { imported: [review('new')], annotations: { new: label() } });
    assert.deepEqual(readStore('business_feedback_operations_v1', { feedbacks: [], cases: {} }), { feedbacks: [], cases: {} });
    writeStore('business_feedback_operations_v1', { feedbacks: [{ id: 'operational' }], cases: {} });
    assert.equal(readStore('business_feedback_training_v1', {}).imported[0].review_id, 'new');
  } finally { if (old === undefined) delete globalThis.localStorage; else globalThis.localStorage = old; }
});
