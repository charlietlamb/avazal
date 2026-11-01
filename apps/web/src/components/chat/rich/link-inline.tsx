import { Avatar } from "@avazal/ui/components/avatar";
import { Pill } from "@avazal/ui/components/pill";
import { pillClass } from "@avazal/ui/lib/pill";
import { GlobeSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { linkLabel } from "@/chat/link-label";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { useLinkTitle } from "@/components/chat/rich/link-titles";
import { ObjectPill } from "@/objects/object-pill";
import { refOf } from "@/objects/ref-queries";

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
  const title = useLinkTitle(url);
  const ref = refOf(url);
  if (ref !== null) {
    return (
      <ObjectPill
        fallbackIcon={<LinkFavicon url={url} />}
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
      <LinkFavicon url={url} />
      <Pill.Label>{label}</Pill.Label>
      {detail === null ? null : <Pill.Detail>{detail}</Pill.Detail>}
    </a>
  );
}
