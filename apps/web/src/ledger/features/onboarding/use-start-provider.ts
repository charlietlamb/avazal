import { useMutation } from "@tanstack/react-query";
import type { Provider } from "@/ledger/features/onboarding/providers";
import {
  markOpened,
  resolveStep,
} from "@/ledger/features/onboarding/relay-store";
import { startGitHub } from "@/ledger/queries/github-queries";
import { LINEAR_CONNECT_PATH } from "@/ledger/queries/linear-queries";
import { startSlack } from "@/ledger/queries/slack-queries";

const INSTALL_URL: Readonly<Record<Provider, () => Promise<string>>> = {
  slack: async () => (await startSlack()).url,
  github: async () => (await startGitHub()).url,
  linear: async () => LINEAR_CONNECT_PATH,
};

export function useStartProvider() {
  return useMutation({
    mutationFn: (kind: Provider) => INSTALL_URL[kind](),
    onSuccess: (url, kind) => {
      markOpened(kind);
      window.location.assign(url);
    },
    onError: (_error, kind) => resolveStep(kind, "failed"),
  });
}
