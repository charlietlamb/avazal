import { Schema } from "effect";
import { joinableDomain } from "./email-domain";
import { workspaceName } from "./membership-plan";

const BrandLogo = Schema.Struct({
  url: Schema.String,
  mode: Schema.String,
  type: Schema.String,
  resolution: Schema.Struct({ width: Schema.Number, height: Schema.Number }),
});
type BrandLogo = typeof BrandLogo.Type;

export const BrandResponse = Schema.Struct({
  brand: Schema.optional(
    Schema.Struct({
      title: Schema.optional(Schema.NullOr(Schema.String)),
      logos: Schema.optionalWith(Schema.Array(BrandLogo), {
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

export interface LogoPair {
  readonly darkLogo: string | null;
  readonly logo: string;
}

// A light/dark pair follows the theme; otherwise one logo serves both,
// preferring one with its own background so it reads on either.
export const pickLogos = (logos: readonly BrandLogo[]): LogoPair | null => {
  const light = bestIn(logos, "light");
  const dark = bestIn(logos, "dark");
  if (light && dark && light.type === dark.type) {
    return { logo: light.url, darkLogo: dark.url };
  }
  const single = best(logos);
  return single ? { logo: single.url, darkLogo: null } : null;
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

export interface WorkspaceBrand extends LogoPair {
  readonly title: string | null;
}

export const workspaceBrand = (
  response: BrandResponse
): WorkspaceBrand | null => {
  const logos = pickLogos(response.brand?.logos ?? []);
  const title = response.brand?.title?.trim() || null;
  return logos ? { ...logos, title } : null;
};
