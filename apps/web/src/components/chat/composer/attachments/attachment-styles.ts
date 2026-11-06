const TILE_ROOT = "group/tile relative shrink-0 rounded-md";

export const MEDIA_TILE = `${TILE_ROOT} size-12 overflow-hidden bg-alpha-4`;

export const FILE_CARD = `${TILE_ROOT} flex h-12 w-44 items-center gap-2 overflow-hidden bg-alpha-4 px-2 transition-colors hover:bg-alpha-8 @max-[22rem]:w-38`;

export const TILE_COVER =
  "absolute inset-0 z-10 rounded-md outline-none ring-1 ring-inset transition-shadow focus-visible:ring-2 focus-visible:ring-ring";

export const TILE_RING = {
  ready: "ring-border-subtle group-hover/tile:ring-line-strong",
  failed: "ring-destructive/30",
} as const;

export const TILE_SCRIM =
  "absolute inset-0 flex items-center justify-center bg-media-scrim font-medium text-media-ink text-xs tabular-nums";

export const TILE_TEXT_BUTTON =
  "relative z-20 rounded-xs font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring";
