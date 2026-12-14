import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useRef, useState } from 'react';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { createFeedback } from '../../../utils/feedbackSystem.js';

const CHANNELS = ['Trực tiếp', 'Email', 'Hotline', 'Website / QR', 'Mạng xã hội', 'Nền tảng đánh giá'];

export default function FeedbackIntake({ onSave, onCancel }) {
  const { t, locale } = useLanguage();
  const [form, setForm] = useState({ channel: 'Trực tiếp', message: '', rating: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const messageInput = useRef(null);
  function update(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setError(''); setNotice('');
  }
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    const keepAdding = event.nativeEvent.submitter?.value === 'continue';
    try {
      const item = createFeedback(form);
      if (!await onSave(item, { keepAdding })) throw Error('Không lưu được feedback. Hãy kiểm tra bộ nhớ trình duyệt.');
      if (keepAdding) {
        setForm((previous) => ({ ...previous, message: '', rating: '' }));
        setError(''); setNotice('Đã lưu feedback.');
        messageInput.current?.focus();
      }
    } catch (cause) { setError(cause.message); setNotice(''); } finally { setSaving(false); }
  }

  return <div className="case-workspace intake-workspace">
    <button type="button" disabled={saving} className="text-button case-back" onClick={onCancel}><ArrowLeft size={16} />{t("Hộp thư feedback")}</button>
    <header className="case-heading"><h1>{t("Thêm feedback")}</h1></header>
    <form className="intake-form" onSubmit={submit}>
      <fieldset className="intake-grid" disabled={saving}>
        <section className="case-section intake-message">
          <div className="case-section-heading"><h2>{t("Nội dung phản hồi")}</h2><span className="intake-character-count">{form.message.length.toLocaleString(locale)}{t(" ký tự")}</span></div>
          <label className="feedback-field"><span>{t("Phản hồi khách hàng ")}<span className="case-required" aria-hidden="true">*</span></span><textarea ref={messageInput} rows={9} required maxLength={16000} placeholder={t("Nhập hoặc dán nguyên văn phản hồi của khách hàng…")} value={form.message} onChange={(event) => update('message', event.target.value)} /></label>
        </section>
        <section className="case-section intake-source">
          <h2>{t("Thông tin tiếp nhận")}</h2>
          <label className="feedback-field">{t("Kênh tiếp nhận")}<select value={form.channel} onChange={(event) => update('channel', event.target.value)}>{CHANNELS.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
          <label className="feedback-field">{t("Điểm khách hàng chấm")}<select value={form.rating} onChange={(event) => update('rating', event.target.value)}><option value="">{t("Chưa có điểm")}</option>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{t(value)} / 5</option>)}</select></label>
        </section>
      </fieldset>
      <footer className="case-footer intake-footer">
        <div className="case-footer-message">{error && <p className="feedback-error" role="alert">{t(error)}</p>}{notice && <p className="case-success" role="status"><Check size={16} />{t(notice)}</p>}</div>
        <div className="case-footer-actions"><button type="button" disabled={saving} className="dashboard-button" onClick={onCancel}>{t("Hủy")}</button><button type="submit" disabled={saving} name="intent" value="continue" className="dashboard-button"><Plus size={16} />{t("Lưu và thêm tiếp")}</button><button type="submit" disabled={saving} name="intent" value="open" className="dashboard-button primary">{saving ? t('Đang lưu…') : t('Lưu feedback')}</button></div>
      </footer>
    </form>
  </div>;
}
