import {
  InlineCode,
  Markdown as SharedMarkdown,
} from "@avazal/ui/components/markdown/markdown";
import type { ReactNode } from "react";
import { isFilePath } from "@/agents/run-format";
import { FilePath } from "@/components/agents/thread/file-path";

function RunCode({ text }: { readonly text: string }) {
  return isFilePath(text) ? (
    <FilePath path={text} />
  ) : (
    <InlineCode text={text} />
  );
}

export function Markdown({
  tail,
  text,
}: {
  readonly tail?: ReactNode;
  readonly text: string;
}) {
  return <SharedMarkdown code={RunCode} tail={tail} text={text} />;
}
