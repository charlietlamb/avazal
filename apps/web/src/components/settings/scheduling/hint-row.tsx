import type { ReactNode } from "react";

export function HintRow({
  control,
  hint,
  htmlFor,
  title,
}: {
  readonly control: ReactNode;
  readonly hint?: string;
  readonly htmlFor?: string;
  readonly title: string;
}) {
  const Title = htmlFor ? "label" : "span";
  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-4 px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Title
          className="shrink-0 text-ink-secondary text-label leading-5"
          htmlFor={htmlFor}
        >
          {title}
        </Title>
        {hint ? (
          <span className="truncate text-ink-subtle text-xs leading-4">
            {hint}
          </span>
        ) : null}
      </div>
      {control}
    </div>
  );
}
