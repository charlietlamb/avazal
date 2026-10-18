import type { Thread } from "@avazal/schema/mail";
import { FollowUpCard } from "@/components/mail/follow-up-card";
import { WaitingLine } from "@/components/mail/waiting-line";

export function WaitingPanel({ thread }: { readonly thread: Thread }) {
  return (
    <>
      <WaitingLine thread={thread} />
      <FollowUpCard thread={thread} />
    </>
  );
}
