import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast/toast";
import {
  dismissThen,
  panelToasts,
} from "@avazal/ui/lib/notifications/panel-toasts";
import { copyText } from "@avazal/ui/lib/text/copy-text";
import { failureReason } from "@/chat/composer/sending/send-failure";
import {
  ToastAlertIcon,
  ToastBellIcon,
} from "@/components/chat/feedback/toast-icons";
import { CloseIcon } from "@/components/icons/app-icons";

export type ChatFailureReport = "inline" | "toast";

const NOTICE_MS = 3000;
const UNTIL_ACTED = Number.POSITIVE_INFINITY;

export const showChatNotice = (id: string, title: string, detail = "") =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={<CheckIcon />} tone="muted" />
          <Toast.Lines detail={detail} title={title} />
        </Toast.Body>
      ),
    },
    NOTICE_MS
  );

export const showChatFailure = (
  id: string,
  title: string,
  detail = "",
  retry?: () => void
) =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <Toast.Body variant="alert">
          <Toast.Icon render={<ToastAlertIcon />} tone="destructive" />
          <Toast.Lines detail={detail} title={title} />
          {retry === undefined ? null : (
            <Toast.Action onClick={dismissThen(id, retry)}>Retry</Toast.Action>
          )}
          <Toast.Dismiss onClick={() => panelToasts.dismiss(id)}>
            <CloseIcon />
          </Toast.Dismiss>
        </Toast.Body>
      ),
    },
    UNTIL_ACTED
  );

export const showChatOffer = (
  id: string,
  title: string,
  detail: string,
  offer: { readonly label: string; readonly act: () => void }
) =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={<ToastAlertIcon />} tone="muted" />
          <Toast.Lines detail={detail} title={title} />
          <Toast.Action onClick={dismissThen(id, offer.act)}>
            {offer.label}
          </Toast.Action>
          <Toast.Dismiss onClick={() => panelToasts.dismiss(id)}>
            <CloseIcon />
          </Toast.Dismiss>
        </Toast.Body>
      ),
    },
    UNTIL_ACTED
  );

export const showChatReminder = (
  id: string,
  title: string,
  detail: string,
  open: () => void
) =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={<ToastBellIcon />} tone="ink" />
          <Toast.Lines detail={detail} title={title} />
          <Toast.Action onClick={dismissThen(id, open)}>
            Open
            <Kbd>↵</Kbd>
          </Toast.Action>
        </Toast.Body>
      ),
    },
    UNTIL_ACTED
  );

export const failureNotice =
  (service: string) => (id: string, title: string, error: unknown) =>
    showChatFailure(id, title, failureReason(error, service));

export const copyWithNotice = (
  id: string,
  title: string,
  text: string
): Promise<void> =>
  copyText(text).then(
    () => showChatNotice(id, title),
    (error: unknown) => {
      console.error("Copy failed", error);
      showChatFailure(id, "Couldn't copy", "", () => {
        copyWithNotice(id, title, text);
      });
    }
  );
