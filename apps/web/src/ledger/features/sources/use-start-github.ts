import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { useMutation } from "@tanstack/react-query";
import { startGitHubMutation } from "@/ledger/queries/github-queries";

export function useStartGitHub() {
  return useMutation({
    ...startGitHubMutation(),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: () =>
      showFailureToast({ id: "github-start", title: "Couldn’t open GitHub" }),
  });
}
