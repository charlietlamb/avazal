import { permits } from "@avazal/schema/access/org-permissions";
import { useQuery } from "@tanstack/react-query";
import { organizationSettingsQuery } from "@/settings/api/settings-queries";
import { visibleGroups } from "@/settings/settings-sections";

export function useSettingsGroups() {
  const { data } = useQuery(organizationSettingsQuery);
  return visibleGroups(
    data !== undefined && permits(data.role, { chatImport: ["manage"] })
  );
}
