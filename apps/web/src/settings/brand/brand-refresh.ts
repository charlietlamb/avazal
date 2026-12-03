import { apiErrorTag } from "@/lib/network/api";

export const brandDomain = (settings: {
  readonly autoJoinDomain: string | null;
  readonly eligibleDomain: string | null;
}) => settings.autoJoinDomain ?? settings.eligibleDomain;

export const brandRefreshError = (error: unknown, domain: string | null) => {
  const tag = apiErrorTag(error);
  if (tag === "BrandNotFound") {
    return `No logo found on ${domain ?? "your company's website"}`;
  }
  if (tag === "DomainIneligible") {
    return "No company logo for a personal email address";
  }
  return "Couldn't refetch the logo";
};
