import { useEffect, useEffectEvent, useState } from "react";

const COMMIT_DELAY_MS = 200;

interface Draft {
  readonly pending: string | null;
  readonly query: string;
  readonly sent: string;
  readonly text: string;
}

export function useSearchDraft({
  onQuery,
  onSubmit,
  query,
}: {
  readonly onQuery: (query: string) => void;
  readonly onSubmit: (query: string) => string;
  readonly query: string;
}) {
  const [state, setState] = useState<Draft>({
    query,
    text: query,
    sent: query,
    pending: null,
  });
  if (state.query !== query) {
    setState(
      query === state.sent
        ? { ...state, query }
        : { query, text: query, sent: query, pending: null }
    );
  }

  const publish = useEffectEvent((next: string) => {
    if (state.pending === next) {
      setState((current) => ({ ...current, sent: next, pending: null }));
      onQuery(next);
    }
  });
  const { pending } = state;
  useEffect(() => {
    if (pending !== null) {
      const timer = setTimeout(() => publish(pending), COMMIT_DELAY_MS);
      return () => clearTimeout(timer);
    }
  }, [pending]);

  return {
    draft: state.text,
    submit: () => {
      const kept = onSubmit(state.text);
      setState((current) => ({
        ...current,
        text: kept,
        sent: kept,
        pending: null,
      }));
    },
    type: (next: string) =>
      setState((current) => ({ ...current, text: next, pending: next })),
  };
}
