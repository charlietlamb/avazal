import { MEDIA_RATES } from "@avazal/ui/lib/media/media-rates";
import { Option, Schema } from "effect";
import { storedSchema } from "@/lib/storage/stored-schema";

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

const Saved = Schema.partial(
  Schema.Struct({
    muted: Schema.Unknown,
    rate: Schema.Unknown,
    volume: Schema.Unknown,
  })
);

const stored = storedSchema(KEY, Saved, {});

const orDefault =
  <A, I, B>(schema: Schema.Schema<A, I>, fallback: B) =>
  (value: unknown): A | B =>
    Option.getOrElse(Schema.decodeUnknownOption(schema)(value), () => fallback);

const muted = orDefault(Schema.Boolean, DEFAULT_VIDEO_PREFERENCES.muted);
const rate = orDefault(
  Schema.Literal(...MEDIA_RATES),
  DEFAULT_VIDEO_PREFERENCES.rate
);
const volume = orDefault(
  Schema.Number.pipe(Schema.between(0, 1)),
  DEFAULT_VIDEO_PREFERENCES.volume
);

export const readVideoPreferences = (): VideoPreferences => {
  const saved = stored.read();
  return {
    muted: muted(saved.muted),
    rate: rate(saved.rate),
    volume: volume(saved.volume),
  };
};

export const saveVideoPreferences = (preferences: VideoPreferences) =>
  stored.write(preferences);
