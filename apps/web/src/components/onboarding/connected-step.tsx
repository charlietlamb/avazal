import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { Logo } from "@avazal/ui/components/brand/logo";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { OnboardingFrame } from "@/components/onboarding/onboarding-frame";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";

export function ConnectedStep({
  connection,
}: {
  readonly connection: WorkspaceConnection;
}) {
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
