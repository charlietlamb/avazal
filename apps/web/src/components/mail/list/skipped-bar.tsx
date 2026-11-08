import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { Notice } from "@avazal/ui/components/notice/notice";
import { useMailActions } from "@/mail/threads/mail-actions";
import { threadSender } from "@/mail/threads/thread-row-text";

export function SkippedBar({ detail }: { readonly detail: ThreadDetail }) {
  const { setOverride, overridePending } = useMailActions();
  const name = threadSender(detail.thread);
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
