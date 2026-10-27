import type { Conversation } from "@avazal/schema/chat";
import type { ConversationDetail } from "@avazal/schema/chat-api";
import { Button } from "@avazal/ui/components/button";
import { List } from "@avazal/ui/components/list";
import { createdLine } from "@/chat/channel-admin";
import { type EditField, openChannelDialog } from "@/chat/channel-dialogs";
import { isChannel } from "@/chat/chat-directory";
import { CaretDownIcon } from "@/components/chat/channels/channel-icons";
import { copyConversationLink } from "@/components/chat/channels/conversation-commands";
import { LinkIcon } from "@/components/chat/chat-icons";

const EDITABLE: readonly {
  readonly empty: string;
  readonly field: EditField;
  readonly title: string;
}[] = [
  { field: "name", title: "Channel name", empty: "" },
  { field: "topic", title: "Topic", empty: "Add a topic" },
  { field: "purpose", title: "Description", empty: "Add a description" },
];

function EditButton({
  conversation,
  field,
}: {
  readonly conversation: Conversation;
  readonly field: EditField;
}) {
  return (
    <Button
      className="font-medium text-ink"
      disabled={conversation.archived}
      onClick={() => openChannelDialog({ kind: "edit", conversation, field })}
      size="mail-sm"
      variant="line"
    >
      Edit
    </Button>
  );
}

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

export function AboutTab({
  conversation,
  detail,
}: {
  readonly conversation: Conversation;
  readonly detail: ConversationDetail | null;
}) {
  const created = createdLine(detail);
  const channel = isChannel(conversation);
  return (
    <>
      <List density="ruled">
        {EDITABLE.filter((row) => channel || row.field !== "name").map((row) =>
          row.field === "name" ? (
            <NameRow conversation={conversation} key={row.field} />
          ) : (
            <List.Row key={row.field}>
              <List.Content>
                <List.Title>{row.title}</List.Title>
                <List.Description>
                  {conversation[row.field] || row.empty}
                </List.Description>
              </List.Content>
              <EditButton conversation={conversation} field={row.field} />
            </List.Row>
          )
        )}
        {created === null ? null : (
          <List.Row>
            <List.Content>
              <List.Title className="leading-4">Created by</List.Title>
              <List.Description className="leading-4">
                {created}
              </List.Description>
            </List.Content>
          </List.Row>
        )}
        <List.Row>
          <List.Content>
            <List.Title className="leading-4">Notifications</List.Title>
            <span className="text-2xs text-ink-subtle leading-4">
              Only in Avazal
            </span>
          </List.Content>
          <span
            aria-disabled
            className="flex h-6.5 items-center gap-1.5 rounded-sm pr-2 pl-2.5 font-medium text-ink text-xs shadow-line"
          >
            All new posts
            <CaretDownIcon className="text-ink-faint" />
          </span>
        </List.Row>
      </List>
      <div className="flex items-center gap-2 pt-4 pb-5">
        <Button
          className="font-medium text-ink [&_svg]:size-3 [&_svg]:text-icon"
          onClick={() => copyConversationLink(conversation)}
          size="mail-sm"
          variant="line"
        >
          <LinkIcon />
          Copy link
        </Button>
        {channel ? (
          <Button
            className="font-medium text-destructive hover:text-destructive"
            onClick={() => openChannelDialog({ kind: "leave", conversation })}
            size="mail-sm"
            variant="quiet"
          >
            Leave channel
          </Button>
        ) : null}
      </div>
    </>
  );
}
