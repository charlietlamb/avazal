import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { Notice } from "@avazal/ui/components/notice";
import { senderName } from "@/mail/addresses";
import { useMailActions } from "@/mail/mail-actions";

export function SkippedBar({ detail }: { readonly detail: ThreadDetail }) {
  const { setOverride, overridePending } = useMailActions();
  const name = senderName(detail.thread.from, detail.thread.fromEmail);
  return (
    <Notice variant="bar">
      <Notice.Text className="truncate">
        Mail from {name} skips your inbox
      </Notice.Text>
      <Notice.Action
        disabled={overridePending}
        onClick={() => setOverride(detail.thread, null)}
      >
        Show in inbox
      </Notice.Action>
    </Notice>
  );
}
