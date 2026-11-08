import { useRef, useState } from "react";
import type { AttachmentInput } from "@/mail/compose/compose-attachments";
import { useComposeAttachments } from "@/mail/compose/use-compose-attachments";

export function useDraftAttachments({
  initial,
  onChange,
}: {
  readonly initial: readonly AttachmentInput[];
  readonly onChange: (attachments: readonly AttachmentInput[]) => void;
}) {
  const [attached, setAttached] = useState(initial);
  const latest = useRef(initial);
  const files = useComposeAttachments({
    attached,
    onAttached: (change) => {
      latest.current = change(latest.current);
      setAttached(latest.current);
      onChange(latest.current);
    },
  });
  return { ...files, current: () => latest.current };
}
