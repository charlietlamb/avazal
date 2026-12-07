import { KbdChord } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import type { SourceKind } from "@/ledger/api/contract/source";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";

const OPEN_IN: Partial<Record<SourceKind, string>> = {
  github: "Open on GitHub",
  gmail: "Open in Gmail",
  linear: "Open in Linear",
};

export function InboxOpen({
  href,
  kind,
}: {
  readonly href: string;
  readonly kind: SourceKind;
}) {
  return (
    <a
      className={cn(BUTTON_BASE, BUTTON_VARIANT.primary, "gap-2 px-3")}
      href={href}
      rel="noopener"
      target="_blank"
    >
      {OPEN_IN[kind] ?? "Open in Slack"}
      <KbdChord
        className="text-primary-foreground/65 text-xs/4"
        keys="mod+enter"
        variant="brand-label"
      />
    </a>
  );
}
