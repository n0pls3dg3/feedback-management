export async function apiRequest(path, options = {}) {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event('review-session-expired'));
    const error = new Error(data.message || `Yêu cầu không thành công (${response.status}).`); error.status = response.status; throw error;
  }
  return data;
}
