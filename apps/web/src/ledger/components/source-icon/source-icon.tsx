import { cn } from "@avazal/ui/lib/utils";
import type { SourceKind } from "@/ledger/api/contract/source";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  githubGlyph,
  gmailGlyph,
  intercomGlyph,
  linearGlyph,
  notionGlyph,
  pagerdutyGlyph,
  sentryGlyph,
  slackGlyph,
  stripeGlyph,
  vercelGlyph,
  webhookGlyph,
  zendeskGlyph,
} from "@/ledger/components/icon/glyphs/source-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

const CAPY_LOGO = "/sources/capy.png";

const BRAND_GLYPH: Readonly<Record<Exclude<SourceKind, "capy">, Glyph>> = {
  slack: slackGlyph,
  github: githubGlyph,
  linear: linearGlyph,
  vercel: vercelGlyph,
  webhook: webhookGlyph,
  sentry: sentryGlyph,
  notion: notionGlyph,
  stripe: stripeGlyph,
  intercom: intercomGlyph,
  pagerduty: pagerdutyGlyph,
  zendesk: zendeskGlyph,
  gmail: gmailGlyph,
};

const webhookStroke = (size: number) => (size > 14 ? 1.3 : 1.4);

export function SourceIcon({
  kind,
  logo,
  size = 16,
  className,
}: {
  readonly kind: SourceKind;
  readonly logo?: string;
  readonly size?: number;
  readonly className?: string;
}) {
  if (kind === "capy" || logo) {
    return (
      <img
        alt=""
        className={cn("shrink-0 object-cover", className)}
        height={size}
        src={kind === "capy" ? CAPY_LOGO : logo}
        width={size}
      />
    );
  }
  return (
    <Icon
      className={className}
      glyph={BRAND_GLYPH[kind]}
      size={size}
      strokeWidth={webhookStroke(size)}
    />
  );
}
