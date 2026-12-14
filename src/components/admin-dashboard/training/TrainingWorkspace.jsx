import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, Upload } from 'lucide-react';
import { apiRequest } from '../../../utils/api.js';
import { CATEGORIES, PRIORITIES, SENTIMENTS } from '../../../utils/feedbackSystem.js';
import { normalizeReview, parseReviewCsv, mergeReviews } from '../../../utils/reviewDataset.js';
import { prepareTrainingExamples, trainingJsonl, validateAnnotation } from '../../../utils/trainingData.js';
import { downloadText } from '../../../utils/localStore.js';
import AiAnalysisPanel from '../../common/AiAnalysisPanel';
import { categoryForDepartment } from '../../../utils/aiAnalysis.js';
import { useAuth } from '../../../context/AuthContext';
import '../../../styles/feedback.css';

import useSharedStore from '../../../utils/useSharedStore.js';
import { SHARED_MODE } from '../../../utils/runtime.js';
const sourceLabel = (value) => ({ google_maps: 'Google Maps', google_play: 'Google Play' }[value] || value);
function AnnotationEditor({ review, saved, onSave, onBack }) {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const [form, setForm] = useState(() => ({ text: review.review_text, category: '', sentiment: '', priority: '', privacyReviewed: false, ...saved }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const update = (key, value) => setForm({ ...form, [key]: value });
  const select = (label, key, options) => <label className="feedback-field">{t(label)}<select value={form[key]} onChange={(event) => update(key, event.target.value)}><option value="">{t("Chưa gán nhãn")}</option>{options.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>;
  async function save(approved) {
    if (saving) return;
    setSaving(true);
    try { const annotation = { ...form, approved, annotator: currentUser.full_name, updatedAt: new Date().toISOString() }; validateAnnotation(annotation, approved); if (await onSave(annotation)) onBack(); else setError('Không lưu được nhãn. Kiểm tra bộ nhớ trình duyệt.'); }
    catch (cause) { setError(cause.message); }
    finally { setSaving(false); }
  }
  return <div className="feedback-editor"><button className="text-button" onClick={onBack}><ArrowLeft size={16} />{t(" Trở lại tập dữ liệu")}</button><div className="feedback-heading"><div><h1>{t("Gán nhãn mẫu huấn luyện")}</h1><p>{review.brand} · {review.branch_code} · {review.review_id || t('Không có ID nguồn')}</p></div><span className="feedback-pill">{saved?.approved ? t('Đã duyệt nhãn') : t('Chưa duyệt')}</span></div><div className="feedback-case-grid"><aside className="feedback-source"><h2>{t("Nội dung nguồn")}</h2><p>{sourceLabel(review.source)}{t(" · Điểm nền tảng: ")}{review.stars ?? t('Chưa có')}/5</p><blockquote>{review.review_text || t('Review chỉ có điểm, không có nội dung để gán nhãn.')}</blockquote></aside><form className="feedback-case-form" onSubmit={(event) => { event.preventDefault(); save(true); }}><fieldset className="annotation-fields" disabled={saving}><details className="ai-tools-disclosure"><summary>{t("Gợi ý phân loại bằng AI")}</summary><AiAnalysisPanel text={form.text} initialAnalysis={saved?.aiAnalysis} onApply={(issue, result) => { setForm((old) => ({ ...old, category: categoryForDepartment(issue.department), approved: false, aiAnalysis: result })); }} /></details><section><h2>{t("Nhãn do người kiểm duyệt xác nhận")}</h2><label className="feedback-field">{t("Nội dung dùng huấn luyện")}<textarea rows={7} value={form.text} onChange={(event) => update('text', event.target.value)} disabled={!review.review_text.trim()} /></label>{select('Chủ đề phản hồi', 'category', CATEGORIES.filter((value) => value !== 'Chưa xác định'))}<div className="feedback-form-grid">{select('Sắc thái', 'sentiment', SENTIMENTS)}{select('Mức ưu tiên', 'priority', PRIORITIES)}</div><label className="feedback-check"><input type="checkbox" checked={form.privacyReviewed} onChange={(event) => update('privacyReviewed', event.target.checked)} />{t("Đã rà soát thông tin cá nhân trong nội dung dùng huấn luyện")}</label>{error && <p className="feedback-error" role="alert">{t(error)}</p>}<div className="feedback-actions"><button type="button" className="dashboard-button" disabled={saving || !review.review_text.trim()} onClick={() => save(false)}>{t("Lưu nhãn nháp")}</button><button className="dashboard-button primary" disabled={saving || !review.review_text.trim()}>{saving ? t('Đang lưu…') : t('Duyệt mẫu')}</button></div></section></fieldset></form></div></div>;
}
export default function TrainingWorkspace() {
  const { t, locale } = useLanguage();
  const [seed, setSeed] = useState([]), [loadError, setLoadError] = useState(''), [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const store = useSharedStore('training', Boolean(selected || loading));
  const { stored } = store;
  const [notice, setNotice] = useState(stored.storageWarning || '');
  const [status, setStatus] = useState(''), [query, setQuery] = useState(''), [page, setPage] = useState(0);
  const [split, setSplit] = useState('train');
  const fileRef = useRef(null);
  useEffect(() => { const controller = new AbortController(); setLoadError(''); apiRequest('/api/training/source', { signal: controller.signal }).then((rows) => setSeed(rows.map((row) => ({ ...normalizeReview(row), domain: 'coffee_reviews' })))).catch((cause) => { if (cause.name !== 'AbortError') setLoadError('Không tải được tập dữ liệu.'); }); return () => controller.abort(); }, [retry]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [selected, page]);
  const imported = Array.isArray(stored.imported) ? stored.imported : [], annotations = stored.annotations && typeof stored.annotations === 'object' ? stored.annotations : {};
  const reviews = useMemo(() => [...seed, ...imported], [seed, imported]);
  const prepared = useMemo(() => prepareTrainingExamples(reviews, annotations), [reviews, annotations]);
  const annotated = reviews.filter((review) => annotations[review.id]?.approved).length;
  const filtered = reviews.filter((review) => (!query || `${review.review_text} ${review.review_id}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))) && (!status || (status === 'blank' ? !review.review_text.trim() : status === 'approved' ? annotations[review.id]?.approved : status === 'draft' ? annotations[review.id] && !annotations[review.id].approved : review.review_text.trim() && !annotations[review.id])));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / 25) - 1));
  async function persist(next, version) { try { return await store.save(next, version); } catch (cause) { setNotice(cause.message); throw cause; } }
  async function importFile(event) {
    const baseline = store.getSnapshot();
    const file = event.target.files?.[0]; if (!file) return; setLoading(true);
    try { if (file.size > (SHARED_MODE ? 1024 * 1024 : 20 * 1024 * 1024)) throw Error(SHARED_MODE ? 'CSV nghiệm thu tối đa 1 MB mỗi lần nhập.' : 'CSV tối đa 20 MB.'); const incoming = parseReviewCsv(await file.text()); const { added, duplicates } = mergeReviews([...seed, ...baseline.data.imported], incoming); if (!added.length || await persist({ imported: [...baseline.data.imported, ...added], annotations: baseline.data.annotations }, baseline.version)) setNotice(`Đã thêm ${added.length} mẫu nguồn; bỏ qua ${duplicates} mẫu trùng. Chưa có nhãn được duyệt từ lần nhập này.`); }
    catch (cause) { setNotice(`Không nhập được CSV: ${cause.message}`); }
    finally { setLoading(false); event.target.value = ''; }
  }
  if (store.loading) return <div className="dashboard-loading" role="status">{t("Đang tải nhãn dùng chung…")}</div>;
  if (store.error) return <div className="feedback-message" role="alert">{t(store.error)}<button onClick={() => store.refresh()}>{t("Tải lại")}</button></div>;
  if (loadError) return <div className="feedback-message" role="alert">{t(loadError)}<button onClick={() => setRetry(retry + 1)}>{t("Thử lại")}</button></div>;
  if (!seed.length) return <div className="dashboard-loading" role="status">{t("Đang tải dữ liệu nguồn để chuẩn bị huấn luyện…")}</div>;
  if (selected) return <AnnotationEditor key={selected.id} review={selected} saved={selected._annotation} onBack={() => setSelected(null)} onSave={(value) => persist({ imported: selected._data.imported, annotations: { ...selected._data.annotations, [selected.id]: value } }, selected._baseVersion)} />;
  return <div className="feedback-workspace"><div className="feedback-heading"><div><h1>{t("Dữ liệu huấn luyện AI")}</h1></div><div className="feedback-actions"><button className="dashboard-button primary" disabled={loading} onClick={() => fileRef.current?.click()}><Upload size={16} />{loading ? t('Đang nhập…') : t('Nhập CSV nguồn')}</button><input ref={fileRef} hidden type="file" accept=".csv,text/csv" onChange={importFile} /></div></div>
    {notice && <div role="status" className="feedback-message"><p>{t(notice)}</p><button onClick={() => setNotice('')}>{t("Đóng")}</button></div>}
    <div className="feedback-summary dataset-summary" aria-label={t("Tóm tắt dataset")}><span><strong>{reviews.length.toLocaleString(locale)}</strong>{t(" mẫu nguồn")}</span><span><strong>{reviews.filter((review) => !review.review_text.trim()).length.toLocaleString(locale)}</strong>{t(" thiếu văn bản")}</span><span><strong>{annotated}</strong>{t(" đã duyệt")}</span><span><strong>{prepared.examples.length}</strong>{t(" đủ điều kiện xuất")}</span></div>
    <details className="training-export-section"><summary>{t("Xuất dữ liệu huấn luyện")}</summary><div className="training-export-body"><div className="training-export-toolbar"><div className="feedback-actions"><label className="feedback-field">{t("Tập dữ liệu")}<select aria-label={t("Tập dữ liệu xuất")} value={split} onChange={(event) => setSplit(event.target.value)}>{['train', 'validation', 'test'].map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label><button className="dashboard-button" disabled={!prepared.examples.some((item) => item.split === split)} onClick={() => downloadText(trainingJsonl(prepared.examples, split), `feedback-${split}.jsonl`, 'application/x-ndjson')}><Download size={16} />{t(" Xuất JSONL")}</button></div></div><p className="training-export-counts">{t("Train: ")}{prepared.examples.filter((item) => item.split === 'train').length}{t(" · Validation: ")}{prepared.examples.filter((item) => item.split === 'validation').length}{t(" · Test: ")}{prepared.examples.filter((item) => item.split === 'test').length}{t(" · Trùng: ")}{prepared.duplicates}{t(" · Nhóm mâu thuẫn: ")}{prepared.conflicts}{t(" · Không hợp lệ: ")}{prepared.invalid}</p></div></details>
    <section className="feedback-inbox"><div className="feedback-list-heading"><div><h2>{t("Kho mẫu và kiểm duyệt nhãn")}</h2></div><span>{filtered.length.toLocaleString(locale)}{t(" mẫu")}</span></div><div className="feedback-search"><label className="feedback-field"><span>{t("Tìm kiếm")}</span><input className="training-query" aria-label={t("Tìm mẫu huấn luyện")} placeholder={t("Tìm nội dung hoặc mã mẫu…")} value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label><label className="feedback-field"><span>{t("Kiểm duyệt")}</span><select aria-label={t("Trạng thái gán nhãn")} value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}><option value="">{t("Tất cả mẫu")}</option><option value="unlabeled">{t("Chưa gán nhãn")}</option><option value="draft">{t("Nhãn nháp")}</option><option value="approved">{t("Đã duyệt nhãn")}</option><option value="blank">{t("Không có nội dung")}</option></select></label></div><div className="table-scroll" role="region" aria-label={t("Bảng mẫu huấn luyện, cuộn ngang để xem thêm")} tabIndex={0}><table className="feedback-table"><thead><tr><th>{t("Nội dung nguồn")}</th><th>{t("Nguồn mẫu")}</th><th>{t("Nhãn")}</th><th>{t("Kiểm duyệt")}</th><th><span className="sr-only">{t("Thao tác")}</span></th></tr></thead><tbody>{filtered.slice(currentPage * 25, currentPage * 25 + 25).map((review) => { const label = annotations[review.id]; return <tr key={review.id}><td><p className="feedback-review-excerpt">{review.review_text || t('Không có nội dung; chỉ có điểm.')}</p><small>{review.review_id} · {review.stars ?? '—'}/5</small></td><td><strong>{review.brand}</strong><span>{sourceLabel(review.source)}</span><small>{review.branch_code}</small></td><td><span>{t(label?.category) || t('Chưa gán nhãn')}</span><small>{t(label?.sentiment)}{label?.priority ? ` · ${label.priority}` : ''}</small></td><td><span className="feedback-pill">{!review.review_text.trim() ? t('Thiếu văn bản') : label?.approved ? t('Đã duyệt') : label ? t('Nhãn nháp') : t('Chờ gán nhãn')}</span></td><td><button className="feedback-open" aria-label={t(`Gán nhãn ${review.review_id || review.id}`)} onClick={() => { const snapshot = store.getSnapshot(); setSelected({ ...review, _annotation: snapshot.data.annotations[review.id], _baseVersion: snapshot.version, _data: snapshot.data }); }}>{t("Gán nhãn ")}<ArrowRight size={16} /></button></td></tr>; })}</tbody></table></div>{!filtered.length && <div className="feedback-empty">{t("Không có mẫu phù hợp với bộ lọc.")}</div>}<div className="feedback-pagination"><span>{t("Trang ")}{currentPage + 1} / {Math.max(1, Math.ceil(filtered.length / 25))}</span><div><button className="dashboard-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>{t("Trước")}</button><button className="dashboard-button" disabled={(currentPage + 1) * 25 >= filtered.length} onClick={() => setPage(currentPage + 1)}>{t("Sau")}</button></div></div></section>
    
  </div>;
}
