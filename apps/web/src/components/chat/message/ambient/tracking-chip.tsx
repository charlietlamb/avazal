import {
  CheckIcon,
  EyeIcon,
  type Icon,
  LinkSimpleIcon,
  PencilSimpleIcon,
} from "@phosphor-icons/react";
import {
  AMBIENT_LINK,
  AmbientChip,
} from "@/components/chat/message/ambient/ambient-chip";
import type { TrackingChipKind } from "@/components/chat/message/ambient/tracking-pill-state";

const ICONS: Record<TrackingChipKind, Icon> = {
  claimed: EyeIcon,
  shipped: LinkSimpleIcon,
  told: CheckIcon,
  done: CheckIcon,
  waiting: PencilSimpleIcon,
};

export function TrackingChip({
  href,
  kind,
  label,
}: {
  readonly href: string | null;
  readonly kind: TrackingChipKind;
  readonly label: string;
}) {
  const Lead =
    kind === "claimed" && href !== null ? LinkSimpleIcon : ICONS[kind];
  return (
    <AmbientChip
      data-ambient-pill={kind}
      lead={
        <Lead
          aria-hidden
          className="size-2.5 shrink-0 text-ink-faint"
          weight="bold"
        />
      }
    >
      {href === null ? (
        label
      ) : (
        <a
          className={AMBIENT_LINK}
          href={href}
          rel="noreferrer"
          target="_blank"
        >
          {label}
        </a>
      )}
    </AmbientChip>
  );
}
