import type { RelatedLink } from "@avazal/schema/ambient/api";
import { cn } from "@avazal/ui/lib/utils";
import { LinkSimpleIcon, XIcon } from "@phosphor-icons/react";
import type { PillUndo } from "@/ambient/ambient-pill";
import {
  AMBIENT_LINK,
  AmbientChip,
} from "@/components/chat/message/ambient/ambient-chip";
import { objectKind } from "@/objects/object-kinds";
import {
  openObjectOnClick,
  useOpenObjectLink,
} from "@/objects/use-open-object-link";

export function AmbientLinkPill({
  link: { target },
  onUndo,
  undo,
}: {
  readonly link: RelatedLink;
  readonly onUndo: (undo: PillUndo) => void;
  readonly undo: PillUndo;
}) {
  const open = useOpenObjectLink();
  const issue = target._tag === "LinearIssue";
  const label = issue ? target.identifier : objectKind(target).label(target);
  return (
    <AmbientChip
      className="focus-within:pr-0.75 hover:pr-0.75"
      data-ambient-pill="link"
      lead={
        <LinkSimpleIcon
          aria-hidden
          className="size-2.5 shrink-0 text-ink-faint"
          weight="bold"
        />
      }
      trail={
        <button
          aria-label={undo._tag}
          className="relative ml-0.5 hidden size-3.5 shrink-0 items-center justify-center rounded-sm bg-chip text-ink-secondary outline-none hover:bg-alpha-8 group-focus-within/ambient:flex group-hover/ambient:flex"
          onClick={() => onUndo(undo)}
          type="button"
        >
          <XIcon className="size-2" weight="bold" />
        </button>
      }
    >
      <a
        className={cn(AMBIENT_LINK, issue && "font-mono")}
        href={target.url}
        onClick={openObjectOnClick(open)}
      >
        {label}
      </a>
    </AmbientChip>
  );
}
