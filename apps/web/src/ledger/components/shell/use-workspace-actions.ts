import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useAccount } from "@/ledger/api/account-context";
import { LOG_PATH } from "@/ledger/components/shell/dashboard-pages";
import { restoreFirstRun } from "@/ledger/features/onboarding/relay-store";

export function useWorkspaceActions() {
  const account = useAccount();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const enter = () => {
    queryClient.resetQueries();
    return navigate({ to: LOG_PATH });
  };
  const switchTo = useMutation({
    mutationFn: account.switchWorkspace,
    onSuccess: enter,
  });
  const create = useMutation({
    meta: { inlineErrors: true },
    mutationFn: account.createWorkspace,
    onSuccess: () => {
      restoreFirstRun();
      return enter();
    },
  });
  return { create, switchTo };
}
