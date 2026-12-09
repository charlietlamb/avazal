import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function LandingHero({
  title,
  body,
  className,
  children,
}: {
  readonly title: ReactNode;
  readonly body?: string | null;
  readonly className?: string;
  readonly children?: ReactNode;
}) {
  return (
    <section
      className={cn("flex max-w-200 flex-col items-start gap-11", className)}
    >
      <div className="flex flex-col gap-4">
        <h1 className="font-display font-medium text-display-sm text-ink tracking-display-sm sm:text-display">
          {title}
        </h1>
        {body ? (
          <p className="max-w-140 text-pretty text-lead text-muted-foreground">
            {body}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
