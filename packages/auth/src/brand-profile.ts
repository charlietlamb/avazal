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

const MODE_RANK: Record<string, number> = {
  has_opaque_background: 0,
  light: 1,
};

const isSquare = ({ resolution }: BrandLogo) =>
  resolution.width === resolution.height;

const rank = (logo: BrandLogo) => [
  logo.type === "icon" ? 0 : 1,
  isSquare(logo) ? 0 : 1,
  MODE_RANK[logo.mode] ?? 2,
  -logo.resolution.width,
];

const compareRanks = (a: BrandLogo, b: BrandLogo) => {
  const left = rank(a);
  const right = rank(b);
  const index = left.findIndex((value, i) => value !== right[i]);
  return index === -1 ? 0 : (left[index] ?? 0) - (right[index] ?? 0);
};

export const pickLogo = (logos: readonly BrandLogo[]) =>
  [...logos].sort(compareRanks)[0]?.url ?? null;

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

export interface WorkspaceBrand {
  readonly logo: string;
  readonly title: string | null;
}

export const workspaceBrand = (
  response: BrandResponse
): WorkspaceBrand | null => {
  const logo = pickLogo(response.brand?.logos ?? []);
  const title = response.brand?.title?.trim() || null;
  return logo ? { logo, title } : null;
};
