import { useCallback, useEffect, useState } from 'react';

type RequestState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error' };

export function useRequest<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<RequestState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const request = new AbortController();

    async function fetchData() {
      try {
        const data = await load(request.signal);
        if (!request.signal.aborted) setState({ status: 'ready', data });
      } catch {
        if (!request.signal.aborted) setState({ status: 'error' });
      } finally {
        if (!request.signal.aborted) setRefreshing(false);
      }
    }

    void fetchData();
    return () => request.abort();
  }, [attempt, load]);

  const refresh = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  const pullRefresh = useCallback(() => {
    setRefreshing(true);
    setAttempt((current) => current + 1);
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    refresh();
  }, [refresh]);

  return { state, refreshing, retry, refresh, pullRefresh };
}
