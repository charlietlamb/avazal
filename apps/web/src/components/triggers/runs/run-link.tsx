import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { RunLink as RunDestinationLink } from "@/triggers/triggers-backend";

export function RunLink({
  children,
  destination,
  ...props
}: {
  readonly "aria-label"?: string;
  readonly children?: ReactNode;
  readonly className?: string;
  readonly destination: RunDestinationLink;
}) {
  return "href" in destination ? (
    <a href={destination.href} rel="noreferrer" target="_blank" {...props}>
      {children}
    </a>
  ) : (
    <Link {...destination.to} {...props}>
      {children}
    </Link>
  );
}
