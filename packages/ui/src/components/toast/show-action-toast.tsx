import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast/toast";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import type { ReactElement } from "react";

export interface ActionToast {
  readonly action?: string;
  readonly detail: string;
  readonly duration: number;
  readonly icon: ReactElement;
  readonly id: string;
  readonly onUndo: () => void;
  readonly title: string;
}

export const showActionToast = ({
  action = "Undo",
  detail,
  duration,
  icon,
  id,
  onUndo,
  title,
}: ActionToast) =>
  panelToasts.show(
    {
      id,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={icon} tone="muted" />
          <Toast.Lines detail={detail} title={title} />
          <Toast.Action onClick={onUndo}>
            {action}
            <Kbd>Z</Kbd>
          </Toast.Action>
        </Toast.Body>
      ),
      undo: { run: onUndo, until: Date.now() + duration },
    },
    duration
  );
