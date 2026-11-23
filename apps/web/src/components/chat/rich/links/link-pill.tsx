import { isSlackCanvasUrl } from "@avazal/schema/refs/parsers/slack";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { inlineRefClass } from "@avazal/ui/lib/text/inline-ref";
import { useQuery } from "@tanstack/react-query";
import { linkLabel, needsTitle } from "@/chat/media/links/link-label";
import { linkTitleQuery } from "@/chat/media/links/link-title-queries";
import { PRIVATE_CANVAS } from "@/components/chat/rich/inline/canvas-inline";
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
        fallbackIcon={
          <InlineRef.Icon>
            <LinkFavicon url={url} />
          </InlineRef.Icon>
        }
        objectRef={ref}
        text={text}
        unavailable={isSlackCanvasUrl(url) ? PRIVATE_CANVAS : undefined}
        url={url}
      />
    );
  }
  const { label, detail } = linkLabel(url, text, title);
  return (
    <a
      className={inlineRefClass()}
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <InlineRef.Icon>
        <LinkFavicon url={url} />
      </InlineRef.Icon>
      <InlineRef.Label>{label}</InlineRef.Label>
      {detail === null ? null : <InlineRef.Detail>{detail}</InlineRef.Detail>}
    </a>
  );
}
