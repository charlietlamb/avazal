import { Pill } from "@avazal/ui/components/pill";
import { pillClass } from "@avazal/ui/lib/pill";
import { GlobeSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { linkLabel, needsTitle } from "@/chat/link-label";
import { linkTitleQuery } from "@/chat/link-title-queries";
import { LinkFavicon } from "@/components/chat/link-favicon";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { useLinkTitle } from "@/components/chat/rich/link-titles";
import { ObjectPill } from "@/objects/object-pill";
import { refOf } from "@/objects/ref-queries";

const GLOBE = <Pill.Icon render={<GlobeSimpleIcon weight="bold" />} />;

export function LinkInline({ inline }: InlineProps<"Link">) {
  const { url } = inline;
  const text = inline.text ?? null;
  const previewTitle = useLinkTitle(url);
  const ref = refOf(url);
  const fetched = useQuery(
    linkTitleQuery(
      ref === null && previewTitle === null && needsTitle(url, text)
        ? url
        : null
    )
  );
  const title = previewTitle ?? fetched.data ?? null;
  if (ref !== null) {
    return (
      <ObjectPill
        fallbackIcon={<LinkFavicon fallback={GLOBE} url={url} />}
        objectRef={ref}
        text={text}
        url={url}
      />
    );
  }
  const { label, detail } = linkLabel(url, text, title);
  return (
    <a
      className={pillClass({ variant: "inline" }, "max-w-[min(100%,20rem)]")}
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <LinkFavicon fallback={GLOBE} url={url} />
      <Pill.Label>{label}</Pill.Label>
      {detail === null ? null : <Pill.Detail>{detail}</Pill.Detail>}
    </a>
  );
}
