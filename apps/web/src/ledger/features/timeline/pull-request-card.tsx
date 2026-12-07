import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function PullRequestCard({
  url,
  className,
  children,
}: {
  readonly url: string | undefined;
  readonly className: string;
  readonly children: ReactNode;
}) {
  return url?.startsWith("https://") ? (
    <a
      className={cn(
        "cursor-pointer outline-none hover:bg-alpha-4 focus-visible:outline-1 focus-visible:outline-ink focus-visible:outline-solid focus-visible:outline-offset-2",
        className
      )}
      href={url}
      rel="noreferrer"
      target="_blank"
    >
      {children}
    </a>
  ) : (
    <div className={className}>{children}</div>
  );
}
