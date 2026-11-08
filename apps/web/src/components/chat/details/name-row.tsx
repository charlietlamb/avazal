import type { Conversation } from "@avazal/schema/chat/chat";
import { List } from "@avazal/ui/components/list/list";
import { EditButton } from "@/components/chat/details/edit-button";

export function NameRow({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <List.Row>
      <List.Content>
        <List.Title>Channel name</List.Title>
        <List.Description># {conversation.name}</List.Description>
      </List.Content>
      <EditButton conversation={conversation} field="name" />
    </List.Row>
  );
}
