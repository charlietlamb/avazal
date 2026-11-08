import { cn } from "@avazal/ui/lib/utils";
import { useLayoutEffect, useRef, useState } from "react";

export function useVideoHost() {
  const [host] = useState(() => {
    if (typeof document === "undefined") {
      return null;
    }
    const node = document.createElement("div");
    node.className = "size-full";
    return node;
  });
  return host;
}

export function VideoHostOutlet({
  active,
  className,
  host,
}: {
  readonly active: boolean;
  readonly className?: string;
  readonly host: HTMLDivElement | null;
}) {
  const slot = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (active && host !== null && slot.current !== null) {
      slot.current.appendChild(host);
    }
  }, [active, host]);
  return <div className={cn("size-full", className)} ref={slot} />;
}
