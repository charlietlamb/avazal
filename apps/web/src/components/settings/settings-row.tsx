import type { ReactNode } from "react";

export function SettingsRow({
  children,
  description,
  htmlFor,
  leading,
  title,
}: {
  readonly children?: ReactNode;
  readonly description?: ReactNode;
  readonly htmlFor?: string;
  readonly leading?: ReactNode;
  readonly title: ReactNode;
}) {
  const Title = htmlFor ? "label" : "span";
  return (
    <div className="flex min-h-[60px] flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5">
      {leading}
      <div className="flex min-w-[min(100%,10rem)] flex-1 flex-col gap-0.5">
        <Title
          className="truncate font-medium text-[13px] text-ink leading-5"
          htmlFor={htmlFor}
        >
          {title}
        </Title>
        {description ? (
          <span className="text-ink-muted text-xs leading-4">
            {description}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}
