import { CodeBlock } from "@avazal/ui/components/code/code-block";
import { formatJson } from "@avazal/ui/lib/text/format-json";
import { cn } from "@avazal/ui/lib/utils";

export function JsonBlock({
  className,
  value,
}: {
  readonly className?: string;
  readonly value: unknown;
}) {
  const { code, language } = formatJson(value);
  return (
    <CodeBlock
      className={cn("max-h-120", className)}
      code={code}
      language={language}
    />
  );
}
