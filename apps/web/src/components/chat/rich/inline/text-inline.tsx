import { Fragment } from "react";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";
import { styleClass } from "@/components/chat/rich/inline/text-style";
import { LinkInline } from "@/components/chat/rich/links/link-inline";
import { linkSegments } from "@/lib/links/linkify";
import { refOf } from "@/objects/ref-queries";

const PARAGRAPH_BREAK = "\n\n";

const withRefLinks = (text: string) =>
  linkSegments(text).map((segment) =>
    segment.kind === "link" && refOf(segment.href) !== null ? (
      <LinkInline
        inline={{ _tag: "Link", url: segment.href }}
        key={segment.start}
      />
    ) : (
      <Fragment key={segment.start}>{segment.text}</Fragment>
    )
  );

export function TextInline({ inline }: InlineProps<"Text">) {
  const body = inline.style?.code ? (text: string) => text : withRefLinks;
  const [first = "", ...rest] = inline.text.split(PARAGRAPH_BREAK);
  return (
    <span className={styleClass(inline.style)}>
      {body(first)}
      {rest.map((paragraph, at) => (
        <Fragment key={`paragraph:${at}`}>
          <span className="block h-1.25" data-paragraph-break="" />
          {body(paragraph)}
        </Fragment>
      ))}
    </span>
  );
}
