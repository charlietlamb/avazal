import { CopyButton } from "@avazal/ui/components/buttons/copy-button";

export function CodeBlockBar({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string | null;
}) {
  return (
    <>
      <CopyButton
        className="absolute top-1.5 right-1.5"
        label="Copy code"
        size="inline"
        value={code}
      />
      {language === null ? null : (
        <span
          className="truncate text-2xs text-ink-subtle leading-4"
          data-code-header=""
        >
          {language}
        </span>
      )}
    </>
  );
}
