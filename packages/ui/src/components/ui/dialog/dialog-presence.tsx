import { DialogPresenceContext } from "@avazal/ui/components/ui/dialog/dialog-presence-context";
import { type ReactNode, useState } from "react";

export function DialogPresence<T>({
  children,
  value,
}: {
  readonly children: (value: T) => ReactNode;
  readonly value: T | false | null | undefined;
}) {
  const [kept, setKept] = useState<T | null>(null);
  const open = value !== false && value !== null && value !== undefined;
  if (open && value !== kept) {
    setKept(value);
  }
  const shown = open ? value : kept;
  if (shown === null) {
    return null;
  }
  return (
    <DialogPresenceContext value={{ onExited: () => setKept(null), open }}>
      {children(shown)}
    </DialogPresenceContext>
  );
}
