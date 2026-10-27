import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { LinkTarget } from "@/chat/provider-links";
import { ChatSourceMark } from "@/components/chat/chat-source-mark";
import { HeaderActions } from "@/components/chat/header-actions";

export interface HeaderSource {
  readonly name: string | null;
  readonly to: LinkTarget;
}

export function HeaderBar({
  bell = true,
  children,
  end,
  more,
  source,
}: {
  readonly bell?: boolean;
  readonly children: ReactNode;
  readonly end?: ReactNode;
  readonly more?: ReactNode;
  readonly source: HeaderSource;
}) {
  return (
    <header className="flex h-8 shrink-0 items-center gap-0.5 border-border border-b pr-3 pl-5">
      <ChatSourceMark className="mr-1" name={source.name} to={source.to} />
      {children}
      {end}
      <HeaderActions bell={bell} label="More" more={more} />
    </header>
  );
}

export function HeaderNote({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1 truncate pl-1.5 text-2xs text-ink-subtle leading-3.5",
        className
      )}
    >
      {children}
    </span>
  );
}
