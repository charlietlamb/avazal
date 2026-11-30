import { Toast } from "@avazal/ui/components/toast/toast";
import {
  ToastAlertIcon,
  ToastCloseIcon,
} from "@avazal/ui/components/toast/toast-icons";
import {
  dismissThen,
  panelToasts,
} from "@avazal/ui/lib/notifications/panel-toasts";

export interface FailureToast {
  readonly action?: { readonly label: string; readonly run: () => void };
  readonly detail?: string;
  readonly id: string;
  readonly title: string;
}

const UNTIL_ACTED = Number.POSITIVE_INFINITY;

export const showFailureToast = ({ action, detail, id, title }: FailureToast) =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <Toast.Body variant="alert">
          <Toast.Icon render={<ToastAlertIcon />} tone="destructive" />
          <Toast.Lines detail={detail} title={title} />
          {action === undefined ? null : (
            <Toast.Action onClick={dismissThen(id, action.run)}>
              {action.label}
            </Toast.Action>
          )}
          <Toast.Dismiss onClick={() => panelToasts.dismiss(id)}>
            <ToastCloseIcon />
          </Toast.Dismiss>
        </Toast.Body>
      ),
    },
    UNTIL_ACTED
  );
