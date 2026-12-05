import { useEffect, useRef, useState } from "react";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

const WRITE_DELAY_MS = 250;

export function useLogSearchBox() {
  const { search, update } = useLogSearch();
  const [box, setBox] = useState({
    draft: search.q ?? "",
    url: search.q,
    written: search.q,
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (search.q !== box.url) {
    setBox({
      ...box,
      url: search.q,
      draft: search.q === box.written ? box.draft : (search.q ?? ""),
    });
  }

  const onChange = (draft: string) => {
    setBox((current) => ({ ...current, draft }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const q = draft || undefined;
      setBox((current) => ({ ...current, written: q }));
      update({ q }, true);
    }, WRITE_DELAY_MS);
  };

  const clearFilters = () => {
    clearTimeout(timer.current);
    setBox({ draft: "", url: search.q, written: undefined });
    update({ q: undefined, sources: undefined, people: undefined });
  };

  return { value: box.draft, onChange, clearFilters };
}
