import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";

export function TabActionsPortal({
  children,
}: {
  readonly children: ReactNode;
}) {
  const slot = useTabActionsSlot();
  return slot === null ? null : createPortal(children, slot);
}
