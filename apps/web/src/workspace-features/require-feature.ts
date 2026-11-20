import { redirect } from "@tanstack/react-router";
import type { SessionResult } from "@/lib/auth/session-state";
import { queryClient } from "@/query-client";
import {
  type FeatureSwitches,
  featureSwitches,
} from "@/workspace-features/use-workspace-features";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export const requireFeature = async (
  session: SessionResult["session"],
  feature: keyof FeatureSwitches
) => {
  if (session !== "signedIn") {
    return;
  }
  const features = await queryClient
    .ensureQueryData(workspaceFeaturesQuery)
    .catch(() => undefined);
  if (features !== undefined && !featureSwitches(features)[feature]) {
    throw redirect({ to: "/chat", search: {}, replace: true });
  }
};
