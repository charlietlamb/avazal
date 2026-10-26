import { PanelNotice } from "@/components/mail/panel-notice";

export function ActionToast({
  onUndo,
  subject,
  title,
}: {
  readonly onUndo: () => void;
  readonly subject: string;
  readonly title: string;
}) {
  return (
    <PanelNotice
      action={{ keyHint: "Z", label: "Undo", onClick: onUndo }}
      detail={subject}
      kind="done"
      title={title}
    />
  );
}
