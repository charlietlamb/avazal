import { toast } from "@avazal/ui/components/toast/show-toast";
import { displaySubject } from "@/mail/threads/thread-row-text";

export const showUndoToast = ({
  id,
  onUndo,
  subject,
  title,
}: {
  readonly id: string;
  readonly onUndo: () => void;
  readonly subject: string | undefined;
  readonly title: string;
}) =>
  toast.success({
    action: { label: "Undo", run: onUndo, shortcut: "undo" },
    detail: displaySubject(subject ?? ""),
    id,
    title,
  });
