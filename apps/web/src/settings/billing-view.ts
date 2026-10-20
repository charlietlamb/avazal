import type { FeatureUsage, UsageFeature } from "@avazal/schema/billing";

export const FEATURE_COPY: Record<
  UsageFeature,
  { readonly title: string; readonly description: string }
> = {
  emails: {
    title: "Emails sent",
    description: "Messages your workspace sent through Avazal.",
  },
  classifications: {
    title: "Emails sorted",
    description: "Incoming messages the AI read and labelled.",
  },
  drafts: {
    title: "Drafts written",
    description: "Replies the AI drafted for you.",
  },
};

const count = new Intl.NumberFormat("en");

export const usedText = ({ used, limit }: FeatureUsage) =>
  limit === null
    ? count.format(used)
    : `${count.format(used)} of ${count.format(limit)}`;

export const allowanceText = ({ limit }: FeatureUsage) =>
  limit === null ? "Unlimited" : `${count.format(limit)} included`;
