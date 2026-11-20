import { permits } from "@avazal/schema/access/org-permissions";
import { useQuery } from "@tanstack/react-query";
import { organizationSettingsQuery } from "@/settings/api/settings-queries";
import { visibleGroups } from "@/settings/settings-sections";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

export function useSettingsGroups() {
  const { data } = useQuery(organizationSettingsQuery);
  const features = useWorkspaceFeatures();
  return visibleGroups(
    data !== undefined && permits(data.role, { chatImport: ["manage"] }),
    features
  );
}
