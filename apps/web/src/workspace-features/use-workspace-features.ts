import type { WorkspaceFeatures } from "@avazal/schema/workspace-features";
import { useQuery } from "@tanstack/react-query";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

const NONE: WorkspaceFeatures = { gmail: false, calendar: false };

export interface FeatureSwitches extends WorkspaceFeatures {
  readonly google: boolean;
}

export const featureSwitches = (
  features: WorkspaceFeatures
): FeatureSwitches => ({
  ...features,
  google: features.gmail || features.calendar,
});

const APP_FEATURE: Partial<Record<string, keyof FeatureSwitches>> = {
  mail: "gmail",
  calendar: "calendar",
};

export const appShown = (features: FeatureSwitches, app: string) => {
  const feature = APP_FEATURE[app];
  return feature === undefined || features[feature];
};

export const useWorkspaceFeatures = (): FeatureSwitches =>
  featureSwitches(useQuery(workspaceFeaturesQuery).data ?? NONE);
