import type { FileHit } from "@avazal/schema/chat/api/search";
import { List } from "@avazal/ui/components/list/list";
import { weekStamp } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { memberName } from "@/chat/chat-directory";
import { fileTitle } from "@/chat/file-kinds";
import { fileLinkAttributes } from "@/chat/file-links";
import { fileUrl } from "@/chat/file-urls";
import type { SearchLookups } from "@/chat/search-lookups";
import { ActivityPlace } from "@/components/chat/activity-place";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FileKindIcon } from "@/components/chat/files/file-kind-icon";
import { META_LANE, NAME_LANE, PLACE_LANE } from "@/components/chat/list-lanes";
import { HighlightedText } from "@/components/chat/search/highlighted-text";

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
  const name = fileTitle(file);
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
      <FileKindIcon className="size-4" file={file} />
      <List.Lane className={cn(NAME_LANE, "text-ink-secondary")}>
        <span className="truncate">
          {hit.sharedBy === null
            ? "Someone"
            : memberName(members, hit.sharedBy)}
        </span>
      </List.Lane>
      <List.Lane className={PLACE_LANE}>
        <ActivityPlace
          conversation={conversation}
          members={members}
          thread={false}
        />
      </List.Lane>
      <List.Text className="text-ink-muted">
        <HighlightedText terms={terms} text={name} />
      </List.Text>
      <List.Meta className={META_LANE}>
        {hit.sharedAt === null ? null : weekStamp(hit.sharedAt, now)}
      </List.Meta>
    </List.Row>
  );
}
