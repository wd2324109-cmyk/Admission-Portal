import { useCallback, useEffect, useState } from 'react';

export function useFetch(load, deps, initial = null) {
  const key = JSON.stringify(deps);
  const [state, setState] = useState({ key, data: initial, error: '', loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let stale = false;
    setState(s => (s.key === key ? { ...s, loading: true } : { key, data: initial, error: '', loading: true }));
    Promise.resolve().then(load)
      .then(data => { if (!stale) setState({ key, data, error: '', loading: false }); })
      .catch(e => { if (!stale) setState(s => ({ ...(s.key === key ? s : { data: initial }), key, error: e.message || 'Request failed', loading: false })); });
    return () => { stale = true; };
  }, [key, tick]);

  const reload = useCallback(() => setTick(n => n + 1), []);
  const fresh = state.key === key;
  return {
    data: fresh ? state.data : initial,
    error: fresh ? state.error : '',
    loading: fresh ? state.loading : true,
    reload,
  };
}
