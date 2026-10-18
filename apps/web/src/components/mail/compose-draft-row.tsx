import type { Draft } from "@avazal/schema/mail";
import { Link } from "@tanstack/react-router";
import { summarizeCompose } from "@/mail/compose-summary";

export function ComposeDraftRow({
  draft,
  selected,
}: {
  readonly draft: Draft;
  readonly selected: boolean;
}) {
  const summary = summarizeCompose(draft);
  return (
    <Link
      aria-current={selected ? "true" : undefined}
      className="flex flex-col gap-[3px] rounded-lg px-3 py-2.5 hover:bg-selected/60 aria-[current=true]:bg-selected"
      params={{ view: "drafts" }}
      search={{ draft: draft.id }}
      to="/mail/$view/compose"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="size-1.5 shrink-0" />
        <span className="truncate font-medium text-[13px] text-ink-secondary leading-4">
          {summary.to}
        </span>
      </span>
      <span className="truncate pl-3.5 text-[13px] text-ink-secondary leading-[18px]">
        {summary.subject}
      </span>
      <span className="truncate pl-3.5 text-ink-faint text-xs leading-4">
        {summary.preview}
      </span>
    </Link>
  );
}
