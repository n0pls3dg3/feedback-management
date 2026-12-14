import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { CATEGORIES, caseCategories, suggestFeedback } from '../../../utils/feedbackSystem.js';

export default function ImprovementCharts({ feedbacks, cases, onOpenCase }) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState('all');
  const counts = new Map();
  for (const item of feedbacks) {
    for (const category of caseCategories(cases[item.id] || suggestFeedback(item.message))) {
      counts.set(category, (counts.get(category) || 0) + 1);
    }
  }
  const topics = CATEGORIES.filter((name) => counts.has(name)).sort((a, b) => counts.get(b) - counts.get(a));
  const improvements = feedbacks.filter((item) => cases[item.id]?.improvement?.trim());
  const verified = improvements.filter((item) => cases[item.id].verified).length;
  const percent = improvements.length ? verified / improvements.length * 100 : 0;
  const visible = improvements.filter((item) => filter === 'all' || Boolean(cases[item.id].verified) === (filter === 'verified'));
  const statuses = [
    { id: 'verified', label: 'Đã kiểm chứng', count: verified },
    { id: 'pending', label: 'Chưa kiểm chứng', count: improvements.length - verified },
  ];

  return <div className="feedback-insights">
    <section className="feedback-panel feedback-chart-card">
      <h2>{t("Chủ đề phản hồi")}</h2>
      <p>{t("Số hồ sơ theo chủ đề. Một hồ sơ có thể thuộc nhiều nhóm.")}</p>
      {topics.length ? <ul className="feedback-topic-chart">
        {topics.map((name) => {
          const count = counts.get(name);
          return <li className="feedback-category-bar" key={name}>
            <span>{t(name)}<b>{count} / {feedbacks.length}</b></span>
            <div className="feedback-bar-track" aria-hidden="true"><i style={{ width: `${count / feedbacks.length * 100}%` }} /></div>
          </li>;
        })}
      </ul> : <div className="feedback-empty"><h3>{t("Chưa có chủ đề phản hồi")}</h3><p>{t("Chủ đề sẽ được tổng hợp từ feedback đã tiếp nhận.")}</p></div>}
    </section>
    <section className="feedback-panel feedback-chart-card">
      <h2>{t("Tiến độ kiểm chứng")}</h2>
      <p>{t("Chọn trạng thái để lọc danh sách hành động cải tiến.")}</p>
      <div className="feedback-verification-chart">
        <div className="feedback-donut" data-empty={!improvements.length} style={{ '--verified-share': `${percent}%` }} aria-hidden="true">
          <div><strong>{improvements.length ? `${Math.round(percent)}%` : '—'}</strong><span>{t("Đã kiểm chứng")}</span></div>
        </div>
        <div className="feedback-chart-legend" aria-label={t("Lọc hành động theo trạng thái")}>
          {statuses.map(({ id, label, count }) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(filter === id ? 'all' : id)}>
            <i data-status={id} aria-hidden="true" />{t(label)}<strong>{count}</strong>
          </button>)}
        </div>
      </div>
    </section>
    <section className="feedback-panel feedback-chart-card feedback-improvement-list">
      <h2>{t("Hành động cải tiến")}</h2>
      <p aria-live="polite">{visible.length} / {improvements.length}{t(" hành động")}</p>
      {visible.map((item) => {
        const record = cases[item.id];
        return <button type="button" key={item.id} className="feedback-improvement" onClick={() => onOpenCase(item)}>
          <div><strong>{record.improvement}</strong><span>{t(record.improvementOwner) || t('Chưa giao')} · {record.improvementDue || t('Chưa có hạn')}</span></div>
          <span className="feedback-pill">{record.verified ? t('Đã kiểm chứng') : t('Chưa kiểm chứng')}</span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>;
      })}
      {!visible.length && <div className="feedback-empty">
        <h3>{improvements.length ? t('Không có hành động ở trạng thái này') : t('Chưa có kế hoạch cải tiến')}</h3>
        <p>{improvements.length ? t('Bấm lại trạng thái đang chọn để xem tất cả.') : t('Kế hoạch được tạo từ hồ sơ feedback đã kiểm tra.')}</p>
      </div>}
    </section>
  </div>;
}
