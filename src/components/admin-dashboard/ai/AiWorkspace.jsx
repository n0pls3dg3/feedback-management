import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CircleAlert, Copy, KeyRound, Plus, RefreshCw, Square } from 'lucide-react';
import { SHARED_MODE } from '../../../utils/runtime.js';
import '../../../styles/ai-chat.css';

function responseText(result, t) {
  return [
    t(`Điểm trải nghiệm AI dự đoán: ${result.predicted_stars ?? t('Chưa xác định')}/5.`),
    result.issues.length ? t(`Mình nhận diện được ${result.issues.length} góp ý cần xử lý:`) : result.compliments?.length ? t('Không ghi nhận góp ý tiêu cực.') : t('Chưa xác định được góp ý tiêu cực có câu trích hợp lệ từ phản hồi này.'),
    ...result.issues.map((issue, index) => `${index + 1}. ${t(issue.department)}\n“${issue.quote}”\n${t('Đề xuất xử lý:')} ${issue.action}`),
    ...(result.compliments?.length ? [t('Điểm tích cực được ghi nhận'), ...result.compliments.map((item, index) => `${index + 1}. ${t(item.department)}\n“${item.quote}”\n${t('Đề xuất ghi nhận:')} ${item.action}`)] : []),
    result.needs_review ? t('Kết quả cần quản lý xem lại.') : t('Đề xuất cần nhân viên kiểm tra trước khi áp dụng.'),
  ].join('\n\n');
}

function AssistantResponse({ result }) {
  const { t } = useLanguage();
  return <div className="chat-response">
    <p>{result.issues.length ? <>{t("Có ")}<strong>{result.issues.length}{t(" góp ý cần xử lý")}</strong>{t(" trong phản hồi này.")}</> : result.compliments?.length ? t('Không ghi nhận góp ý tiêu cực.') : t('Chưa tìm thấy góp ý tiêu cực có câu trích hợp lệ. Bạn có thể gửi phản hồi có thêm chi tiết để phân tích lại.')}</p>
    {result.needs_review && <p className="chat-review-notice"><CircleAlert size={16} />{t("Cần quản lý xem lại kết quả trước khi phân công.")}</p>}
    {result.issues.map((issue, index) => <section className="chat-issue" key={`${issue.department}-${index}`}>
      <h3><span>{index + 1}.</span>{t(issue.department)}</h3>
      <blockquote>“{issue.quote}”</blockquote>
      <p><strong>{t("Đề xuất xử lý:")}</strong> {issue.action}</p>
    </section>)}
    {!!result.compliments?.length && <h3>{t('Điểm tích cực được ghi nhận')}</h3>}
    {result.compliments?.map((item, index) => <section className="chat-issue" key={`compliment-${item.department}-${index}`}>
      <h3><span>{index + 1}.</span>{t(item.department)}</h3>
      <blockquote>“{item.quote}”</blockquote>
      <p><strong>{t('Đề xuất ghi nhận:')}</strong> {item.action}</p>
    </section>)}

  </div>;
}

