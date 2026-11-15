import { CopyButton } from "@avazal/ui/components/buttons/copy-button";

export function CodeBlockHeader({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string | null;
}) {
  return (
    <div
      className="flex h-8 items-center justify-between gap-2 border-border-subtle border-b pr-1.5 pl-3"
      data-code-header=""
    >
      <span className="truncate font-mono text-2xs text-ink-subtle">
        {language ?? "text"}
      </span>
      <CopyButton label="Copy code" size="inline" value={code} />
    </div>
  );
}
