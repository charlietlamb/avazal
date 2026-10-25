import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const ROW_VARIANTS = {
  default: {
    row: "gap-3 py-2",
    header: "min-h-8 gap-x-3",
    title: "text-ink-secondary",
  },
  preferences: { row: "gap-2 py-3", header: "gap-x-4", title: "text-ink" },
} as const;

export type SettingsRowVariant = keyof typeof ROW_VARIANTS;

export function SettingsRow({
  action,
  children,
  control,
  description,
  htmlFor,
  leading,
  status,
  title,
  variant = "default",
}: {
  readonly action?: ReactNode;
  readonly children?: ReactNode;
  readonly control?: ReactNode;
  readonly description?: ReactNode;
  readonly htmlFor?: string;
  readonly leading?: ReactNode;
  readonly status?: ReactNode;
  readonly title: ReactNode;
  readonly variant?: SettingsRowVariant;
}) {
  const Title = htmlFor ? "label" : "span";
  const styles = ROW_VARIANTS[variant];
  return (
    <div className={cn("flex flex-col px-4", styles.row)}>
      <div className={cn("flex flex-wrap items-center gap-y-2", styles.header)}>
        {leading}
        <div className="flex min-w-[min(100%,12rem)] flex-1 flex-col">
          <Title
            className={cn("truncate text-label leading-5", styles.title)}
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
