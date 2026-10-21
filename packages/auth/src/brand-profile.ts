import { Schema } from "effect";
import { joinableDomain } from "./email-domain";
import { workspaceName } from "./membership-plan";

const BrandColor = Schema.Struct({
  hex: Schema.String,
  source: Schema.optional(Schema.String),
});
type BrandColor = typeof BrandColor.Type;

const BrandLogo = Schema.Struct({
  url: Schema.String,
  mode: Schema.String,
  type: Schema.String,
  resolution: Schema.Struct({ width: Schema.Number, height: Schema.Number }),
  colors: Schema.optionalWith(Schema.Array(BrandColor), { default: () => [] }),
});
type BrandLogo = typeof BrandLogo.Type;

export const BrandResponse = Schema.Struct({
  brand: Schema.optional(
    Schema.Struct({
      title: Schema.optional(Schema.NullOr(Schema.String)),
      logos: Schema.optionalWith(Schema.Array(BrandLogo), {
        default: () => [],
      }),
      colors: Schema.optionalWith(Schema.Array(BrandColor), {
        default: () => [],
      }),
    })
  ),
});
export type BrandResponse = typeof BrandResponse.Type;

const isSquare = ({ resolution }: BrandLogo) =>
  resolution.width === resolution.height;

const rank = (logo: BrandLogo) => [
  logo.type === "icon" ? 0 : 1,
  isSquare(logo) ? 0 : 1,
  logo.mode === "has_opaque_background" ? 0 : 1,
  -logo.resolution.width,
];

const compareRanks = (a: BrandLogo, b: BrandLogo) => {
  const left = rank(a);
  const right = rank(b);
  const index = left.findIndex((value, i) => value !== right[i]);
  return index === -1 ? 0 : (left[index] ?? 0) - (right[index] ?? 0);
};

const best = (logos: readonly BrandLogo[]) =>
  [...logos].sort(compareRanks)[0] ?? null;

const bestIn = (logos: readonly BrandLogo[], mode: string) =>
  best(logos.filter((logo) => logo.mode === mode));

const HEX = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i;
const GREY_SATURATION = 0.2;
const DARK_LUMINANCE = 0.3;
const LIGHT_LUMINANCE = 0.7;

type Tone = "dark" | "light" | "color";

const tone = (hex: string): Tone => {
  const [, ...channels] = HEX.exec(hex) ?? [];
  const [r = 0, g = 0, b = 0] = channels.map(
    (channel) => Number.parseInt(channel, 16) / 255
  );
  const max = Math.max(r, g, b);
  const saturation = max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (saturation > GREY_SATURATION) {
    return "color";
  }
  if (luminance < DARK_LUMINANCE) {
    return "dark";
  }
  return luminance > LIGHT_LUMINANCE ? "light" : "color";
};

type Monochrome = "dark" | "light";

// A one-colour black or white glyph vanishes on a matching theme, so the
// client inverts it there instead of boxing it in a tile.
const monochrome = (colors: readonly BrandColor[]): Monochrome | null => {
  const tones = new Set(colors.map(({ hex }) => tone(hex)));
  const [only] = tones;
  return tones.size === 1 && only !== "color" ? only : null;
};

export interface WorkspaceLogos {
  readonly darkLogo: string | null;
  readonly logo: string;
  readonly monochrome: Monochrome | null;
}

export const pickLogos = (
  logos: readonly BrandLogo[],
  brandColors: readonly BrandColor[] = []
): WorkspaceLogos | null => {
  const light = bestIn(logos, "light");
  const dark = bestIn(logos, "dark");
  if (light && dark && light.type === dark.type) {
    return { logo: light.url, darkLogo: dark.url, monochrome: null };
  }
  const single = best(logos);
  if (!single) {
    return null;
  }
  const colors =
    single.colors.length > 0
      ? single.colors
      : brandColors.filter(({ source }) => source === "logo");
  return {
    logo: single.url,
    darkLogo: null,
    monochrome:
      single.mode === "has_opaque_background" ? null : monochrome(colors),
  };
};

export interface NewWorkspace {
  readonly email: string;
  readonly name: string;
}

// Only the workspace Avazal named after the creator's company gets its brand.
export const brandableDomain = ({ email, name }: NewWorkspace) => {
  const domain = joinableDomain(email);
  return domain &&
    name === workspaceName({ email, emailVerified: true, name: "" })
    ? domain
    : null;
};

export interface WorkspaceBrand extends WorkspaceLogos {
  readonly title: string | null;
}

export const workspaceBrand = (
  response: BrandResponse
): WorkspaceBrand | null => {
  const logos = pickLogos(
    response.brand?.logos ?? [],
    response.brand?.colors ?? []
  );
  const title = response.brand?.title?.trim() || null;
  return logos ? { ...logos, title } : null;
};
