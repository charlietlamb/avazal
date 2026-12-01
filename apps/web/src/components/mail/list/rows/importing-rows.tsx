import { List } from "@avazal/ui/components/list/list";
import { PlaceholderThreadRow } from "@/components/mail/list/rows/placeholder-thread-row";
import { PLACEHOLDER_ROWS } from "@/mail/list/placeholder-rows";

const FADE = ["opacity-100", "opacity-66", "opacity-33"] as const;

export function ImportingRows() {
  return (
    <List.Skeleton
      className="px-2 pb-2"
      density="compact"
      label="Importing threads"
    >
      {FADE.map((fade, index) => {
        const thread = PLACEHOLDER_ROWS[index];
        return thread === undefined ? null : (
          <PlaceholderThreadRow
            className={fade}
            key={thread.id}
            thread={thread}
          />
        );
      })}
    </List.Skeleton>
  );
}
