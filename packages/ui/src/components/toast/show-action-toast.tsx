import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast";
import { panelToasts } from "@avazal/ui/lib/panel-toasts";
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
          <Toast.Text>
            <Toast.Title>{title}</Toast.Title>
            {detail === "" ? null : <Toast.Detail>{detail}</Toast.Detail>}
          </Toast.Text>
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
