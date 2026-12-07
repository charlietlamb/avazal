import { useEffect, useRef, useState } from "react";

const WRITE_DELAY_MS = 250;

export function useSearchBox(
  q: string | undefined,
  write: (q: string | undefined) => void
) {
  const [box, setBox] = useState({ draft: q ?? "", url: q, written: q });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (q !== box.url) {
    setBox({
      ...box,
      url: q,
      draft: q === box.written ? box.draft : (q ?? ""),
    });
  }

  const onChange = (draft: string) => {
    setBox((current) => ({ ...current, draft }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const next = draft || undefined;
      setBox((current) => ({ ...current, written: next }));
      write(next);
    }, WRITE_DELAY_MS);
  };

  const clear = () => {
    clearTimeout(timer.current);
    setBox({ draft: "", url: q, written: undefined });
  };

  return { value: box.draft, onChange, clear };
}
