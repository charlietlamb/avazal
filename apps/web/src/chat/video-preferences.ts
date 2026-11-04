import { MEDIA_RATES } from "@avazal/ui/lib/media-rates";

export interface VideoPreferences {
  readonly muted: boolean;
  readonly rate: number;
  readonly volume: number;
}

export const DEFAULT_VIDEO_PREFERENCES: VideoPreferences = {
  muted: false,
  rate: 1,
  volume: 1,
};

const KEY = "avazal:video-player";

const isRate = (value: unknown): value is number =>
  MEDIA_RATES.some((rate) => rate === value);

const isVolume = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 1;

export const parseVideoPreferences = (raw: string | null): VideoPreferences => {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (typeof value !== "object" || value === null) {
      return DEFAULT_VIDEO_PREFERENCES;
    }
    const saved = value as Record<string, unknown>;
    return {
      muted:
        typeof saved.muted === "boolean"
          ? saved.muted
          : DEFAULT_VIDEO_PREFERENCES.muted,
      rate: isRate(saved.rate) ? saved.rate : DEFAULT_VIDEO_PREFERENCES.rate,
      volume: isVolume(saved.volume)
        ? saved.volume
        : DEFAULT_VIDEO_PREFERENCES.volume,
    };
  } catch {
    return DEFAULT_VIDEO_PREFERENCES;
  }
};

export const readVideoPreferences = () => {
  try {
    return parseVideoPreferences(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_VIDEO_PREFERENCES;
  }
};

export const saveVideoPreferences = (preferences: VideoPreferences) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    /* Storage can be blocked; playback still works with defaults. */
  }
};
