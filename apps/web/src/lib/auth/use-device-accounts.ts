import { useQuery } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient } from "@/lib/auth/auth-client";
import { listDeviceSessions } from "@/lib/auth/auth-session-actions";
import { deviceAccounts } from "@/lib/auth/device-accounts";

export const DEVICE_SESSIONS_KEY = ["device-sessions"] as const;

export const useDeviceAccounts = () => {
  const active = authClient.useSession().data ?? null;
  const listed = useQuery({
    queryKey: DEVICE_SESSIONS_KEY,
    queryFn: listDeviceSessions,
    staleTime: Number.POSITIVE_INFINITY,
    meta: INLINE_ERRORS,
  });
  return deviceAccounts(listed.data ?? [], active);
};
