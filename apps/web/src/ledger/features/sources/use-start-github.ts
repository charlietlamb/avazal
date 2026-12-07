import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation } from "@tanstack/react-query";
import { leaveTo } from "@/ledger/features/sources/leave-to";
import { startGitHubMutation } from "@/ledger/queries/github-queries";

export function useStartGitHub() {
  return useMutation({
    ...startGitHubMutation(),
    onSuccess: leaveTo,
    onError: () =>
      toast.error({ id: "github-start", title: "Couldn’t open GitHub" }),
  });
}
