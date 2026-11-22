import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { tabGroup } from "@/tabs/bar/tab-group";
import { forgetTabsWhere, useOpenTabs } from "@/tabs/store/tab-store";
import {
  appShown,
  featureSwitches,
} from "@/workspace-features/use-workspace-features";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export function useForgetHiddenAppTabs() {
  const { data } = useQuery(workspaceFeaturesQuery);
  const tabs = useOpenTabs();
  useEffect(() => {
    if (data === undefined) {
      return;
    }
    const features = featureSwitches(data);
    forgetTabsWhere((tab) => !appShown(features, tabGroup(tab).toLowerCase()));
  }, [data, tabs]);
}
