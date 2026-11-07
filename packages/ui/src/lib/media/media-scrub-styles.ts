export type MediaScrubLook = "video" | "audio";

interface ScrubLook {
  readonly buffer: string;
  readonly fill: string;
  readonly thumb: string;
  readonly track: string;
}

export const MEDIA_SCRUB_LOOKS: Readonly<Record<MediaScrubLook, ScrubLook>> = {
  video: {
    track: "bg-media-ink/25",
    buffer: "bg-media-ink/35",
    fill: "bg-media-ink",
    thumb: "bg-media-ink group-focus-visible/scrub:ring-media-ink/70",
  },
  audio: {
    track: "bg-line-strong",
    buffer: "bg-ink-faint/40",
    fill: "bg-ink",
    thumb: "bg-ink group-focus-visible/scrub:ring-ring/30",
  },
};
