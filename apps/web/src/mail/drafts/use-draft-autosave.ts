import { useEffect, useRef, useState } from "react";
import { makeAutosave } from "@/mail/drafts/draft-autosave";
import { useLeaveGuard } from "@/mail/drafts/use-leave-guard";

export function useDraftAutosave<T>({
  initial,
  onError,
  save,
}: {
  readonly initial: T;
  readonly onError: (error: unknown) => void;
  readonly save: (value: T) => Promise<void>;
}) {
  const saveRef = useRef(save);
  saveRef.current = save;
  const errorRef = useRef(onError);
  errorRef.current = onError;
  const [autosave] = useState(() =>
    makeAutosave({
      initial,
      onError: (error) => errorRef.current(error),
      save: (value: T) => saveRef.current(value),
    })
  );
  useLeaveGuard(autosave);
  useEffect(
    () => () => {
      autosave.flush();
    },
    [autosave]
  );
  return autosave;
}
