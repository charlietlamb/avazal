import type { Conversation } from "@avazal/schema/chat";
import type { FileHit } from "@avazal/schema/chat-search-api";
import { List } from "@avazal/ui/components/list";
import { weekStamp } from "@avazal/ui/lib/time-label";
import {
  conversationTitle,
  isChannel,
  type Members,
  memberName,
} from "@/chat/chat-directory";
import { fileLinkAttributes } from "@/chat/file-links";
import { fileUrl } from "@/chat/file-urls";
import type { SearchLookups } from "@/chat/search-lookups";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HighlightedText } from "@/components/chat/search/highlighted-text";
import { fileExtension } from "@/mail/compose-attachments";

const placeOf = (conversation: Conversation | undefined, members: Members) => {
  if (conversation === undefined) {
    return null;
  }
  const title = conversationTitle(conversation, members);
  return isChannel(conversation) ? `# ${title}` : title;
};

export function SearchFileRow({
  hit,
  lookups,
  terms,
}: {
  readonly hit: FileHit;
  readonly lookups: SearchLookups;
  readonly terms: readonly string[];
}) {
  const { now, withFiles, workspaceId } = useChatDirectory();
  const { members } = lookups;
  const { file } = hit;
  const conversation =
    hit.conversationId === null
      ? undefined
      : lookups.conversations.get(hit.conversationId);
  const kind =
    fileExtension(file.name) || (file.fileType ?? "").toUpperCase() || "FILE";
  const subtitle = [
    hit.sharedBy === null ? null : memberName(members, hit.sharedBy),
    placeOf(conversation, members),
    hit.sharedAt === null ? null : weekStamp(hit.sharedAt, now),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  const name = file.title ?? file.name;
  return (
    <List.Row>
      <List.RowLink
        aria-label={`Open ${name}`}
        href={
          withFiles && workspaceId !== null
            ? fileUrl(workspaceId, file.id, "full")
            : undefined
        }
        {...fileLinkAttributes("open", file.name)}
      />
      <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-chip font-semibold text-4xs text-ink-secondary">
        {kind}
      </span>
      <List.Content>
        <List.Title className="font-normal">
          <HighlightedText terms={terms} text={name} />
        </List.Title>
        <List.Description>{subtitle}</List.Description>
      </List.Content>
    </List.Row>
  );
}
