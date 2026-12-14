import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { createImportedFeedbacks, FEEDBACK_CSV_TEMPLATE, parseFeedbackCsv } from '../../../utils/feedbackImport.js';
import { downloadText } from '../../../utils/localStore.js';

export default function FeedbackCsvImport({ onImport, onCancel }) {
  const { t } = useLanguage();
  const [rows, setRows] = useState([]);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);
  const busy = reading || saving;

  async function chooseFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setRows([]); setError(''); setFilename(file.name); setReading(true);
    try {
      if (file.size > 1024 * 1024) throw Error('CSV tối đa 1 MB mỗi lần nhập.');
      setRows(parseFeedbackCsv(await file.text()));
    } catch (cause) { setError(cause.message); }
    finally { setReading(false); event.target.value = ''; }
  }

  async function submit() {
    if (busy || !rows.length) return;
    setSaving(true); setError('');
    try { await onImport(createImportedFeedbacks(rows)); }
    catch (cause) { setError(cause.message); }
    finally { setSaving(false); }
  }

  return <section id="feedback-csv-import" className="feedback-inbox feedback-csv-import" aria-labelledby="feedback-csv-title" aria-busy={busy}>
    <div className="feedback-list-heading"><div><h2 id="feedback-csv-title">{t("Nhập feedback từ CSV")}</h2><p>{t("Mỗi dòng là một feedback: ")}<strong>fb</strong>{t(" là nội dung, ")}<strong>src</strong>{t(" là nguồn. Chọn file CSV UTF-8, tối đa 1 MB.")}</p></div><button className="feedback-import-close" aria-label={t("Đóng phần nhập CSV")} disabled={busy} onClick={onCancel}><X size={18} /></button></div>
    <div className="feedback-csv-body">
      <div className="feedback-csv-picker"><div><strong>{filename || t('File phản hồi khách hàng')}</strong><p>{t("CSV UTF-8 · Hai cột: fb (nội dung), src (nguồn).")}</p></div><div className="feedback-actions">
        <button className="dashboard-button" disabled={busy} onClick={() => downloadText(FEEDBACK_CSV_TEMPLATE, 'feedback-mau.csv', 'text/csv;charset=utf-8')}><Download size={16} />{t(" Tải CSV mẫu")}</button>
        <button className="dashboard-button" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={16} />{reading ? t('Đang đọc…') : t('Chọn file CSV')}</button>
      </div></div>
        <input ref={fileRef} type="file" hidden accept=".csv,text/csv" onChange={chooseFile} disabled={busy} />
      {rows.length > 0 && <>
        <p className="feedback-note" role="status">{filename} · {rows.length}{t(" feedback sẵn sàng nhập. Các phản hồi sẽ được thêm vào đầu danh sách.")}</p>
        <details open><summary>{t("Xem trước ")}{Math.min(rows.length, 10)} / {rows.length}{t(" feedback")}</summary><div className="feedback-csv-preview table-scroll"><table className="feedback-table"><thead><tr><th>{t("Nội dung (fb)")}</th><th>{t("Nguồn (src)")}</th></tr></thead><tbody>{rows.slice(0, 10).map((row, index) => <tr key={index}><td className="feedback-csv-message">{row.message}</td><td>{row.source}</td></tr>)}</tbody></table></div></details>
      </>}
      {error && <p className="feedback-error" role="alert">{t(error)}</p>}
      <div className="feedback-actions"><button className="dashboard-button primary" disabled={busy || !rows.length} onClick={submit}>{saving ? t('Đang nhập…') : t(`Nhập${rows.length ? ` ${rows.length}` : ''} feedback`)}</button><button className="dashboard-button" disabled={busy} onClick={onCancel}>{t("Đóng")}</button></div>
    </div>
  </section>;
}
