import { useEffect, useRef, useState } from "react";
import { makeAutosave } from "@/mail/draft-autosave";

export function useDraftAutosave({
  initial,
  save,
}: {
  readonly initial: string;
  readonly save: (body: string) => Promise<void>;
}) {
  const saveRef = useRef(save);
  saveRef.current = save;
  const [autosave] = useState(() =>
    makeAutosave({ initial, save: (body) => saveRef.current(body) })
  );
  useEffect(
    () => () => {
      autosave.flush();
    },
    [autosave]
  );
  return autosave;
}
