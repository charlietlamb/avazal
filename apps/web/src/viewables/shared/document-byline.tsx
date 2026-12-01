import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { avatarToneFor } from "@avazal/ui/lib/styles/avatar-styles";
import { initials } from "@avazal/ui/lib/text/initials";
import { monthDay } from "@avazal/ui/lib/time/time-label";

/* Paper P1 · A: who made it and when it last changed, under the title. */
export function DocumentByline({
  author,
  updatedAt,
}: {
  readonly author: string | null;
  readonly updatedAt: Date | null;
}) {
  if (author === null && updatedAt === null) {
    return null;
  }
  return (
    <div
      className="flex h-4.5 items-center gap-2 text-label leading-4.5"
      data-document-byline=""
    >
      {author === null ? null : (
        <>
          <Avatar size={18}>
            <Avatar.Fallback tone={avatarToneFor(author)}>
              {initials(author, "", 1)}
            </Avatar.Fallback>
          </Avatar>
          <span className="truncate text-ink-secondary">{author}</span>
        </>
      )}
      {updatedAt === null ? null : (
        <span className="shrink-0 text-ink-faint">
          Updated {monthDay(updatedAt)}
        </span>
      )}
    </div>
  );
}
