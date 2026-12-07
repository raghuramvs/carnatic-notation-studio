import { useCallback, useState } from 'react';

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function useHistory<T>(initialValue: T | (() => T), maxEntries = 60) {
  const [state, setState] = useState<HistoryState<T>>(() => ({
    past: [],
    present:
      typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue,
    future: [],
  }));

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev.present) : next;
        if (resolved === prev.present) return prev;
        const past = [...prev.past, prev.present];
        if (past.length > maxEntries) past.shift();
        return { past, present: resolved, future: [] };
      });
    },
    [maxEntries],
  );

  const reset = useCallback((value: T) => {
    setState({ past: [], present: value, future: [] });
  }, []);

  const undo = useCallback(() => {
    setState((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setState((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, []);

  return {
    value: state.present,
    set,
    reset,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
