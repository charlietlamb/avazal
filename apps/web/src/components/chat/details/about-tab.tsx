import type { Conversation } from "@avazal/schema/chat";
import type { ConversationDetail } from "@avazal/schema/chat-api";
import { Button } from "@avazal/ui/components/button";
import { createdLine } from "@/chat/channel-admin";
import { type EditField, openChannelDialog } from "@/chat/channel-dialogs";
import { isChannel } from "@/chat/chat-directory";
import { CaretDownIcon } from "@/components/chat/channels/channel-icons";
import { copyConversationLink } from "@/components/chat/channels/conversation-commands";
import { LinkIcon } from "@/components/chat/chat-icons";
import { DetailRow, DetailValue } from "@/components/chat/details/detail-row";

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
    <DetailRow
      action={<EditButton conversation={conversation} field="name" />}
      title="Channel name"
    >
      <DetailValue># {conversation.name}</DetailValue>
    </DetailRow>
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
      {EDITABLE.filter((row) => channel || row.field !== "name").map((row) =>
        row.field === "name" ? (
          <NameRow conversation={conversation} key={row.field} />
        ) : (
          <DetailRow
            action={
              <EditButton conversation={conversation} field={row.field} />
            }
            key={row.field}
            title={row.title}
          >
            <DetailValue>{conversation[row.field] || row.empty}</DetailValue>
          </DetailRow>
        )
      )}
      {created === null ? null : (
        <DetailRow dense title="Created by">
          <DetailValue dense>{created}</DetailValue>
        </DetailRow>
      )}
      <DetailRow
        action={
          <span
            aria-disabled
            className="flex h-6.5 items-center gap-1.5 rounded-sm pr-2 pl-2.5 font-medium text-ink text-xs shadow-line"
          >
            All new posts
            <CaretDownIcon className="text-ink-faint" />
          </span>
        }
        dense
        title="Notifications"
      >
        <span className="text-2xs text-ink-subtle leading-4">
          Only in Avazal
        </span>
      </DetailRow>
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
