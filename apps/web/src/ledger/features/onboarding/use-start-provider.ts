import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation } from "@tanstack/react-query";
import { ledger } from "@/ledger/api/ledger";
import type { Provider } from "@/ledger/features/onboarding/providers";
import {
  markOpened,
  readRelay,
  resolveStep,
} from "@/ledger/features/onboarding/relay-store";
import { outcomeTitle } from "@/ledger/features/sources/setup-toasts";

export function useStartProvider() {
  return useMutation({
    mutationFn: (kind: Provider) => ledger("sources.connect", { kind }),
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
