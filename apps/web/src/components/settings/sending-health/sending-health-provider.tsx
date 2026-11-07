import { createContext, type ReactNode, use } from "react";
import { failedRechecks } from "@/settings/health/health-view";
import type { useSendingHealthActions } from "@/settings/health/use-sending-health";

interface SendingHealthState {
  readonly checking: (domain: string) => boolean;
  readonly failed: (domain: string) => boolean;
  readonly postmasterBusy: (domain: string) => boolean;
  readonly postmasterFailed: (domain: string) => boolean;
  readonly warmUpBusy: (domain: string) => boolean;
}

interface SendingHealthActions {
  readonly setUpPostmaster: (domain: string) => void;
  readonly setWarmUp: (domain: string, enabled: boolean) => void;
}

interface SendingHealthContextValue {
  readonly actions: SendingHealthActions;
  readonly state: SendingHealthState;
}

const NEVER = () => false;
const NOOP = () => undefined;

const SendingHealthContext = createContext<SendingHealthContextValue>({
  state: {
    checking: NEVER,
    failed: NEVER,
    postmasterBusy: NEVER,
    postmasterFailed: NEVER,
    warmUpBusy: NEVER,
  },
  actions: { setUpPostmaster: NOOP, setWarmUp: NOOP },
});

export const useSendingHealth = () => use(SendingHealthContext);

export function SendingHealthProvider({
  children,
  mutations,
}: {
  readonly children: ReactNode;
  readonly mutations: ReturnType<typeof useSendingHealthActions>;
}) {
  const { recheck, postmaster, warmUp } = mutations;
  const failed = failedRechecks(recheck.variables, recheck.data);
  const settingUp = (domain: string) => postmaster.variables === domain;
  const value: SendingHealthContextValue = {
    state: {
      checking: (domain) =>
        recheck.isPending && (recheck.variables?.includes(domain) ?? false),
      failed: (domain) => failed.has(domain),
      postmasterBusy: (domain) => settingUp(domain) && postmaster.isPending,
      postmasterFailed: (domain) => settingUp(domain) && postmaster.isError,
      warmUpBusy: (domain) =>
        warmUp.isPending && warmUp.variables?.domain === domain,
    },
    actions: {
      setUpPostmaster: (domain) => postmaster.mutate(domain),
      setWarmUp: (domain, enabled) => warmUp.mutate({ domain, enabled }),
    },
  };
  return <SendingHealthContext value={value}>{children}</SendingHealthContext>;
}
