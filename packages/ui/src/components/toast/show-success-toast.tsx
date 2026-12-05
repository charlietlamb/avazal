import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { Toast } from "@avazal/ui/components/toast/toast";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";

export interface SuccessToast {
  readonly id: string;
  readonly title: string;
}

const SUCCESS_TOAST_MS = 3000;

export const showSuccessToast = ({ id, title }: SuccessToast) =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={<CheckIcon />} tone="muted" />
          <Toast.Lines title={title} />
        </Toast.Body>
      ),
    },
    SUCCESS_TOAST_MS
  );
