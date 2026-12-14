import { Inbox, RefreshCw, GitBranch, Database, FileSearch } from 'lucide-react';
export const NAV_TABS = [
  { id: 'inbox', label: 'Phản hồi khách hàng', icon: Inbox },
  { id: 'improvements', label: 'Kế hoạch cải tiến', icon: RefreshCw },
  { id: 'workflow', label: 'Quy trình xử lý', icon: GitBranch },
  { id: 'ai', label: 'Phân tích phản hồi', icon: FileSearch },
  { id: 'training', label: 'Dữ liệu huấn luyện', icon: Database },
];
