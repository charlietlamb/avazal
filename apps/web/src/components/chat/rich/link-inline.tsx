import { Avatar } from "@avazal/ui/components/avatar";
import { Pill } from "@avazal/ui/components/pill";
import { pillClass } from "@avazal/ui/lib/pill";
import { GlobeSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { chatLinkTarget } from "@/chat/chat-link-target";
import { parseCrossLink } from "@/chat/cross-link";
import { linkLabel } from "@/chat/link-label";
import { CrossLinkPill } from "@/components/chat/cross-link-pill";
import { MessageLinkPill } from "@/components/chat/message-link-pill";
import type { InlineProps } from "@/components/chat/rich/inline-props";

const FAVICON_SIZE = 64;

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
};

function LinkFavicon({ url }: { readonly url: string }) {
  const [failed, setFailed] = useState(false);
  const host = hostOf(url);
  if (host === null || failed) {
    return <Pill.Icon render={<GlobeSimpleIcon weight="bold" />} />;
  }
  return (
    <Avatar className="size-3.5 rounded-xs after:hidden" size={16}>
      <Avatar.Image
        alt=""
        className="object-contain"
        onLoadingStatusChange={(status) => setFailed(status === "error")}
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${FAVICON_SIZE}`}
      />
    </Avatar>
  );
}

export function LinkInline({ inline }: InlineProps<"Link">) {
  const { url } = inline;
  const text = inline.text ?? null;
  const target = chatLinkTarget(url, globalThis.location?.host ?? null);
  if (target !== null) {
    return <MessageLinkPill target={target} text={text} url={url} />;
  }
  const link = parseCrossLink(url, globalThis.location?.host ?? null);
  if (link !== null) {
    return <CrossLinkPill link={link} />;
  }
  const { label, detail } = linkLabel(url, text);
  return (
    <a
      className={pillClass({ variant: "inline" }, "max-w-[min(100%,20rem)]")}
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <LinkFavicon url={url} />
      <Pill.Label>{label}</Pill.Label>
      {detail === null ? null : <Pill.Detail>{detail}</Pill.Detail>}
    </a>
  );
}
