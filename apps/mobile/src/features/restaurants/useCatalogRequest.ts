import { useEffect, useState } from 'react';

type RequestState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error' };

export function useCatalogRequest<T>(load: () => Promise<T>) {
  const [state, setState] = useState<RequestState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const data = await load();
        if (active) setState({ status: 'ready', data });
      } catch {
        if (active) setState({ status: 'error' });
      }
    }

    void fetchData();
    return () => { active = false; };
  }, [attempt, load]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  return { state, retry };
}
