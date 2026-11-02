import { Avatar } from "@avazal/ui/components/avatar";
import { Pill } from "@avazal/ui/components/pill";
import { pillClass } from "@avazal/ui/lib/pill";
import { GlobeSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useState } from "react";
import { linkLabel, needsTitle } from "@/chat/link-label";
import { linkIconUrl } from "@/chat/link-media";
import { linkTitleQuery } from "@/chat/link-title-queries";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { useLinkTask } from "@/components/chat/rich/link-tasks";
import { useLinkTitle } from "@/components/chat/rich/link-titles";
import { TaskLinkPill } from "@/components/chat/rich/task-link-pill";
import { ObjectPill } from "@/objects/object-pill";
import { refOf } from "@/objects/ref-queries";

function LinkFavicon({ url }: { readonly url: string }) {
  const [failed, setFailed] = useState(false);
  const scheme = useTheme().resolvedTheme === "dark" ? "dark" : "light";
  const src = linkIconUrl(url, scheme);
  if (src === null || failed) {
    return <Pill.Icon render={<GlobeSimpleIcon weight="bold" />} />;
  }
  return (
    <Avatar className="size-3.5 rounded-xs after:hidden" size={16}>
      <Avatar.Image
        alt=""
        className="object-contain"
        onLoadingStatusChange={(status) => setFailed(status === "error")}
        src={src}
      />
    </Avatar>
  );
}

export function LinkInline({ inline }: InlineProps<"Link">) {
  const { url } = inline;
  const text = inline.text ?? null;
  const previewTitle = useLinkTitle(url);
  const task = useLinkTask(url);
  const ref = refOf(url);
  const fetched = useQuery(
    linkTitleQuery(
      task === null &&
        ref === null &&
        previewTitle === null &&
        needsTitle(url, text)
        ? url
        : null
    )
  );
  const title = previewTitle ?? fetched.data ?? null;
  if (task !== null) {
    return <TaskLinkPill {...task} />;
  }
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
