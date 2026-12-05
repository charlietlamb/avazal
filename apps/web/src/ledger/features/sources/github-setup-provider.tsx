import type { ReactNode } from "react";
import { GitHubSetupContext } from "@/ledger/features/sources/github-setup-context";
import { RetireManualWebhooksDialog } from "@/ledger/features/sources/retire-manual-webhooks-dialog";
import { useGitHubSetup } from "@/ledger/features/sources/use-github-setup";

export function GitHubSetupProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const value = useGitHubSetup();
  return (
    <GitHubSetupContext value={value}>
      {children}
      <RetireManualWebhooksDialog />
    </GitHubSetupContext>
  );
}
