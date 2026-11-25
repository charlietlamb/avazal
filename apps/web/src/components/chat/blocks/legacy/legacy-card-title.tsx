import { cn } from "@avazal/ui/lib/utils";
import { cardTitle } from "@/chat/app-content/legacy-card-view";
import { LegacyStatusDot } from "@/components/chat/blocks/legacy/legacy-status-dot";
import { CARD_TITLE } from "@/components/chat/files/attachment-source";

export function LegacyCardTitle({
  color,
  title,
  url,
}: {
  readonly color: string | null;
  readonly title: string;
  readonly url: string | null;
}) {
  const { ref, name } = cardTitle(title);
  return (
    <span className="flex min-w-0 items-baseline gap-2">
      {color === null ? null : (
        <LegacyStatusDot className="-translate-y-0.5" color={color} />
      )}
      <a
        className={cn(
          CARD_TITLE,
          "line-clamp-2 min-w-0 decoration-ink-ghost underline-offset-3 hover:underline"
        )}
        href={url ?? undefined}
        rel="noreferrer"
        target="_blank"
      >
        {ref === null ? null : (
          <>
            <span className="font-mono font-normal text-ink-faint text-label">
              {ref}
            </span>{" "}
          </>
        )}
        {name}
      </a>
    </span>
  );
}
