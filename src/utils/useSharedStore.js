import { useCallback, useEffect, useRef, useState } from 'react';
import { SHARED_MODE } from './runtime.js';
import { readStore, writeStore } from './localStore.js';
import { apiRequest } from './api.js';

const DEFINITIONS = {
  operations: { key: 'business_feedback_operations_v1', empty: { feedbacks: [], cases: {} } },
  training: { key: 'business_feedback_training_v1', empty: { imported: [], annotations: {} } },
};
export default function useSharedStore(resource, paused = false) {
  const definition = DEFINITIONS[resource];
  const [snapshot, setSnapshot] = useState(() => ({ data: SHARED_MODE ? definition.empty : readStore(definition.key, definition.empty), version: null }));
  const [loading, setLoading] = useState(SHARED_MODE);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const current = useRef(snapshot);
  const inFlight = useRef(false);
  const refresh = useCallback(async (signal) => {
    if (!SHARED_MODE || inFlight.current) return;
    try {
      const result = await apiRequest(`/api/store/${resource}`, { signal });
      if (signal?.aborted || inFlight.current) return;
      if (current.current.version === null || result.version >= current.current.version) { current.current = result; setSnapshot(result); }
      setError('');
    } catch (cause) { if (cause.name !== 'AbortError') setError(cause.message); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [resource]);
  useEffect(() => {
    if (!SHARED_MODE || paused) return;
    const controller = new AbortController();
    refresh(controller.signal);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(controller.signal); }, 15000);
    const focus = () => refresh(controller.signal);
    window.addEventListener('focus', focus);
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener('focus', focus); };
  }, [paused, refresh]);
  async function save(data, expectedVersion = current.current.version) {
    if (inFlight.current) throw Error('Đang lưu. Hãy đợi kết quả.');
    if (SHARED_MODE && current.current.version === null) throw Error('Chưa tải được dữ liệu dùng chung. Hãy trở lại danh sách và thử tải lại.');
    inFlight.current = true; setSaving(true);
    try {
      let result;
      if (SHARED_MODE) result = await apiRequest(`/api/store/${resource}`, { method: 'PUT', body: JSON.stringify({ version: expectedVersion, data }) });
      else { writeStore(definition.key, data); result = { data, version: null }; }
      current.current = result; setSnapshot(result); setError(''); return true;
    } finally { inFlight.current = false; setSaving(false); }
  }
  return { stored: snapshot.data, loading, error, saving, save, refresh, getSnapshot: () => current.current };
}
