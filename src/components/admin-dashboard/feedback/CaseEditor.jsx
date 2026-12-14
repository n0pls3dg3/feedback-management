import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Download, Plus, Sparkles } from 'lucide-react';
import { AI_DEPARTMENTS, categoryForDepartment } from '../../../utils/aiAnalysis.js';
import { useAuth } from '../../../context/AuthContext';
import { DEMO_ACCOUNTS } from '../../../data/demoAccounts.js';
import { CATEGORIES, PRIORITIES, STAGES, caseCategories, caseStage, closePositiveFeedback, feedbackCsv, isPurePositiveFeedback, isValidCustomerPhone, normalizeCustomerPhone, suggestFeedback, validateCase } from '../../../utils/feedbackSystem.js';
import { SHARED_MODE } from '../../../utils/runtime.js';
import { downloadText } from '../../../utils/localStore.js';

const EMPTY = { stage: STAGES[0], checked: false, reviewNote: '', owner: '', due: '', assignmentNote: '', accepted: false, action: '', outcome: '', evaluation: '', evaluationSource: '', customerEvidence: '', benchmark: '', improvementNeeded: true, improvement: '', improvementOwner: '', improvementDue: '', criteria: '', evidence: '', playbook: '', verified: false, consent: false, customerPhone: '', preference: '', caseToken: '', repeatTransaction: '' };
const ASSIGNMENT_DAYS = { 'Khẩn cấp': 0, 'Cao': 1, 'Thông thường': 3 };
const dateLabel = (value) => value ? value.split('-').reverse().join('/') : 'Chưa đặt hạn';
const timeLabel = (value) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

function departmentTasks(issues) {
  const tasks = new Map();
  for (const { department, action } of issues) {
    if (!AI_DEPARTMENTS.includes(department) || !action?.trim()) continue;
    const actions = tasks.get(department) || new Set();
    actions.add(action.trim());
    tasks.set(department, actions);
  }
  return Object.fromEntries([...tasks].map(([department, actions]) => [department, [...actions].join('\n')]));
}

function ReportItem({ label, value }) {
  const { t } = useLanguage();
  return <div><dt>{t(label)}</dt><dd>{value || t('Chưa ghi nhận')}</dd></div>;
}

