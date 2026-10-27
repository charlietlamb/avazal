import { copyText } from "@avazal/ui/lib/copy-text";
import { PanelNotice } from "@/components/mail/panel-notice";
import { panelToasts } from "@/mail/panel-toasts";

const NOTICE_MS = 3000;
const UNTIL_ACTED = Number.POSITIVE_INFINITY;

export const copyWithNotice = (id: string, title: string, text: string) =>
  copyText(text).then(() => showChatNotice(id, title));

export const showChatNotice = (id: string, title: string, detail = "") =>
  panelToasts.show(
    {
      id,
      undo: null,
      render: () => <PanelNotice detail={detail} kind="done" title={title} />,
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
        <PanelNotice
          action={
            retry === undefined
              ? undefined
              : {
                  label: "Retry",
                  onClick: () => {
                    panelToasts.dismiss(id);
                    retry();
                  },
                }
          }
          detail={detail}
          kind="failure"
          onDismiss={() => panelToasts.dismiss(id)}
          title={title}
        />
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
        <PanelNotice
          action={{
            keyHint: "↵",
            label: "Open",
            onClick: () => {
              panelToasts.dismiss(id);
              open();
            },
          }}
          detail={detail}
          kind="reminder"
          title={title}
        />
      ),
    },
    UNTIL_ACTED
  );
