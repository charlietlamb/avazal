import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { useState } from "react";

export function useHeldRow(
  rows: readonly SidebarRow[],
  openId: string | null
): SidebarRow | null {
  const [held, setHeld] = useState<SidebarRow | null>(null);
  const heldId = held?.conversation.id ?? null;
  if (heldId !== openId) {
    const opened = rows.find((row) => row.conversation.id === openId) ?? null;
    if (opened !== null || openId === null) {
      setHeld(opened);
    }
  }
  return heldId === openId ? held : null;
}
