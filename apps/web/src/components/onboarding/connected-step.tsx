import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { Logo } from "@avazal/ui/components/brand/logo";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { GmailOption } from "@/components/onboarding/gmail-option";
import { OnboardingFrame } from "@/components/onboarding/onboarding-frame";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { mailboxesQuery } from "@/settings/api/settings-queries";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

export function ConnectedStep({
  connection,
}: {
  readonly connection: WorkspaceConnection;
}) {
  const mailboxes = useQuery(mailboxesQuery);
  const { google } = useWorkspaceFeatures();
  const { workspace } = connection;
  return (
    <OnboardingFrame>
      <OnboardingHeader
        body="Recent messages are ready. The rest syncs shortly."
        mark={
          <div className="flex items-center gap-2.5">
            <Logo className="size-7 text-ink" />
            <ArrowLeftIcon className="size-3.5 text-ink-subtle" />
            <ProviderMark
              className="size-6 text-ink"
              provider={workspace.provider}
            />
          </div>
        }
        title={`${workspace.name} is connected`}
      />
      {google ? (
        <GmailOption connected={(mailboxes.data?.length ?? 0) > 0} />
      ) : null}
      <Link
        className={cn(
          buttonVariants({ variant: "brand", size: "mail" }),
          "h-9 w-full"
        )}
        to="/w/chat"
      >
        Open Avazal
      </Link>
    </OnboardingFrame>
  );
}
