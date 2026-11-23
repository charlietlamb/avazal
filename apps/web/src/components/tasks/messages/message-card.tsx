import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { MessageSearchRefCard } from "@/components/tasks/messages/message-search-ref-card";
import { useLinkedMessage } from "@/components/tasks/messages/use-linked-message";

export function MessageCard({
  onOpen,
  refValue,
}: {
  readonly onOpen: (newTab: boolean) => void;
  readonly refValue: TaskRef;
}) {
  const { conversation } = useLinkedMessage(refValue);
  return (
    <MessageSearchRefCard
      onOpen={conversation === undefined ? undefined : onOpen}
      refValue={refValue}
    />
  );
}
