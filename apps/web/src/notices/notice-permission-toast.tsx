import { Toast } from "@avazal/ui/components/toast/toast";
import {
  ToastBellIcon,
  ToastCloseIcon,
} from "@avazal/ui/components/toast/toast-icons";
import {
  dismissThen,
  panelToasts,
} from "@avazal/ui/lib/notifications/panel-toasts";

const NOTICE_PERMISSION_TOAST = "notice-permission";

export const showNoticePermission = (turnOn: () => void) =>
  panelToasts.show(
    {
      id: NOTICE_PERMISSION_TOAST,
      undo: null,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={<ToastBellIcon />} tone="ink" />
          <Toast.Lines
            detail="For DMs and mentions"
            title="Turn on notifications"
          />
          <Toast.Action onClick={dismissThen(NOTICE_PERMISSION_TOAST, turnOn)}>
            Turn on
          </Toast.Action>
          <Toast.Dismiss
            aria-label="Not now"
            onClick={() => panelToasts.dismiss(NOTICE_PERMISSION_TOAST)}
          >
            <ToastCloseIcon />
          </Toast.Dismiss>
        </Toast.Body>
      ),
    },
    Number.POSITIVE_INFINITY
  );
