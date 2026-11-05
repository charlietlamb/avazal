import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast";
import { copyText } from "@avazal/ui/lib/copy-text";
import { panelToasts } from "@avazal/ui/lib/panel-toasts";
import { CheckIcon, CloseIcon } from "@/components/mail/nav-icons";
import { ToastAlertIcon, ToastBellIcon } from "@/components/mail/toast-icons";

const NOTICE_MS = 3000;
const UNTIL_ACTED = Number.POSITIVE_INFINITY;

export const copyWithNotice = (id: string, title: string, text: string) =>
  copyText(text).then(() => showChatNotice(id, title));

const logCopyFailure = (error: unknown) => {
  console.error("Copy failed", error);
};

export const copyOrLog = (id: string, title: string, text: string) =>
  copyWithNotice(id, title, text).catch(logCopyFailure);

export const showChatNotice = (id: string, title: string, detail = "") =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => (
        <Toast.Body>
          <Toast.Icon render={<CheckIcon />} tone="muted" />
          <Toast.Text>
            <Toast.Title>{title}</Toast.Title>
            {detail === "" ? null : <Toast.Detail>{detail}</Toast.Detail>}
          </Toast.Text>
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
          <Toast.Text>
            <Toast.Title>{title}</Toast.Title>
            {detail === "" ? null : <Toast.Detail>{detail}</Toast.Detail>}
          </Toast.Text>
          {retry === undefined ? null : (
            <Toast.Action
              onClick={() => {
                panelToasts.dismiss(id);
                retry();
              }}
            >
              Retry
            </Toast.Action>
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
          <Toast.Text>
            <Toast.Title>{title}</Toast.Title>
            <Toast.Detail>{detail}</Toast.Detail>
          </Toast.Text>
          <Toast.Action
            onClick={() => {
              panelToasts.dismiss(id);
              offer.act();
            }}
          >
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
          <Toast.Text>
            <Toast.Title>{title}</Toast.Title>
            {detail === "" ? null : <Toast.Detail>{detail}</Toast.Detail>}
          </Toast.Text>
          <Toast.Action
            onClick={() => {
              panelToasts.dismiss(id);
              open();
            }}
          >
            Open
            <Kbd>↵</Kbd>
          </Toast.Action>
        </Toast.Body>
      ),
    },
    UNTIL_ACTED
  );
