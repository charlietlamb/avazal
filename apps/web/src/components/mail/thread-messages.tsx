import type { Thread } from "@avazal/schema/mail";
import { MessageList } from "@/components/mail/message-list";
import { MessageSolo } from "@/components/mail/message-solo";
import { ParticipantsLine } from "@/components/mail/participants-line";
import { mailClient } from "@/mail/mail-queries";
import { messageLayout } from "@/mail/message-layout";
import { useMailUi } from "@/mail/use-mail-ui";

export function ThreadMessages({ thread }: { readonly thread: Thread }) {
  const { state } = useMailUi();
  const layout = messageLayout({
    thread,
    self: mailClient.self,
    expanded: state.expanded === thread.id,
  });
  return (
    <>
      <ParticipantsLine thread={thread} />
      {layout.kind === "solo" ? (
        <MessageSolo message={layout.message} />
      ) : (
        <MessageList entries={layout.entries} />
      )}
    </>
  );
}
