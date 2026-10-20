import { useQuery } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient, listDeviceSessions } from "@/lib/auth-client";
import { deviceAccounts } from "@/lib/device-accounts";

export const useDeviceAccounts = () => {
  const active = authClient.useSession().data ?? null;
  const listed = useQuery({
    queryKey: ["device-sessions"],
    queryFn: listDeviceSessions,
    staleTime: Number.POSITIVE_INFINITY,
    meta: INLINE_ERRORS,
  });
  return deviceAccounts(listed.data ?? [], active);
};
