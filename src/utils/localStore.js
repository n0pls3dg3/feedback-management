export function readStore(key, fallback) {
  try { const value = JSON.parse(localStorage.getItem(key) || 'null'); return value && typeof value === 'object' && !Array.isArray(value) ? { ...fallback, ...value } : fallback; }
  catch { return { ...fallback, storageWarning: 'Không đọc được dữ liệu đã lưu. Kiểm tra bản sao lưu trước khi ghi thay đổi.' }; }
}
export function writeStore(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
export function downloadText(text, name, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