export default function AiWorkspace() {
  const { t, locale } = useLanguage();
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState([]);
  const [connection, setConnection] = useState('checking');
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [keyError, setKeyError] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  const [copied, setCopied] = useState(null);
  const [copyError, setCopyError] = useState('');
  const [showScroll, setShowScroll] = useState(false);
  const request = useRef(null);
  const connectionRequest = useRef(null);
  const transcript = useRef(null);
  const input = useRef(null);
  const copyTimer = useRef(null);
  const previousTurnCount = useRef(0);
  const loading = turns.some((turn) => turn.status === 'loading');
  const tooLong = draft.length > 8000;

  async function checkConnection() {
    connectionRequest.current?.abort();
    const controller = new AbortController();
    connectionRequest.current = controller;
    setConnection('checking');
    try {
      const response = await fetch('/api/ai/status', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) });
      if (!response.ok) throw Error('unavailable');
      const data = await response.json();
      if (!controller.signal.aborted) setConnection(data.configured ? 'ready' : 'unconfigured');
    } catch { if (!controller.signal.aborted) setConnection('offline'); }
  }

  async function saveKey(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const key = new FormData(form).get('key').trim();
    setSavingKey(true);
    setKeyError('');
    setKeySaved(false);
    try {
      const response = await fetch('/api/ai/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok) {
        setKeyError(data.message || 'Không lưu được khóa Groq.');
        return;
      }
      form.reset();
      setShowKeyForm(false);
      setKeySaved(true);
      await checkConnection();
    } catch {
      setKeyError('Không xác nhận được khóa đã lưu. Hãy kiểm tra kết nối và thử lại.');
    } finally {
      setSavingKey(false);
    }
  }

  useEffect(() => {
    checkConnection();
    return () => { request.current?.abort(); connectionRequest.current?.abort(); clearTimeout(copyTimer.current); };
  }, []);

  useEffect(() => {
    function resizeInput() {
      const field = input.current;
      if (field) { field.style.height = 'auto'; field.style.height = `${Math.min(field.scrollHeight, 96)}px`; }
    }
    resizeInput();
    window.addEventListener('resize', resizeInput);
    return () => window.removeEventListener('resize', resizeInput);
  }, [draft]);

  useEffect(() => {
    const area = transcript.current;
    if (!area) return;
    if (turns.length !== previousTurnCount.current) {
      const lastTurn = area.lastElementChild?.lastElementChild;
      area.scrollTop = turns.length && lastTurn ? area.scrollTop + lastTurn.getBoundingClientRect().top - area.getBoundingClientRect().top - 16 : 0;
      previousTurnCount.current = turns.length;
    }
    setShowScroll(area.scrollHeight - area.scrollTop - area.clientHeight > 120);
  }, [turns]);

  useEffect(() => {
    const area = transcript.current;
    if (!area) return;
    const observer = new ResizeObserver(() => setShowScroll(area.scrollHeight - area.scrollTop - area.clientHeight > 120));
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  async function analyze(text, retryId) {
    if (request.current || !text.trim() || text.length > 8000 || connection !== 'ready') return;
    const id = retryId || crypto.randomUUID();
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 65000);
    if (retryId) setTurns((items) => items.map((turn) => turn.id === id ? { ...turn, status: 'loading', error: '' } : turn));
    else { setTurns((items) => [...items, { id, text: text.trim(), status: 'loading' }]); setDraft(''); input.current?.focus(); }
    try {
      const response = await fetch('/api/ai/analyze', { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.trim() }) });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || 'Chưa thể phân tích phản hồi. Vui lòng thử lại.');
      if (request.current !== controller || controller.signal.aborted) return;
      setTurns((items) => items.map((turn) => turn.id === id ? { ...turn, status: 'done', result: data } : turn));
    } catch (cause) {
      if (request.current === controller) setTurns((items) => items.map((turn) => turn.id === id ? { ...turn, status: 'error', error: cause.name === 'AbortError' ? 'AI chưa phản hồi trong thời gian chờ. Bạn có thể thử lại.' : cause.message } : turn));
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) request.current = null;
    }
  }

  function stop() {
    request.current?.abort(); request.current = null;
    setTurns((items) => items.map((turn) => turn.status === 'loading' ? { ...turn, status: 'stopped' } : turn));
    input.current?.focus();
  }

  function newChat() {
    stop(); setTurns([]); setDraft(''); setCopied(null); setCopyError(''); input.current?.focus();
  }

  async function copyResponse(turn) {
    try {
      await navigator.clipboard.writeText(responseText(turn.result, t));
      setCopied(turn.id); setCopyError(''); clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(null), 2000);
    } catch { setCopyError('Chưa thể sao chép tự động. Bạn có thể chọn nội dung trả lời để sao chép.'); }
  }

  function submit(event) { event.preventDefault(); analyze(draft); }

  return <div className="ai-chat-workspace">
    <h1 className="sr-only">{t("Phân tích feedback")}</h1>
    <div className="chat-controls">
      <button type="button" className="chat-new-button" disabled={!turns.length && !draft} onClick={newChat}><Plus size={16} />{t("Chat mới")}</button>
      {!SHARED_MODE && <button type="button" className="chat-new-button" aria-expanded={showKeyForm} aria-controls="groq-key-form" disabled={savingKey} onClick={() => { setShowKeyForm(!showKeyForm); setKeyError(''); setKeySaved(false); }}><KeyRound size={16} />{t("Cấu hình Groq")}</button>}
    </div>
    {!SHARED_MODE && <div id="groq-key-form" hidden={!showKeyForm}>
      {showKeyForm && <form className="chat-key-form" onSubmit={saveKey}>
        <label htmlFor="groq-key">Groq API key</label>
        <div className="chat-key-fields">
          <input id="groq-key" name="key" type="password" placeholder="gsk_…" autoComplete="off" spellCheck={false} maxLength={164} required disabled={savingKey} />
          <button type="submit" className="chat-send-button" disabled={savingKey}>{savingKey ? t('Đang lưu…') : t('Lưu khóa')}</button>
        </div>
        {keyError && <p className="is-error" role="alert">{t(keyError)}</p>}
      </form>}
    </div>}
    {keySaved && <p className="chat-key-saved" role="status">{t("Đã lưu khóa Groq.")}</p>}
    <div className="chat-body">
    <div className={`chat-conversation ${!turns.length ? 'is-intro' : ''}`}>
    {!turns.length && <h2 className="chat-intro-title">{t("Bạn muốn phân tích phản hồi nào?")}</h2>}
    <div ref={transcript} hidden={!turns.length} className={`chat-transcript ${turns.length ? 'has-messages' : ''}`} onScroll={(event) => { const area = event.currentTarget; setShowScroll(area.scrollHeight - area.scrollTop - area.clientHeight > 120); }}>
      <div className="chat-message-list" role="log" aria-label={t("Hội thoại phân tích feedback")} aria-live="polite" aria-relevant="additions text">
        {turns.map((turn) => <div className="chat-turn" id={`chat-turn-${turn.id}`} tabIndex={-1} key={turn.id}>
          <article className="chat-user-message" aria-label={t("Feedback của bạn")}><div className="chat-user-label">{t("Bạn")}</div><p>{turn.text}</p></article>
          <article className="chat-assistant-message" aria-label={t("Phản hồi của trợ lý AI")} aria-busy={turn.status === 'loading'}>
            <div className="chat-assistant-content"><div className="chat-assistant-label">{t("Trợ lý AI")}</div>
              {turn.status === 'loading' ? <div className="chat-thinking" role="status"><span aria-hidden="true"><i /><i /><i /></span>{t("Đang phân tích phản hồi…")}</div> : turn.status === 'done' ? <><AssistantResponse result={turn.result} /><div className="chat-response-actions"><button type="button" onClick={() => copyResponse(turn)}>{copied === turn.id ? <Check size={16} /> : <Copy size={16} />}{copied === turn.id ? t('Đã sao chép') : t('Sao chép kết quả')}</button></div></> : <div className={`chat-response-state ${turn.status === 'error' ? 'is-error' : ''}`}><p role={turn.status === 'error' ? 'alert' : 'status'}>{turn.status === 'stopped' ? t('Đã dừng phân tích. Bạn có thể thử lại khi sẵn sàng.') : turn.error}</p><button type="button" disabled={loading || connection !== 'ready'} onClick={() => analyze(turn.text, turn.id)}><RefreshCw size={16} />{t("Thử lại")}</button></div>}
            </div>
          </article>
        </div>)}
      </div>
    </div>

    <div className="chat-compose-area">
      {showScroll && <button type="button" className="chat-scroll-button" aria-label={t("Đến tin nhắn mới nhất")} onClick={() => { transcript.current.scrollTop = transcript.current.scrollHeight; setShowScroll(false); }}><ArrowDown size={16} />{t("Tin nhắn mới nhất")}</button>}
      {connection !== 'ready' && <div className="chat-connection-notice" role="status"><span>{connection === 'checking' ? t('Đang kiểm tra kết nối AI…') : connection === 'unconfigured' ? (SHARED_MODE ? t('Cần cấu hình khóa Groq phía server để bắt đầu phân tích.') : t('Mở Cấu hình Groq để thêm khóa và bắt đầu phân tích.')) : t('Chưa kết nối được dịch vụ AI. Hãy kiểm tra backend của ứng dụng.')}</span>{connection !== 'checking' && <button type="button" onClick={checkConnection}><RefreshCw size={16} />{t("Kết nối lại")}</button>}</div>}
      <form className={`chat-composer ${tooLong ? 'has-error' : ''}`} onSubmit={submit}>
        <label className="sr-only" htmlFor="feedback-chat-input">{turns.length ? t('Feedback tiếp theo') : t('Feedback cần phân tích')}</label>
        <textarea id="feedback-chat-input" ref={input} rows={1} placeholder={turns.length ? t('Nhập feedback…') : t('Nhập phản hồi khách hàng…')} value={draft} aria-invalid={tooLong} aria-describedby={tooLong ? 'chat-input-error' : undefined} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(event); } }} />
        <div className="chat-composer-toolbar"><div className="chat-send-tools">{draft.length >= 7500 && <span className={tooLong ? 'chat-count is-error' : 'chat-count'}>{draft.length.toLocaleString(locale)} / 8.000</span>}{loading ? <button type="button" className="chat-send-button" aria-label={t("Dừng phân tích")} onClick={stop}><Square size={16} />{t("Dừng")}</button> : <button type="submit" className="chat-send-button" aria-label={t("Gửi feedback")} disabled={!draft.trim() || tooLong || connection !== 'ready'}>{t("Gửi")}<ArrowUp size={16} /></button>}</div></div>
      </form>
      {tooLong && <p id="chat-input-error" className="chat-input-error" role="alert">{t("Tối đa 8.000 ký tự.")}</p>}
      {copyError && <p role="status" className="chat-copy-error">{t(copyError)}</p>}
    </div>
    </div>
    </div>
  </div>;
}
