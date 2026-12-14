import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Download, Inbox, Plus, Search, Upload, UserRound, X } from 'lucide-react';
import { STAGES, caseCategories, caseStage, feedbackCsv, suggestFeedback, workflowQueues } from '../../../utils/feedbackSystem.js';
import { downloadText } from '../../../utils/localStore.js';
import CaseEditor from './CaseEditor';
import FeedbackIntake from './FeedbackIntake';
import FeedbackCsvImport from './FeedbackCsvImport';
import WorkflowDiagram from './WorkflowDiagram';
import ImprovementCharts from './ImprovementCharts';
import '../../../styles/feedback.css';
import '../../../styles/case-workspace.css';
import '../../../styles/operations.css';

import useSharedStore from '../../../utils/useSharedStore.js';
export default function FeedbackWorkspace({ activeTab }) {
  const { t, locale } = useLanguage();
  const [selected, setSelected] = useState(null), [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const store = useSharedStore('operations', Boolean(selected || adding || importing || !['inbox', 'improvements', 'workflow'].includes(activeTab)));
  const { stored } = store;
  const [notice, setNotice] = useState(stored.storageWarning || '');
  const [query, setQuery] = useState(''), [stage, setStage] = useState('');
  const [page, setPage] = useState(0);
  useEffect(() => { setSelected(null); setAdding(false); setImporting(false); }, [activeTab]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [selected, adding, page]);
  const feedbacks = Array.isArray(stored.feedbacks) ? stored.feedbacks : [];
  const cases = stored.cases && typeof stored.cases === 'object' ? stored.cases : {};
  const filtered = useMemo(() => feedbacks.filter((item) => (!query || `${item.message} ${item.id}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))) && (!stage || caseStage(cases[item.id]) === stage)), [feedbacks, query, stage, cases]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / 20) - 1));
  async function persist(next, version) { try { return await store.save(next, version); } catch (cause) { setNotice(cause.message); throw cause; } }
  function openCase(item) { const snapshot = store.getSnapshot(); setSelected({ ...item, _baseVersion: snapshot.version, _savedCase: snapshot.data.cases[item.id], _data: snapshot.data }); }
  if (store.loading) return <div className="dashboard-loading" role="status">{t("Đang tải feedback dùng chung…")}</div>;
  if (store.error) return <div className="feedback-message" role="alert">{t(store.error)}<button onClick={() => store.refresh()}>{t("Tải lại")}</button></div>;
  if (selected) return <CaseEditor key={selected.id} feedback={selected} saved={selected._savedCase} onBack={() => setSelected(null)} onAutoClosed={async () => { await store.refresh(); setSelected(null); setNotice('Đã ghi nhận phản hồi tích cực và đóng hồ sơ.'); }} onSave={async (value) => { const old = selected._savedCase; const history = [...(old?.history || []), { at: value.updatedAt, by: value.updatedBy, from: caseStage(old), to: value.stage }]; const ok = await persist({ feedbacks: selected._data.feedbacks, cases: { ...selected._data.cases, [selected.id]: { ...value, history } } }, selected._baseVersion); if (ok) setNotice('Đã lưu hồ sơ và lịch sử cập nhật.'); return ok; }} />;
  if (adding) return <FeedbackIntake onCancel={() => setAdding(false)} onSave={async (item, { keepAdding }) => { const ok = await persist({ feedbacks: [item, ...adding.data.feedbacks], cases: adding.data.cases }, adding.version); if (ok && !keepAdding) { setAdding(false); openCase(item); } else if (ok) setAdding(store.getSnapshot()); return ok; }} />;
  const isInbox = activeTab === 'inbox';
  const exportReport = () => downloadText(feedbackCsv(filtered, cases), 'feedback-operations.csv', 'text/csv;charset=utf-8');
  const quickFilters = [
    { label: 'Tất cả phản hồi', value: '', count: feedbacks.length },
    ...['Chờ kiểm tra', 'Đang xử lý', 'Đã khép lại'].map((value) => ({ label: value, value, count: feedbacks.filter((item) => caseStage(cases[item.id]) === value).length })),
  ];

  return <div className={`feedback-workspace ${isInbox ? 'operations-inbox' : ''}`}>
    <header className="feedback-heading">
      <div>
        <h1>{activeTab === 'improvements' ? t('Kế hoạch cải tiến') : activeTab === 'workflow' ? t('Quy trình xử lý') : t('Phản hồi khách hàng')}</h1>
        <p>{isInbox ? t('Tiếp nhận, phân công và theo dõi phản hồi của khách hàng.') : activeTab === 'improvements' ? t('Theo dõi các kế hoạch và kết quả cải tiến.') : t('Theo dõi hồ sơ qua từng bước xử lý.')}</p>
      </div>
      <div className="feedback-actions">
        {!isInbox && <button className="dashboard-button" disabled={!filtered.length} onClick={exportReport}><Download size={17} />{t("Xuất báo cáo")}</button>}
        <button className="dashboard-button primary" disabled={store.saving} onClick={() => setAdding(store.getSnapshot())}><Plus size={19} />{t("Tiếp nhận phản hồi")}</button>
      </div>
    </header>

    {notice && <div className="feedback-message" role="status"><p>{t(notice)}</p><button onClick={() => setNotice('')}>{t("Đóng")}</button></div>}

    {isInbox && <section className="feedback-inbox operations-register" aria-label={t("Danh sách phản hồi")}>
      <div className="feedback-status-tabs" aria-label={t("Lọc nhanh phản hồi")}>
        {quickFilters.map(({ label, value, count }) => <button key={label} type="button" aria-pressed={stage === value} onClick={() => { setStage(value); setPage(0); }}><span>{t(label)}</span><span className="feedback-tab-count">{count.toLocaleString(locale)}</span></button>)}
      </div>
      <div className="operations-toolbar">
        <label className="feedback-query operations-search"><Search size={19} /><input aria-label={t("Tìm feedback")} placeholder={t("Tìm nội dung hoặc mã hồ sơ…")} value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />{query && <button aria-label={t("Xóa tìm kiếm")} onClick={() => { setQuery(''); setPage(0); }}><X size={16} /></button>}</label>
        <div className="operations-tools">
          <select aria-label={t("Lọc trạng thái")} value={stage} onChange={(event) => { setStage(event.target.value); setPage(0); }}><option value="">{t("Tất cả trạng thái")}</option>{STAGES.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select>
          <span className="operations-tool-divider" aria-hidden="true" />
          <button className="dashboard-button" disabled={store.saving} aria-expanded={importing} aria-controls="feedback-csv-import" onClick={() => setImporting(!importing)}><Upload size={17} />{t("Nhập CSV")}</button>
          <button className="dashboard-button operations-export" disabled={!filtered.length} onClick={exportReport}><Download size={17} />{t("Xuất báo cáo")}</button>
        </div>
      </div>

      {importing && <FeedbackCsvImport onCancel={() => setImporting(false)} onImport={async (items) => {
        const snapshot = store.getSnapshot();
        if (snapshot.data.feedbacks.length + items.length > 5000) throw Error('Tổng số feedback sau khi nhập không được vượt quá 5.000.');
        const ok = await store.save({ feedbacks: [...items, ...snapshot.data.feedbacks], cases: snapshot.data.cases }, snapshot.version);
        if (!ok) throw Error('Không lưu được feedback. Hãy thử lại.');
        setQuery(''); setStage(''); setPage(0); setImporting(false);
        setNotice(`Đã nhập ${items.length} feedback từ CSV.`);
      }} />}

      {filtered.length > 0 ? <div className="table-scroll" role="region" aria-label={t("Bảng feedback, cuộn ngang để xem thêm")} tabIndex={0}>
        <table className="feedback-table operations-table">
          <thead><tr><th>{t("Phản hồi")}</th><th>{t("Nguồn tiếp nhận")}</th><th>{t("Phụ trách")}</th><th>{t("Trạng thái")}</th><th><span className="sr-only">{t("Mở hồ sơ")}</span></th></tr></thead>
          <tbody>{filtered.slice(currentPage * 20, currentPage * 20 + 20).map((item) => {
            const record = cases[item.id];
            const categories = caseCategories(record || suggestFeedback(item.message));
            const initials = record?.owner?.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase();
            return <tr key={item.id}>
              <td>
                <div className="operations-record-meta"><span>{item.id.slice(0, 11).toUpperCase()}</span><span aria-hidden="true">·</span><time dateTime={item.receivedAt}>{new Date(item.receivedAt).toLocaleDateString(locale)}</time></div>
                <button className="operations-feedback-text" onClick={() => openCase(item)}>{item.message}</button>
                <div className="operations-topics"><span>{t(categories[0])}</span>{categories.length > 1 && <span className="operations-more-topics" title={categories.slice(1).map(t).join(' · ')}>+{categories.length - 1}<span className="sr-only">: {categories.slice(1).map(t).join(', ')}</span></span>}{!record?.checked && <span className="operations-unchecked">{t("Chưa kiểm tra")}</span>}</div>
              </td>
              <td data-label={t("Nguồn tiếp nhận")}><span className="operations-source">{item.source || t(item.channel)}</span>{item.source && item.source !== item.channel && <small>{t(item.channel)}</small>}</td>
              <td data-label={t("Phụ trách")}><div className="operations-owner"><span className={`operations-owner-avatar ${record?.owner ? '' : 'unassigned'}`} aria-hidden="true">{initials || <UserRound size={17} />}</span><div><strong>{t(record?.owner) || t('Chưa phân công')}</strong><span>{record?.due ? t(`Hạn ${record.due.split('-').reverse().join('/')}`) : t('Chưa đặt thời hạn')}</span></div></div></td>
              <td data-label={t("Trạng thái")}><span className="feedback-pill" data-stage={caseStage(record)}>{t(caseStage(record))}</span></td>
              <td><button className="operations-open" title={t("Xem hồ sơ")} aria-label={t(`Mở hồ sơ ${item.id}`)} onClick={() => openCase(item)}><ArrowUpRight size={20} /></button></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="feedback-empty operations-empty"><span><Inbox size={28} strokeWidth={1.5} /></span><h3>{feedbacks.length ? t('Không tìm thấy phản hồi') : t('Chưa có phản hồi nào')}</h3><p>{feedbacks.length ? t('Thử thay đổi từ khóa hoặc bộ lọc trạng thái.') : t('Tiếp nhận phản hồi đầu tiên hoặc nhập nhiều phản hồi từ CSV.')}</p>{feedbacks.length > 0 && <button className="dashboard-button" onClick={() => { setQuery(''); setStage(''); setPage(0); }}>{t("Xóa bộ lọc")}</button>}</div>}

      <footer className="feedback-pagination operations-pagination">
        <span>{filtered.length ? t(`${currentPage * 20 + 1}–${Math.min((currentPage + 1) * 20, filtered.length)} trong ${filtered.length} phản hồi`) : t('0 phản hồi')}</span>
        <div><button className="dashboard-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>{t("Trước")}</button><span>{t("Trang ")}{currentPage + 1} / {Math.max(1, Math.ceil(filtered.length / 20))}</span><button className="dashboard-button" disabled={(currentPage + 1) * 20 >= filtered.length} onClick={() => setPage(currentPage + 1)}>{t("Sau")}</button></div>
      </footer>
    </section>}
    {activeTab === 'improvements' && <ImprovementCharts feedbacks={feedbacks} cases={cases} onOpenCase={openCase} />}
    {activeTab === 'workflow' && <WorkflowDiagram queues={workflowQueues(feedbacks, cases)} cases={cases} onOpenCase={openCase} />}
  </div>;
}
