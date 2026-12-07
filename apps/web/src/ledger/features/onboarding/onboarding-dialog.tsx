import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { type ReactNode, useRef } from "react";
import { AskStep } from "@/ledger/features/onboarding/ask-step";
import { LiveStep } from "@/ledger/features/onboarding/live-step";
import { PickStep } from "@/ledger/features/onboarding/pick-step";
import { RecordStep } from "@/ledger/features/onboarding/record-step";
import { RelayStep } from "@/ledger/features/onboarding/relay-step";
import {
  clearRelay,
  currentStep,
  dismissFirstRun,
  type Relay,
} from "@/ledger/features/onboarding/relay-store";
import { useFirstRun } from "@/ledger/features/onboarding/use-first-run";
import { useProviders } from "@/ledger/features/onboarding/use-providers";
import { useRelay } from "@/ledger/features/onboarding/use-relay";

function OnboardingFrame({
  onClose,
  wide = false,
  children,
}: {
  readonly onClose: () => void;
  readonly wide?: boolean;
  readonly children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <DialogFrame
      className={wide ? "gap-0 p-0 sm:max-w-160" : "gap-0 p-0"}
      disablePointerDismissal
      initialFocus={popup}
      onClose={onClose}
      open
      ref={popup}
      width="details"
    >
      {children}
    </DialogFrame>
  );
}

function RelayContent({ relay }: { readonly relay: Relay }) {
  const step = currentStep(relay);
  if (relay.stage === "relay" && step !== undefined) {
    return <RelayStep key={step.kind} relay={relay} step={step} />;
  }
  return relay.stage === "scope" ? (
    <RecordStep relay={relay} />
  ) : (
    <LiveStep relay={relay} />
  );
}

function FirstRun() {
  const { manager, providers } = useProviders();
  if (manager && providers.length === 0) {
    return null;
  }
  return (
    <OnboardingFrame onClose={dismissFirstRun}>
      {manager ? (
        <PickStep onLater={dismissFirstRun} providers={providers} />
      ) : (
        <AskStep onClose={dismissFirstRun} />
      )}
    </OnboardingFrame>
  );
}

export function OnboardingDialog() {
  const relay = useRelay();
  const firstRun = useFirstRun();
  if (relay !== undefined) {
    return (
      <OnboardingFrame onClose={clearRelay} wide={relay.stage === "scope"}>
        <RelayContent relay={relay} />
      </OnboardingFrame>
    );
  }
  return firstRun ? <FirstRun /> : null;
}
