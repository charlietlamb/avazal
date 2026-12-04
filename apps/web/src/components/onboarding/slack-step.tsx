import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { Logo } from "@avazal/ui/components/brand/logo";
import { Button } from "@avazal/ui/components/buttons/button";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import { useChatConnectResult } from "@/chat/connect/use-chat-connect-result";
import { LockIcon } from "@/components/chat/chat-icons";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { OnboardingFrame } from "@/components/onboarding/onboarding-frame";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { SignedInAs } from "@/components/onboarding/signed-in-as";
import {
  startChatConnect,
  startGmailConnectTo,
} from "@/errors/show-error-toast";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

export function SlackStep() {
  const { error } = useSearch({ strict: false });
  const navigate = useNavigate();
  const clearError = useCallback(() => {
    navigate({ to: ".", search: {}, replace: true });
  }, [navigate]);
  useChatConnectResult(error, clearError, WORKSPACE_PATHS.welcome);
  const connect = () => startChatConnect(CONNECTABLE, WORKSPACE_PATHS.welcome);
  const { gmail } = useWorkspaceFeatures();
  return (
    <OnboardingFrame footer={<SignedInAs />}>
      <OnboardingHeader
        body="Avazal works inside your Slack workspace. Every channel, DM and thread, in one place."
        mark={<Logo className="size-7 text-ink" />}
        title="Connect your Slack"
      />
      <div className="flex w-full flex-col gap-3.5">
        <Button
          className="h-9 w-full justify-center"
          onClick={connect}
          size="mail"
          variant="brand"
        >
          <ProviderMark className="size-3.5" provider={CONNECTABLE} />
          Continue with Slack
        </Button>
        <p className="flex items-center gap-1.5 text-ink-faint text-xs">
          <LockIcon className="size-3 shrink-0" />
          Encrypted at rest. Only your team can see your messages.
        </p>
      </div>
      {gmail ? (
        <div className="flex w-full items-center justify-between gap-3 border-t pt-7">
          <p className="text-ink-faint text-xs">No Slack? Start with Gmail.</p>
          <Button
            className="h-7 px-2.5"
            onClick={() => startGmailConnectTo(WORKSPACE_PATHS.inbox)}
            size="mail"
            variant="quiet"
          >
            Connect Gmail
          </Button>
        </div>
      ) : null}
    </OnboardingFrame>
  );
}
