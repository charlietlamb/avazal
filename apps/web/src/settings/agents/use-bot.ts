import { useMutation, useQuery } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { linkAcrossOrigins } from "@/lib/auth/auth-linking";
import { primaryBot } from "@/settings/agents/identity-view";
import { botStatusQuery } from "@/settings/api/settings-queries";

const IDENTITIES_PATH = "/w/settings/agents";

export function useBot() {
  const statuses = useQuery(botStatusQuery);
  const install = useMutation({
    mutationFn: async () => {
      await linkAcrossOrigins("slack-connect", {
        callbackPath: IDENTITIES_PATH,
        errorPath: IDENTITIES_PATH,
      });
    },
    meta: INLINE_ERRORS,
  });
  const list = statuses.data ?? [];
  return {
    bot: primaryBot(list),
    install: () => install.mutate(),
    installed: statuses.isSuccess && primaryBot(list) !== undefined,
    loaded: statuses.isSuccess,
    needsReinstall: list.find(({ reinstall }) => reinstall),
    settled: !statuses.isPending,
  };
}
