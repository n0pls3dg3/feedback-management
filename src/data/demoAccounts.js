export const DEMO_ACCOUNTS = [
  { id: 'DEMO-ADMIN', username: 'admin', full_name: 'Quản trị hệ thống', role: 'Quản trị hệ thống' },
  { id: 'DEMO-COORDINATOR', username: 'coordinator', full_name: 'Điều phối viên', role: 'Điều phối phản hồi' },
  { id: 'DEMO-STAFF', username: 'staff', full_name: 'Chuyên viên xử lý', role: 'Xử lý phản hồi' },
  { id: 'DEMO-REVIEWER', username: 'reviewer', full_name: 'Người duyệt dữ liệu', role: 'Kiểm duyệt dữ liệu AI' },
];
export const findDemoAccount = (username) => DEMO_ACCOUNTS.find((user) => user.username === username) || null;
