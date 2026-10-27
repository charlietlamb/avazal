import { cn } from "@avazal/ui/lib/utils";
import { GlobeSimpleIcon } from "@phosphor-icons/react";
import { parseCrossLink } from "@/chat/cross-link";
import { linkLabel } from "@/chat/link-label";
import { CrossLinkPill } from "@/components/chat/cross-link-pill";
import { PILL_ICON, PillLabel } from "@/components/chat/inline-pill";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { PILL } from "@/components/chat/rich/pill-styles";

export function LinkInline({ inline }: InlineProps<"Link">) {
  const { url } = inline;
  const text = inline.text ?? null;
  const link = parseCrossLink(url, globalThis.location?.host ?? null);
  if (link !== null) {
    return <CrossLinkPill link={link} />;
  }
  const { label, detail } = linkLabel(url, text);
  return (
    <a
      className={cn(PILL, "max-w-80")}
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <GlobeSimpleIcon className={PILL_ICON} weight="bold" />
      <PillLabel detail={detail}>{label}</PillLabel>
    </a>
  );
}
