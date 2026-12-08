import {
  DesktopCall,
  type LocalMcpChange,
} from "@avazal/schema/desktop/desktop";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { desktop } from "@/lib/desktop/desktop";
import { DesktopRequired } from "@/lib/desktop/desktop-required";

const LOCAL_MCP_KEY = ["desktop", "local-mcp"] as const;
const decodeStatus = Schema.decodeUnknownPromise(DesktopCall.localMcp.output);
const encodeChange = Schema.encodeSync(DesktopCall.localMcp.input);

export const localMcpAvailable = desktop?.call !== undefined;

const callLocalMcp = async (change: LocalMcpChange) => {
  const call = desktop?.call;
  if (call === undefined) {
    throw new DesktopRequired({
      message: "Local MCP needs the Avazal desktop app.",
    });
  }
  return decodeStatus(await call("localMcp", encodeChange(change)));
};

export function useLocalMcp() {
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: LOCAL_MCP_KEY,
    queryFn: () => callLocalMcp({}),
    enabled: localMcpAvailable,
  });
  const change = useMutation({
    mutationFn: callLocalMcp,
    meta: { inlineErrors: true },
    onSuccess: (next) => queryClient.setQueryData(LOCAL_MCP_KEY, next),
  });
  return { status, change };
}
