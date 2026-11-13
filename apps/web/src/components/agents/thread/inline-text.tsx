import { parseInline } from "@/agents/run-inline";

export function InlineText({ text }: { readonly text: string }) {
  return parseInline(text).map((part) => {
    switch (part.kind) {
      case "code":
        return (
          <code
            className="rounded-xs bg-chip px-1 font-mono text-[0.92em] text-ink"
            key={`code:${part.text}`}
          >
            {part.text}
          </code>
        );
      case "link":
        return (
          <a
            className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
            href={part.href}
            key={`link:${part.href}`}
            rel="noreferrer noopener"
            target="_blank"
          >
            {part.text}
          </a>
        );
      default:
        return part.text;
    }
  });
}
