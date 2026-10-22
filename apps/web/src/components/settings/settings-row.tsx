import type { ReactNode } from "react";

export function SettingsRow({
  action,
  children,
  control,
  description,
  htmlFor,
  leading,
  status,
  title,
}: {
  readonly action?: ReactNode;
  readonly children?: ReactNode;
  readonly control?: ReactNode;
  readonly description?: ReactNode;
  readonly htmlFor?: string;
  readonly leading?: ReactNode;
  readonly status?: ReactNode;
  readonly title: ReactNode;
}) {
  const Title = htmlFor ? "label" : "span";
  return (
    <div className="flex flex-col gap-3 px-4 py-2">
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        {leading}
        <div className="flex min-w-[min(100%,12rem)] flex-1 flex-col">
          <Title
            className="truncate text-ink-secondary text-label leading-5"
            htmlFor={htmlFor}
          >
            {title}
          </Title>
          {description ? (
            <span className="text-ink-faint text-xs leading-4">
              {description}
            </span>
          ) : null}
        </div>
        {control === undefined ? null : (
          <div className="ml-auto flex min-w-0 items-center">{control}</div>
        )}
        {action === undefined ? null : (
          <div className="flex min-h-6 shrink-0 items-center sm:w-26 sm:justify-end">
            {action}
          </div>
        )}
        {status === undefined ? null : (
          <div className="flex min-h-6 shrink-0 items-center sm:w-32 sm:justify-end">
            {status}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
