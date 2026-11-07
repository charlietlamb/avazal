import { Notice } from "@avazal/ui/components/notice/notice";
import type { ReactNode } from "react";

export function DraftNotice({
  action,
  children,
  onAction,
}: {
  readonly action?: string;
  readonly children: ReactNode;
  readonly onAction?: () => void;
}) {
  return (
    <Notice variant="bar">
      <Notice.Text aria-live="polite">{children}</Notice.Text>
      {action && onAction ? (
        <Notice.Action onClick={onAction}>{action}</Notice.Action>
      ) : null}
    </Notice>
  );
}
