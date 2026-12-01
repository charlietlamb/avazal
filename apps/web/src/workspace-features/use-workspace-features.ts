import {
  FEATURES_OFF,
  FEATURES_ON,
  type WorkspaceFeatures,
} from "@avazal/schema/workspace-features";
import { useQuery } from "@tanstack/react-query";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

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
  events: "calendar",
};

export const appShown = (features: FeatureSwitches, app: string) => {
  const feature = APP_FEATURE[app];
  return feature === undefined || features[feature];
};

export const useWorkspaceFeatures = (): FeatureSwitches =>
  featureSwitches(useQuery(workspaceFeaturesQuery).data ?? FEATURES_OFF);

export const useFeatureLayout = () => {
  const { data, isPending } = useQuery(workspaceFeaturesQuery);
  const fallback = isPending ? FEATURES_ON : FEATURES_OFF;
  return { features: featureSwitches(data ?? fallback), loading: isPending };
};