export default function CaseEditor({ feedback, saved, onSave, onBack, onAutoClosed }) {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const suggestion = suggestFeedback(feedback.message);
  const [initialForm] = useState(() => {
    const initial = { ...EMPTY, ...suggestion, ...saved };
    const issues = saved?.aiAnalysis?.issues || [];
    const originalNote = issues.map(({ department, action }) => `${department}: ${action}`).join('\n');
    if (!initial.departmentTasks && originalNote && initial.assignmentNote === originalNote) {
      initial.departmentTasks = departmentTasks(issues);
      initial.assignmentNote = '';
    }
    return initial;
  });
  const [form, setForm] = useState(initialForm);
  const [panel, setPanel] = useState('overview');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [generatingAssignment, setGeneratingAssignment] = useState(false);
  const [assignmentDraft, setAssignmentDraft] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  const [analysisReady, setAnalysisReady] = useState(false);
  const errorArea = useRef(null);
  const history = saved?.history || [];
  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm);
  const savedStage = caseStage(saved);
  const nextStage = caseStage(assignmentDraft ? { ...form, checked: true } : form);
  const stageIndex = STAGES.indexOf(savedStage);
  const progressStages = saved?.closureReason === 'positive_feedback' ? ['Tiếp nhận feedback', 'Phản hồi tích cực', 'Đã khép lại'] : STAGES;
  const progressIndex = saved?.closureReason === 'positive_feedback' ? 2 : stageIndex;
  const acceptanceIndex = STAGES.indexOf('Chờ nhận việc');
  const canAccept = stageIndex >= acceptanceIndex && saved?.owner === form.owner && form.owner === currentUser.full_name;
  const canDraftAssignment = ['admin', 'coordinator'].includes(currentUser.username)
    && stageIndex <= acceptanceIndex && !form.accepted && !saved?.accepted;
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const overdue = form.due && form.due < today && savedStage !== 'Đã khép lại';
  const categories = caseCategories(form);
  const tasksByDepartment = Object.entries(form.departmentTasks || {});
  const update = (key, value) => {
    setError('');
    setForm((old) => ({ ...old, [key]: value, ...(key === 'owner' ? { accepted: false } : {}), ...(key === 'consent' && !value ? { customerPhone: '', preference: '' } : {}), ...(key === 'evaluationSource' ? { benchmark: '', customerEvidence: '' } : {}) }));
  };
  useEffect(() => { if (error) errorArea.current?.focus(); }, [error]);
  const field = (label, key, multiline = false, type = 'text') => <label className="feedback-field">{t(label)}{multiline ? <textarea rows={3} value={form[key]} onChange={(event) => update(key, event.target.value)} /> : <input type={type} value={form[key]} onChange={(event) => update(key, event.target.value)} />}</label>;
  const check = (label, key, disabled = false) => <label className="feedback-check"><input type="checkbox" checked={form[key]} disabled={disabled} onChange={(event) => update(key, event.target.checked)} />{t(label)}</label>;
  const select = (label, key, options) => <label className="feedback-field">{t(label)}<select value={form[key]} onChange={(event) => update(key, event.target.value)}>{options.map((value) => <option key={value} value={value}>{t(value) || t('Chưa phân công')}</option>)}</select></label>;

  function toggleCategory(category) {
    const selected = categories.filter((name) => name !== 'Chưa xác định');
    const next = selected.includes(category) ? selected.filter((name) => name !== category) : [...selected, category];
    const groups = next.length ? next : ['Chưa xác định'];
    setError('');
    setForm((old) => ({ ...old, category: groups[0], categories: groups, checked: false }));
  }

  async function analyzeCase() {
    setAssignmentError('');
    setGeneratingAssignment(true);
    try {
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(65000),
        body: JSON.stringify({ text: feedback.message, ...(SHARED_MODE ? { feedbackId: feedback.id, version: feedback._baseVersion, draft: { ...form, history: undefined } } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || 'Chưa thể phân tích feedback.');
      const analysis = { ...data, source_text: feedback.message };
      if (data.auto_closed) { await onAutoClosed(); return; }
      if (!SHARED_MODE && isPurePositiveFeedback(analysis)) {
        const record = closePositiveFeedback(form, analysis);
        validateCase(record);
        if (await onSave({ ...record, updatedBy: currentUser.full_name, updatedAt: record.closedAt })) onBack();
        return;
      }
      const { issues } = analysis;
      const compliments = analysis.compliments || [];
      const findings = [...issues, ...compliments];
      if (!findings.length) {
        setAssignmentError('AI chưa tìm thấy góp ý cụ thể để điền. Bạn có thể bổ sung và phân loại thủ công.');
        return;
      }
      const departments = new Set(issues.map((issue) => issue.department));
      const urgent = departments.has('An toàn / bảo mật');
      const lead = issues.find((issue) => issue.department === 'An toàn / bảo mật') || findings[0];
      const priority = urgent ? 'Khẩn cấp' : form.priority;
      const suggestedGroups = [...new Set([lead, ...findings].map((issue) => categoryForDepartment(issue.department)))];
      const knownGroups = suggestedGroups.filter((name) => name !== 'Chưa xác định');
      const groups = knownGroups.length ? knownGroups : ['Chưa xác định'];
      const draft = {
        category: groups[0],
        categories: groups,
        summary: [...new Set(findings.map((issue) => issue.quote))].join('\n'),
        priority,
        checked: false,
        aiAnalysis: analysis,
        closureReason: undefined,
        closedAt: undefined,
        departmentTasks: { ...departmentTasks(issues), ...form.departmentTasks },
      };
      if (canDraftAssignment && issues.length) {
        const coordinatorNeeded = departments.size > 1 || analysis.needs_review || departments.has('Quản lý');
        const assignee = DEMO_ACCOUNTS.find((user) => user.username === (coordinatorNeeded ? 'coordinator' : 'staff'));
        const deadline = new Date(`${today}T00:00:00Z`);
        deadline.setUTCDate(deadline.getUTCDate() + ASSIGNMENT_DAYS[priority]);
        Object.assign(draft, {
          owner: assignee.full_name,
          due: deadline.toISOString().slice(0, 10),
          accepted: false,
        });
        setAssignmentDraft(true);
      } else if (!issues.length) {
        setAssignmentDraft(false);
      }
      setForm((old) => ({ ...old, ...draft }));
      setError('');
      setAnalysisReady(true);
    } catch (cause) {
      setAssignmentError(cause.name === 'TimeoutError' ? 'AI chưa phản hồi trong thời gian chờ. Bạn có thể thử lại.' : cause.message);
    } finally {
      setGeneratingAssignment(false);
    }
  }

  async function submit(event, accept = false) {
    event.preventDefault();
    if (saving || generatingAssignment) return;
    setSaving(true);
    try {
      const next = { ...form, customerPhone: normalizeCustomerPhone(form.customerPhone), checked: assignmentDraft || form.checked, accepted: accept || form.accepted };
      next.stage = caseStage(next);
      if (assignmentDraft) validateCase({ ...next, stage: 'Chờ nhận việc' });
      if (form.departmentTasks) {
        next.departmentTasks = Object.fromEntries(tasksByDepartment
          .map(([department, tasks]) => [department, tasks.trim()])
          .filter(([, tasks]) => tasks));
      }
      validateCase(next);
      if (next.accepted && (!saved?.accepted || saved.owner !== next.owner) && next.owner !== currentUser.full_name) throw Error('Người được giao cần đăng nhập tài khoản của mình để xác nhận nhận việc.');
      if (await onSave({ ...next, updatedBy: currentUser.full_name, updatedAt: new Date().toISOString() })) onBack();
      else setError('Không lưu được dữ liệu. Bộ nhớ trình duyệt bị chặn hoặc đã đầy.');
    } catch (cause) {
      setPanel(/Cải tiến|kiểm chứng|playbook|sở thích|điện thoại|đồng ý|mã case|giao dịch quay lại/i.test(cause.message) ? 'improvement' : 'handling');
      setError(cause.message);
    } finally { setSaving(false); }
  }

  return <div className="case-workspace">
    <button type="button" disabled={saving} className="text-button case-back" onClick={onBack}><ArrowLeft size={16} />{t("Hộp thư feedback")}</button>
    <header className="case-heading">
      <div><div className="case-heading-title"><h1>{t("Chi tiết feedback")}</h1><span className="case-status" data-closed={savedStage === 'Đã khép lại'}>{t(savedStage)}</span></div><p><span className="case-reference" title={feedback.id}>{feedback.id.slice(0, 15)}</span></p></div>
      <button type="button" className="dashboard-button" disabled={dirty || saving} title={dirty ? t('Lưu hồ sơ trước khi xuất CSV.') : undefined} onClick={() => downloadText(feedbackCsv([feedback], saved ? { [feedback.id]: saved } : {}), `${feedback.id}-report.csv`, 'text/csv;charset=utf-8')}><Download size={16} />{t("Xuất CSV")}</button>
    </header>
    {saved?.closureReason === 'positive_feedback' && <p className="case-analysis-hint">{t('Hồ sơ đã tự đóng vì phản hồi thuần tích cực, không có góp ý cần xử lý.')}</p>}
    <dl className="case-facts">
      <div><dt>{t("Người phụ trách")}</dt><dd>{t(form.owner) || t('Chưa phân công')}</dd></div>
      <div><dt>{t("Hạn xử lý")}</dt><dd className={overdue ? 'feedback-critical' : ''}>{t(dateLabel(form.due))}{overdue && <span>{t(" · Quá hạn")}</span>}</dd></div>
      <div><dt>{t("Mức ưu tiên")}</dt><dd className="case-priority" data-priority={form.priority}>{t(form.priority)}</dd></div>
      <div><dt>{form.checked ? t('Phân loại đã kiểm tra') : t('Gợi ý phân loại')}</dt><dd>{categories.map(t).join(' · ')}</dd></div>
    </dl>
    <ol className="case-progress" aria-label={t("Tiến độ hồ sơ")}>{progressStages.map((stage, index) => <li key={stage} data-current={index === progressIndex} data-passed={index < progressIndex} aria-current={index === progressIndex ? 'step' : undefined}><span>{index < progressIndex ? <Check size={14} /> : index + 1}</span>{t(stage)}</li>)}</ol>
    <nav className="case-tabs" aria-label={t("Nội dung hồ sơ")}>{[['overview', 'Tổng quan'], ['handling', 'Xử lý'], ['improvement', 'Cải tiến'], ['history', `Lịch sử (${history.length})`]].map(([id, label]) => <button key={id} type="button" disabled={saving} aria-pressed={panel === id} onClick={() => setPanel(id)}>{t(label)}</button>)}</nav>
    <div className="case-columns">
      <aside className="case-source">
        <h2>{t("Phản hồi gốc")}</h2>
        <div className="case-source-meta"><span>{feedback.source || t(feedback.channel)}</span><time dateTime={feedback.receivedAt}>{timeLabel(feedback.receivedAt)}</time></div>
        <blockquote tabIndex={0}>{feedback.message}</blockquote>
        <dl><ReportItem label={t("Điểm khách hàng chấm")} value={feedback.rating == null ? t('Chưa có điểm') : `${feedback.rating} / 5`} /></dl>
      </aside>
      <div className="case-content">
        <div hidden={panel !== 'overview'} className="case-panel">
          {savedStage === 'Chờ nhận việc' && <section className="case-section">
            <div className="case-section-heading">
              <h2>{t("Chờ ")}{t(saved.owner)}{t(" nhận việc")}</h2>
              {canAccept && !dirty && <button type="button" className="dashboard-button primary" disabled={saving} onClick={(event) => submit(event, true)}>
                <Check size={16} />{saving ? t('Đang lưu…') : t('Nhận việc')}
              </button>}
            </div>
            <p className="case-analysis-hint">{canAccept ? t('Xác nhận nhận việc để bắt đầu xử lý hồ sơ.') : t('Hồ sơ sẽ chuyển bước khi người được giao xác nhận nhận việc.')}</p>
          </section>}
          <section className="case-section"><div className="case-section-heading"><h2>{t("Kết quả xử lý")}</h2><button type="button" className="text-button" onClick={() => setPanel('handling')}>{t("Cập nhật")}<ArrowRight size={16} /></button></div>
            {form.action || form.outcome || form.checked ? <dl className="case-report"><ReportItem label={t("Tóm tắt đã kiểm tra")} value={form.checked ? form.summary : ''} /><ReportItem label={t("Hành động đã thực hiện")} value={form.action} /><ReportItem label={t("Kết quả và việc tiếp nối")} value={form.outcome} /></dl> : <div className="case-empty"><p>{t("Chưa có kết quả xử lý.")}</p><button type="button" className="dashboard-button" onClick={() => setPanel('handling')}>{t("Bắt đầu xử lý")}<ArrowRight size={16} /></button></div>}
          </section>
          {form.reviewNote && <section className="case-section"><h2>{t("Nội dung người duyệt bổ sung")}</h2><p className="case-assignment-note">{form.reviewNote}</p></section>}
          {tasksByDepartment.some(([, tasks]) => tasks.trim()) && <section className="case-section">
            <h2>{t("Việc theo phòng ban")}</h2>
            {tasksByDepartment.filter(([, tasks]) => tasks.trim()).map(([department, tasks]) => (
              <div className="case-department-task" key={department}>
                <strong>{t(department)}</strong>
                <p className="case-assignment-note">{tasks}</p>
              </div>
            ))}
          </section>}
          {form.assignmentNote && <section className="case-section"><h2>{t("Ghi chú phân công")}</h2><p className="case-assignment-note">{form.assignmentNote}</p></section>}
          <section className="case-section"><h2>{t("Đánh giá kết quả")}</h2><dl className="case-report"><ReportItem label={t("Nguồn đánh giá")} value={t(({ internal: 'Rà soát nội bộ', customer: 'Khách đánh giá sau xử lý' })[form.evaluationSource])} /><ReportItem label={t("Nội dung đánh giá")} value={form.evaluation} />{form.evaluationSource === 'customer' && <><ReportItem label={t("Bằng chứng khách đánh giá")} value={form.customerEvidence} /><ReportItem label={t("Điểm sau xử lý")} value={form.benchmark === '' ? t('Chưa có điểm') : `${form.benchmark} / 5`} /></>}</dl></section>
          {form.consent && (form.customerPhone || form.preference) && <section className="case-section"><h2>{t('Cá nhân hóa khách hàng')}</h2><dl className="case-report"><ReportItem label={t('Số điện thoại khách hàng')} value={form.customerPhone} /><ReportItem label={t('Sở thích khách hàng')} value={form.preference} /></dl></section>}
          <section className="case-section"><div className="case-section-heading"><h2>{t("Kế hoạch cải tiến")}</h2><button type="button" className="text-button" onClick={() => setPanel('improvement')}>{t("Cập nhật")}<ArrowRight size={16} /></button></div>{form.improvement ? <dl className="case-report"><ReportItem label={t("Hành động cải tiến")} value={form.improvement} /><ReportItem label={t("Phụ trách / thời hạn")} value={`${form.improvementOwner || 'Chưa phân công'} · ${dateLabel(form.improvementDue)}`} /><ReportItem label={t("Kiểm chứng")} value={form.verified ? t('Đã kiểm chứng hiệu quả') : t('Chưa kiểm chứng')} /><ReportItem label={t("Bằng chứng hiệu quả")} value={form.evidence} /><ReportItem label={t("Cập nhật playbook")} value={form.playbook} /></dl> : <p className="case-empty-text">{form.improvementNeeded ? t('Chưa có kế hoạch cải tiến.') : t('Không yêu cầu cải tiến.')}</p>}</section>
        </div>
        <form id="case-update-form" className="case-update-form" onSubmit={submit}><fieldset disabled={saving || generatingAssignment} className="case-update-fields">
          <div hidden={panel !== 'handling'} className="case-panel">
            <section className="case-section">
              <div className="case-section-heading">
                <h2>{t("Kiểm tra và phân loại")}</h2>
                <button className="dashboard-button" type="button" disabled={feedback.message.length > 8000} onClick={analyzeCase}>
                  <Sparkles size={16} />{generatingAssignment ? t('Đang phân tích…') : t('AI phân tích')}
                </button>
              </div>
              {feedback.message.length > 8000 && <p className="case-analysis-hint">{t("AI hỗ trợ phản hồi tối đa 8.000 ký tự.")}</p>}
              {assignmentError && <p role="alert" className="feedback-error">{t(assignmentError)}</p>}
              {analysisReady && <p role="status" className="case-analysis-hint">{!form.aiAnalysis?.issues.length && form.aiAnalysis?.compliments?.length ? t('AI đã ghi nhận lời khen và điền các nhóm phản hồi tương ứng. Hãy kiểm tra trước khi lưu.') : assignmentDraft ? t('Xem lại phân loại và phân công bên dưới. Nút Xác nhận phân công sẽ xác nhận cả hai và chuyển hồ sơ sang Chờ nhận việc.') : t('AI đã điền phân loại và gợi ý việc theo phòng ban. Hãy kiểm tra trước khi lưu.')}</p>}
              {field('Tóm tắt phản hồi', 'summary', true)}
              <div className="feedback-form-grid">
                <fieldset className="case-category-picker">
                  <legend>{t("Nhóm phản hồi · Chọn nhiều nhóm")}</legend>
                  {CATEGORIES.filter((name) => name !== 'Chưa xác định').map((name) => (
                    <label key={name} className="feedback-check">
                      <input type="checkbox" checked={categories.includes(name)} onChange={() => toggleCategory(name)} />
                      {t(name)}
                    </label>
                  ))}
                </fieldset>
                {select('Mức ưu tiên', 'priority', PRIORITIES)}
              </div>
              <details className="case-review-note" open={form.reviewNote ? true : undefined}>
                <summary><Plus size={16} aria-hidden="true" />{t("Bổ sung nội dung")}</summary>
                {field('Nội dung người duyệt bổ sung', 'reviewNote', true)}
              </details>
              {check('Đã đọc phản hồi và kiểm tra phân loại', 'checked')}
            </section>
            <section className="case-section">
              <div className="case-section-heading">
                <h2>{t("Phân công xử lý")}</h2>
                <button className="text-button" type="button" onClick={() => update('owner', currentUser.full_name)}>{t("Giao cho tôi")}</button>
              </div>
              <div className="feedback-form-grid">
                {select('Người phụ trách', 'owner', ['', ...new Set([...DEMO_ACCOUNTS.map((user) => user.full_name), ...(form.owner ? [form.owner] : [])])])}
                {field('Hạn xử lý', 'due', false, 'date')}
              </div>
              {tasksByDepartment.length > 0 && <div className="case-department-tasks">
                <h3>{t("Việc theo phòng ban")}</h3>
                {tasksByDepartment.map(([department, tasks]) => (
                  <label className="feedback-field case-department-task" key={department}>
                    {t(department)}
                    <textarea rows={3} value={tasks} onChange={(event) => update('departmentTasks', { ...form.departmentTasks, [department]: event.target.value })} />
                  </label>
                ))}
              </div>}
              {field('Ghi chú phối hợp chung', 'assignmentNote', true)}
              {check('Người được giao đã xác nhận nhận việc', 'accepted', assignmentDraft || !canAccept)}
              {savedStage === 'Chờ nhận việc' && canAccept && !dirty && <button type="button" className="dashboard-button primary" disabled={saving} onClick={(event) => submit(event, true)}>
                <Check size={16} />{saving ? t('Đang lưu…') : t('Nhận việc')}
              </button>}
              {!form.accepted && !canAccept && <p className="case-analysis-hint">{t("Sau khi lưu phân công, người phụ trách đăng nhập để xác nhận nhận việc.")}</p>}
            </section>
            <section className="case-section"><h2>{t("Phản hồi và giải quyết")}</h2>{field('Hành động / phản hồi đã thực hiện', 'action', true)}{field('Kết quả và việc cần tiếp nối', 'outcome', true)}</section>
            <section className="case-section"><h2>{t("Đánh giá kết quả")}</h2><label className="feedback-field">{t("Nguồn đánh giá")}<select value={form.evaluationSource} onChange={(event) => update('evaluationSource', event.target.value)}><option value="">{t("Chưa có đánh giá")}</option><option value="internal">{t("Rà soát nội bộ")}</option><option value="customer">{t("Khách đánh giá sau xử lý")}</option></select></label>{field('Nội dung đánh giá', 'evaluation', true)}{form.evaluationSource === 'customer' && <div className="feedback-form-grid">{field('Bằng chứng khách đánh giá', 'customerEvidence')}{field('Điểm sau xử lý 1–5 (tùy chọn)', 'benchmark', false, 'number')}</div>}</section>
          </div>
          <div hidden={panel !== 'improvement'} className="case-panel">
            <section className="case-section"><h2>{t("Cải tiến và playbook")}</h2>{check('Cần hành động cải tiến', 'improvementNeeded')}{form.improvementNeeded && <>{field('Hành động cải tiến', 'improvement', true)}<div className="feedback-form-grid">{field('Người phụ trách cải tiến', 'improvementOwner')}{field('Hạn cải tiến', 'improvementDue', false, 'date')}</div>{field('Tiêu chí kiểm chứng', 'criteria', true)}{field('Bằng chứng hiệu quả', 'evidence', true)}{field('Cập nhật playbook', 'playbook', true)}{check('Đã kiểm chứng hiệu quả theo tiêu chí', 'verified')}</>}</section>
            <section className="case-section">
              <h2>{t('Cá nhân hóa và quay lại')}</h2>
              <label className="feedback-field">{t('Số điện thoại khách hàng')}
                <input type="tel" inputMode="tel" autoComplete="tel" maxLength={32} placeholder={t('VD: 0912 345 678 hoặc +84 912 345 678')} value={form.customerPhone} onChange={(event) => update('customerPhone', event.target.value)} required={panel === 'improvement' && Boolean(form.preference?.trim())} aria-describedby="customer-phone-hint" />
              </label>
              <p id="customer-phone-hint" className="case-analysis-hint">{t('Nhập số điện thoại khách hàng trước khi ghi nhận sở thích phục vụ.')}</p>
              {check('Khách đồng ý lưu số điện thoại và sở thích phục vụ', 'consent')}
              {form.consent && <label className="feedback-field">{t('Sở thích khách tự nguyện chia sẻ')}
                <textarea rows={3} placeholder={t('VD: Thích matcha ít đường, dùng sữa hạt…')} value={form.preference} disabled={!isValidCustomerPhone(form.customerPhone)} onChange={(event) => update('preference', event.target.value)} />
              </label>}
              {field('Mã case / QR tự nguyện', 'caseToken')}
              {field('Mã giao dịch quay lại đã liên kết', 'repeatTransaction')}
            </section>
          </div>
        </fieldset></form>
        <section hidden={panel !== 'history'} className="case-section case-history"><h2>{t("Lịch sử cập nhật")}</h2>{history.length ? <ol>{[...history].reverse().map((item, index) => <li key={`${item.at}-${index}`}><div><strong>{item.by}</strong><time dateTime={item.at}>{timeLabel(item.at)}</time></div><p>{item.from}<ArrowRight size={14} />{item.to}</p></li>)}</ol> : <p className="case-empty-text">{t("Chưa có cập nhật hồ sơ.")}</p>}<div className="case-created"><span>{t("Tiếp nhận feedback")}</span><time dateTime={feedback.receivedAt}>{timeLabel(feedback.receivedAt)}</time></div></section>
      </div>
    </div>
    <footer className="case-footer">
      {panel === 'handling' || panel === 'improvement' ? <><div className="case-footer-status"><span>{t("Trạng thái sau khi lưu ")}<strong>{t(nextStage)}</strong></span>{dirty && <span className="case-unsaved">{t("Chưa lưu thay đổi")}</span>}</div>{error && <p ref={errorArea} tabIndex={-1} role="alert" className="feedback-error case-save-error">{t(error)}</p>}<div className="case-footer-actions"><button type="button" disabled={saving} className="dashboard-button" onClick={onBack}>{t("Hủy thay đổi")}</button><button type="submit" disabled={saving || generatingAssignment} form="case-update-form" className="dashboard-button primary">{saving ? t('Đang lưu…') : assignmentDraft ? t('Xác nhận phân công') : t('Lưu hồ sơ')}</button></div></> : <><span className="case-updated" data-dirty={dirty}>{dirty ? t('Chưa lưu thay đổi') : saved?.updatedAt ? t(`Cập nhật ${timeLabel(saved.updatedAt)}`) : t('Chưa có cập nhật xử lý')}</span><button type="button" className="dashboard-button primary" onClick={() => setPanel('handling')}>{t("Cập nhật hồ sơ")}<ArrowRight size={16} /></button></>}
    </footer>
  </div>;
}
