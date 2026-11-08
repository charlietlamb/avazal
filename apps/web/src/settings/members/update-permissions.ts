import type { Capability } from "@avazal/schema/mail/sending/deliverability";
import { linkCapability } from "@/lib/auth/auth-linking";
import { requestPermission } from "@/settings/api/sending-health-api";

export const updatePermissions = async (
  capability: Capability,
  accountId?: string
) => {
  await requestPermission(capability, accountId);
  await linkCapability(capability);
};
