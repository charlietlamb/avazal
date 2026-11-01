import { Fragment } from "react";
import { plainSegments } from "@/mail/plain-links";
import {
  openObjectOnClick,
  useOpenObjectLink,
} from "@/objects/use-open-object-link";

export function PlainText({ text }: { readonly text: string }) {
  const openLink = openObjectOnClick(useOpenObjectLink());
  return plainSegments(text).map((segment) =>
    segment.kind === "link" ? (
      <a
        className="text-ink underline underline-offset-2"
        href={segment.href}
        key={segment.start}
        onClick={openLink}
        rel="noopener noreferrer"
        target="_blank"
      >
        {segment.text}
      </a>
    ) : (
      <Fragment key={segment.start}>{segment.text}</Fragment>
    )
  );
}
