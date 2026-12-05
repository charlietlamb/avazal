import { cn } from "@avazal/ui/lib/utils";

const SIZE = {
  20: {
    tile: "size-5 rounded-sm",
    mark: "size-2 rounded-xs shadow-[inset_0_0_0_2px_var(--color-background)]",
  },
  28: {
    tile: "size-7 rounded-md",
    mark: "size-2.75 rounded-xs shadow-[inset_0_0_0_2.5px_var(--color-background)]",
  },
  40: {
    tile: "size-10 rounded-lg",
    mark: "size-4 rounded-[5px] shadow-[inset_0_0_0_3.5px_var(--color-background)]",
  },
} as const;

export function WorkspaceIcon({
  logo,
  size = 28,
}: {
  readonly logo: string | null;
  readonly size?: keyof typeof SIZE;
}) {
  if (logo) {
    return (
      <img
        alt=""
        className={cn("shrink-0 object-cover", SIZE[size].tile)}
        height={size}
        src={logo}
        width={size}
      />
    );
  }
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center bg-ink",
        SIZE[size].tile
      )}
    >
      <div className={cn("shrink-0", SIZE[size].mark)} />
    </div>
  );
}
