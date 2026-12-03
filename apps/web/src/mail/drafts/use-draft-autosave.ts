import { useEffect, useLayoutEffect, useState } from "react";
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
  const [autosave] = useState(() => makeAutosave({ initial, onError, save }));
  useLayoutEffect(() => {
    autosave.setHandlers({ save, onError });
  }, [autosave, onError, save]);
  useLeaveGuard(autosave);
  useEffect(
    () => () => {
      autosave.flush();
    },
    [autosave]
  );
  return autosave;
}
