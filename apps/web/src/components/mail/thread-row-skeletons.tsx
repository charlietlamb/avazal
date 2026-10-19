import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { ThreadRow } from "@/components/mail/thread-row";
import { PLACEHOLDER_ROWS } from "@/mail/placeholder-rows";

const PLACEHOLDER_NOW = new Date(0);

export function ThreadRowSkeletons() {
  return (
    <SkeletonScope>
      <ul aria-label="Loading threads" className="flex flex-col" role="status">
        {PLACEHOLDER_ROWS.map((thread) => (
          <ThreadRow
            cursorShown={false}
            hiddenLabel={null}
            key={thread.id}
            labels={[]}
            now={PLACEHOLDER_NOW}
            placeholder
            selected={false}
            thread={thread}
          />
        ))}
      </ul>
    </SkeletonScope>
  );
}
