import type { BrandLogos } from "@avazal/brand/brand-profile";
import { workspaceName } from "../membership/membership-plan";
import { joinableDomain } from "./email-domain";

export const brandColumns = (brand: BrandLogos) => ({
  logo: brand.logo,
  metadata: JSON.stringify({
    darkLogo: brand.darkLogo,
    monochrome: brand.monochrome,
  }),
});

export interface NewWorkspace {
  readonly email: string;
  readonly name: string;
}

export const brandableDomain = ({ email, name }: NewWorkspace) => {
  const domain = joinableDomain(email);
  return domain &&
    name === workspaceName({ email, emailVerified: true, name: "" })
    ? domain
    : null;
};
