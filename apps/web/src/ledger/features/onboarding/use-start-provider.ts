import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation } from "@tanstack/react-query";
import type { Provider } from "@/ledger/features/onboarding/providers";
import {
  markOpened,
  readRelay,
  resolveStep,
} from "@/ledger/features/onboarding/relay-store";
import { outcomeTitle } from "@/ledger/features/sources/setup-toasts";
import {
  connectSource,
  connectSourceMutation,
} from "@/ledger/queries/source-queries";

export function useStartProvider() {
  return useMutation({
    mutationKey: connectSourceMutation().mutationKey,
    mutationFn: (kind: Provider) => connectSource({ kind }),
    onSuccess: ({ url }, kind) => {
      markOpened(kind);
      window.location.assign(url);
    },
    onError: (_error, kind) => {
      resolveStep(kind, "failed");
      if (readRelay() === undefined) {
        toast.error({
          id: "source-setup",
          title: outcomeTitle(kind, "failed"),
        });
      }
    },
  });
}
