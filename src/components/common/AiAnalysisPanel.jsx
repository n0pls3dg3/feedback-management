import { useLanguage } from '../../context/LanguageContext.jsx';
import { useEffect, useRef, useState } from 'react';
import { BrainCircuit } from 'lucide-react';

export default function AiAnalysisPanel({ text, onApply, initialAnalysis = null, onAnalysis }) {
  const { t, locale } = useLanguage();
  const [status, setStatus] = useState(null), [statusError, setStatusError] = useState('');
  const [result, setResult] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(false);
  const controller = useRef(null), version = useRef(0);
  async function checkConnection() {
    try { const response = await fetch('/api/ai/status', { signal: AbortSignal.timeout(10000) }); if (!response.ok) throw Error('Không truy cập được API AI. Hãy chạy ứng dụng với backend cục bộ.'); const data = await response.json(); setStatus(data); setStatusError(''); }
    catch { setStatus(null); setStatusError('Chưa kết nối được dịch vụ AI của ứng dụng.'); }
  }
  useEffect(() => { checkConnection(); }, []);
  useEffect(() => { version.current++; controller.current?.abort(); setLoading(false); setError(''); setResult(initialAnalysis?.source_text === text ? initialAnalysis : null); return () => controller.current?.abort(); }, [text, initialAnalysis]);
  async function analyze() {
    const current = ++version.current;
    controller.current?.abort(); controller.current = new AbortController();
    const timeout = setTimeout(() => controller.current?.abort(), 65000);
    setLoading(true); setError(''); setResult(null);
    try {
      const response = await fetch('/api/ai/analyze', { method: 'POST', signal: controller.current.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || 'Không phân tích được phản hồi.');
      if (current !== version.current) return;
      const analysis = { ...data, source_text: text };
      setResult(analysis); onAnalysis?.(analysis);
    } catch (cause) { if (current === version.current) setError(cause.name === 'AbortError' ? 'Đã dừng yêu cầu hoặc quá thời gian chờ. Chưa có kết quả AI.' : cause.message); }
    finally { clearTimeout(timeout); if (current === version.current) setLoading(false); }
  }
  return <section className="ai-analysis-panel" aria-busy={loading}>
    <div className="ai-panel-heading"><h2><BrainCircuit size={18} />{t(" Kết quả phân tích")}</h2><span className="ai-connection-state">{status?.configured ? t('Groq đã cấu hình') : status ? t('Chưa có khóa kết nối') : t('Chưa kết nối')}</span></div>
    
    
    {statusError && <p role="status" className="feedback-error">{t(statusError)}</p>}
    <div className="ai-analysis-controls"><button type="button" className="dashboard-button primary" disabled={loading || !text.trim() || text.length > 8000 || !status?.configured} onClick={analyze}>{loading ? t('Đang phân tích…') : t('Phân tích feedback')}</button><button type="button" className="text-button" onClick={checkConnection} disabled={loading}>{t("Kiểm tra kết nối")}</button></div>
    {text.length > 8000 && <p className="feedback-error">{t("Tối đa 8.000 ký tự. Rút ngắn nội dung trước khi phân tích.")}</p>}
    <div className="ai-output" aria-live="polite">
      {loading ? <div className="ai-output-state" role="status"><h3>{t("Đang phân tích nội dung")}</h3><p>{t("Đang tách góp ý và kiểm tra câu trích.")}</p></div> : error ? <div className="ai-output-state ai-output-error" role="alert"><h3>{t("Chưa thể phân tích")}</h3><p>{t(error)}</p></div> : !result ? <div className="ai-output-state"><h3>{text.trim() ? t('Chưa có kết quả phân tích') : t('Chưa có nội dung')}</h3><p>{text.trim() ? t('Kiểm tra phản hồi bên cạnh, sau đó chọn Phân tích feedback.') : t('Nhập phản hồi để bắt đầu phân tích.')}</p></div> : <div className="ai-result">
        <div className="ai-result-summary"><p><strong>{result.predicted_stars ?? '—'} <span>/ 5</span></strong><span>{t("Điểm AI dự đoán")}</span></p><p><strong>{result.issues.length + (result.compliments?.length || 0)}</strong><span>{t("Góp ý được xác minh câu trích")}</span></p></div>
        <p className="ai-review-status">{result.needs_review ? t('Cần quản lý xem lại kết quả.') : t('Kết quả chờ nhân viên kiểm tra.')}{result.discarded_issues > 0 && t(` Đã loại ${result.discarded_issues} góp ý không hợp lệ.`)}</p>
        {result.issues.map((issue, index) => <article key={index} className="ai-issue"><h3><span>{index + 1}.</span> {t(issue.department)}</h3><blockquote>{issue.quote}</blockquote><p>{issue.action}</p>{onApply && <button type="button" className="text-button" onClick={() => onApply(issue, result)}>{t("Áp dụng nhóm vào bản nháp")}</button>}</article>)}
        {!!result.compliments?.length && <h3>{t('Điểm tích cực được ghi nhận')}</h3>}
        {result.compliments?.map((item, index) => <article key={`compliment-${index}`} className="ai-issue"><h3>{t(item.department)}</h3><blockquote>{item.quote}</blockquote><p>{item.action}</p></article>)}
        {!result.issues.length && <p>{t(result.compliments?.length ? 'Không ghi nhận góp ý tiêu cực.' : 'Không có góp ý tiêu cực được giữ lại.')}</p>}
        <details className="ai-run-details"><summary>{t("Thông tin lần phân tích")}</summary><p>{result.metadata.provider} · {result.metadata.model || t('Không gọi model')}<br />{new Date(result.metadata.analyzed_at).toLocaleString(locale, { timeZone: 'Asia/Ho_Chi_Minh' })}</p></details>
      </div>}
    </div>
  </section>;
}
