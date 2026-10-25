import type { Conversation } from "@avazal/schema/chat";
import type { FileHit } from "@avazal/schema/chat-search-api";
import {
  conversationTitle,
  isChannel,
  type Members,
  memberName,
} from "@/chat/chat-directory";
import { sidebarTime } from "@/chat/chat-time";
import { fileLinkAttributes } from "@/chat/file-links";
import { fileUrl } from "@/chat/file-urls";
import type { SearchLookups } from "@/chat/search-lookups";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HighlightedText } from "@/components/chat/search/highlighted-text";
import { SEARCH_CARD_ROW } from "@/components/chat/search/search-card";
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
    hit.sharedAt === null ? null : sidebarTime(hit.sharedAt, now),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  return (
    <a
      className={SEARCH_CARD_ROW}
      href={
        withFiles && workspaceId !== null
          ? fileUrl(workspaceId, file.id, "full")
          : undefined
      }
      {...fileLinkAttributes("open", file.name)}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-chip font-semibold text-4xs text-ink-secondary">
        {kind}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-ink text-label">
          <HighlightedText terms={terms} text={file.title ?? file.name} />
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {subtitle}
        </span>
      </span>
    </a>
  );
}
