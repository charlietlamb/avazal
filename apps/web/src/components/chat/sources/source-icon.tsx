import { cn } from "@avazal/ui/lib/utils";

export function SourceIcon({
  className,
  url,
}: {
  readonly className: string;
  readonly url: string | null;
}) {
  return url === null ? (
    <span className={cn("shrink-0 bg-chip", className)} />
  ) : (
    <img
      alt=""
      className={cn("shrink-0 object-cover", className)}
      height={16}
      src={url}
      width={16}
    />
  );
}
