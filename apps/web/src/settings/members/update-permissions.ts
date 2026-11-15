import type { Capability } from "@avazal/schema/providers/capability";
import { linkCapability } from "@/lib/auth/auth-linking";
import { requestPermission } from "@/settings/api/settings-api";

export const updatePermissions = async (
  capability: Capability,
  accountId?: string
) => {
  await requestPermission(capability, accountId);
  await linkCapability(capability);
};
