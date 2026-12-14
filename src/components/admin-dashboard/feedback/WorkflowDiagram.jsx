import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, ClipboardCheck, ClipboardList, Inbox, ListChecks, MessageSquare, Pause, Play, Sparkles, UserCheck, Users } from 'lucide-react';
import { WORKFLOW, caseStage } from '../../../utils/feedbackSystem.js';
import '../../../styles/workflow-diagram.css';

const steps = [
  { icon: Inbox, caption: 'Ghi nhận phản hồi', detail: 'Ghi nhận feedback từ các kênh tiếp xúc với khách hàng và giữ nguyên nội dung nguồn.', result: 'Phản hồi gốc và kênh tiếp nhận.' },
  { icon: Sparkles, caption: 'Gợi ý phân loại', detail: 'Tạo hồ sơ nháp. Groq có thể tách góp ý và đề xuất bộ phận để nhân viên xem xét.', result: 'Hồ sơ nháp với chủ đề và mức ưu tiên đề xuất.' },
  { icon: ClipboardCheck, caption: 'Duyệt hồ sơ nháp', detail: 'Nhân viên đọc phản hồi gốc, xác nhận hoặc điều chỉnh chủ đề và mức ưu tiên rồi tóm tắt hồ sơ.', result: 'Hồ sơ đã kiểm tra và sẵn sàng phân công.' },
  { icon: Users, caption: 'Giao và nhận việc', detail: 'Chọn người có thẩm quyền trong ca, cân nhắc tải việc, đặt hạn xử lý và đợi người được giao xác nhận.', result: 'Người phụ trách, hạn xử lý và xác nhận nhận việc.' },
  { icon: MessageSquare, caption: 'Thực hiện xử lý', detail: 'Ghi lại phản hồi thực tế, hành động đã thực hiện và kết quả xử lý.', result: 'Nhật ký hành động và kết quả để đánh giá.' },
  { icon: ListChecks, caption: 'Ghi nhận đánh giá', detail: 'Ghi điểm hoặc nhận xét sau xử lý từ khách hàng, hoặc kết quả rà soát nội bộ. Lưu nguồn đánh giá và bằng chứng nếu khách đã phản hồi.', result: 'Đánh giá sau xử lý có nguồn rõ ràng.' },
  { icon: ClipboardList, caption: 'Kiểm chứng cải tiến', detail: 'Nếu cần cải tiến, xác định biện pháp, người phụ trách, hạn và tiêu chí. Kiểm chứng hiệu quả bằng bằng chứng rồi cập nhật playbook.', result: 'Kế hoạch và bằng chứng cải tiến khi có yêu cầu.' },
  { icon: UserCheck, caption: 'Theo dõi tự nguyện', detail: 'Lưu sở thích phục vụ khi khách đồng ý. Chỉ liên kết giao dịch quay lại khi có mã hồ sơ hoặc QR tự nguyện.', result: 'Thông tin phục vụ hoặc giao dịch quay lại khi đủ điều kiện.' },
];

function PendingCases({ feedbacks, cases, onOpenCase }) {
  const { t } = useLanguage();
  return <div className="workflow-pending">
    <h4>{t("Hồ sơ đang chờ (")}{feedbacks.length})</h4>
    {feedbacks.length ? <ul>
      {feedbacks.map((feedback) => {
        const record = cases[feedback.id];
        return <li key={feedback.id}>
          <button type="button" className="workflow-pending-case" onClick={() => onOpenCase(feedback)}>
            <span>
              <strong>{feedback.message}</strong>
              <small>{feedback.id.slice(0, 15)} · {record ? t(caseStage(record)) : t('Chưa có hồ sơ nháp')} · {record?.owner || t('Chưa phân công')}</small>
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </li>;
      })}
    </ul> : <p>{t("Không có hồ sơ đang chờ ở bước này.")}</p>}
  </div>;
}

export default function WorkflowDiagram({ queues, cases, onOpenCase }) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState(0);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const step = steps[selected];
  const StepIcon = step.icon;

  return <section className="workflow-diagram" aria-labelledby="workflow-title">
    <header className="workflow-header">
      <div>
        <h2 id="workflow-title">{t("Luồng xử lý feedback")}</h2>
        <p>{t("Mỗi hồ sơ đang mở được tính ở bước đang chờ xử lý. Chọn một khối để xem chi tiết.")}</p>
      </div>
      <div className="workflow-header-tools">
        <span className="workflow-count">{WORKFLOW.length}{t(" bước")}</span>
        <button type="button" className="dashboard-button workflow-motion" onClick={() => setPaused(!paused)}>
          {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
          {paused ? t('Chạy luồng') : t('Tạm dừng')}
        </button>
      </div>
    </header>
    <ol className="workflow-map" data-paused={paused} role="list" aria-label={t("Sơ đồ các bước xử lý")}>
      {WORKFLOW.map((title, index) => {
        const { icon: Icon, caption, detail, result } = steps[index];
        return <li key={title} className={index === selected ? 'is-current' : undefined}>
          <button type="button" className="workflow-node" aria-pressed={index === selected} aria-controls={`workflow-detail workflow-step-${index}`} onClick={() => setSelected(index)}>
            <span className="workflow-node-top"><Icon size={18} aria-hidden="true" /><span>{String(index + 1).padStart(2, '0')}</span></span>
            <strong>{t(title)}</strong>
            <span className="workflow-caption">{t(caption)}</span>
            <span className="workflow-queue" data-pending={queues[index].length > 0}>{queues[index].length}{t(" đang chờ")}</span>
          </button>
          <div className="workflow-inline-detail" id={`workflow-step-${index}`} hidden={index !== selected}>
            <p>{t(detail)}</p>
            <p className="workflow-result"><strong>{t("Đầu ra")}</strong> {t(result)}</p>
            {index === selected && <PendingCases feedbacks={queues[index]} cases={cases} onOpenCase={onOpenCase} />}
          </div>
          {index < WORKFLOW.length - 1 && <span className="workflow-arrow" style={{ '--flow-delay': `${index}s` }} aria-hidden="true" />}
        </li>;
      })}
    </ol>
    <div className="workflow-detail" id="workflow-detail">
      <div className="workflow-detail-icon"><StepIcon size={22} aria-hidden="true" /></div>
      <div className="workflow-detail-copy" aria-live="polite">
        <span className="workflow-detail-index">{t("Bước ")}{selected + 1} / {WORKFLOW.length}</span>
        <h3>{t(WORKFLOW[selected])}</h3>
        <p>{t(step.detail)}</p>
        <p className="workflow-result"><strong>{t("Đầu ra")}</strong> {t(step.result)}</p>
        <PendingCases feedbacks={queues[selected]} cases={cases} onOpenCase={onOpenCase} />
      </div>
      <div className="workflow-detail-actions">
        <button type="button" className="dashboard-button" disabled={selected === 0} onClick={() => setSelected(selected - 1)}><ArrowLeft size={16} />{t("Trước")}</button>
        <button type="button" className="dashboard-button" disabled={selected === WORKFLOW.length - 1} onClick={() => setSelected(selected + 1)}>{t("Tiếp")}<ArrowRight size={16} /></button>
      </div>
    </div>
  </section>;
}
