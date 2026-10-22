import type { FeatureUsage, UsageFeature } from "@avazal/schema/billing";

export const FEATURE_COPY: Record<
  UsageFeature,
  { readonly title: string; readonly description: string }
> = {
  emails: {
    title: "Emails sent",
    description: "Sent through Avazal.",
  },
  classifications: {
    title: "Emails sorted",
    description: "Read and labelled by the AI.",
  },
  drafts: {
    title: "Drafts written",
    description: "Replies the AI drafted for you.",
  },
};

const count = new Intl.NumberFormat("en");

export const usedText = ({ used }: FeatureUsage) => count.format(used);

export const limitText = ({ limit }: FeatureUsage) =>
  `/ ${limit === null ? "unlimited" : count.format(limit)}`;
