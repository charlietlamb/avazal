import { useQuery } from "@tanstack/react-query";
import { SharedMessage } from "@/ledger/features/event/shared-message";
import { eventPerson } from "@/ledger/features/log/event-person";
import { subjectEventOptions } from "@/ledger/queries/log-queries";

export function ThreadParent({ subject }: { readonly subject: string }) {
  const { data: parent } = useQuery(subjectEventOptions(subject));
  if (!parent?.text) {
    return null;
  }
  return (
    <SharedMessage
      message={{
        author: `Reply to ${eventPerson(parent)?.name ?? "a thread"}`,
        text: parent.text,
      }}
    />
  );
}
