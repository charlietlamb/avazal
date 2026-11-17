import { DesktopCall } from "@avazal/schema/desktop/desktop";
import type { DeviceFoldersChange } from "@avazal/schema/desktop/device-folders";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { desktop } from "@/lib/desktop/desktop";

const KEY = ["desktop", "device-folders"] as const;
const decode = Schema.decodeUnknownPromise(DesktopCall.deviceFolders.output);
const encode = Schema.encodeSync(DesktopCall.deviceFolders.input);
const call = async (change: DeviceFoldersChange) => {
  if (desktop?.call === undefined) {
    throw new Error("Shared folders need the desktop app.");
  }
  return decode(await desktop.call("deviceFolders", encode(change)));
};
export const useDeviceFolders = () => {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => call({ _tag: "List" }),
    enabled: desktop?.call !== undefined,
    meta: INLINE_ERRORS,
  });
  const change = useMutation({
    mutationFn: call,
    meta: INLINE_ERRORS,
    onSuccess: (folders) => {
      client.setQueryData(KEY, folders);
      client
        .invalidateQueries({ queryKey: ["agent-devices"] })
        .catch(() => undefined);
    },
  });
  return { query, change };
};
