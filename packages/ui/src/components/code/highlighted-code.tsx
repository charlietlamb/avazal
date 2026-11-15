import { useHighlightedCode } from "@avazal/ui/hooks/use-highlighted-code";

export function HighlightedCode({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string | null;
}) {
  const lines = useHighlightedCode(code, language);
  return lines.map((line, index) => (
    <span data-line="" key={`line:${index}`}>
      <span>
        {line.map((run, at) => (
          <span
            data-tone={run.tone === "plain" ? undefined : run.tone}
            key={`run:${at}`}
          >
            {run.text}
          </span>
        ))}
        {index < lines.length - 1 ? "\n" : null}
      </span>
    </span>
  ));
}
