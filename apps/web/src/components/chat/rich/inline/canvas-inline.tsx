import { slackFileDeepLink } from "@avazal/schema/refs/parsers/slack";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { LockSimpleIcon } from "@phosphor-icons/react";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { ObjectPill } from "@/objects/object-pill";

export const PRIVATE_CANVAS = {
  icon: (
    <InlineRef.Icon>
      <LockSimpleIcon weight="bold" />
    </InlineRef.Icon>
  ),
  label: "Private canvas",
};

export function CanvasInline({ inline: { fileId } }: InlineProps<"Canvas">) {
  return (
    <ObjectPill
      fallbackIcon={null}
      objectRef={{ _tag: "RemoteFile", provider: "slack", fileId }}
      text={null}
      unavailable={PRIVATE_CANVAS}
      url={slackFileDeepLink(fileId)}
    />
  );
}
