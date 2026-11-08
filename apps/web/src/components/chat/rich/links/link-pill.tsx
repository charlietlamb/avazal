import { Pill } from "@avazal/ui/components/pill/pill";
import { pillClass } from "@avazal/ui/lib/pill";
import { useQuery } from "@tanstack/react-query";
import { linkLabel, needsTitle } from "@/chat/media/links/link-label";
import { linkTitleQuery } from "@/chat/media/links/link-title-queries";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { LinkFavicon } from "@/components/chat/rich/links/link-favicon";
import { useLinkTask } from "@/components/chat/rich/links/link-tasks";
import { useLinkTitle } from "@/components/chat/rich/links/link-titles";
import { TaskLinkPill } from "@/components/chat/rich/links/task-link-pill";
import { ObjectPill } from "@/objects/object-pill";
import { refOf } from "@/objects/ref-queries";

export function LinkPill({ inline }: InlineProps<"Link">) {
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
