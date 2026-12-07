import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { Button } from "@/ledger/components/controls/button";
import { CountdownRing } from "@/ledger/features/onboarding/countdown-ring";
import { EnterButton } from "@/ledger/features/onboarding/enter-button";
import {
  isConnected,
  type Relay,
  resolveStep,
  type RelayStep as Step,
} from "@/ledger/features/onboarding/relay-store";
import { RelayTrail } from "@/ledger/features/onboarding/relay-trail";
import {
  FOOTER_GHOST,
  StepFooter,
} from "@/ledger/features/onboarding/step-footer";
import { useCountdown } from "@/ledger/features/onboarding/use-countdown";
import { useStartProvider } from "@/ledger/features/onboarding/use-start-provider";
import {
  APPROVAL_WAIT,
  WaitingPill,
} from "@/ledger/features/onboarding/waiting-pill";
import { outcomeTitle } from "@/ledger/features/sources/setup-toasts";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";

const COUNTDOWN_SECONDS = 3;

const noticeOf = (steps: readonly Step[]) => {
  const last = steps.filter((step) => step.outcome !== undefined).at(-1);
  if (last?.outcome === undefined || isConnected(last.outcome)) {
    return;
  }
  return last.outcome === "approval"
    ? `${SOURCE_KIND_LABEL[last.kind]} ${APPROVAL_WAIT.toLowerCase()}`
    : outcomeTitle(last.kind, last.outcome);
};

export function RelayStep({
  relay,
  step,
}: {
  readonly relay: Relay;
  readonly step: Step;
}) {
  const start = useStartProvider();
  const open = () => {
    if (!start.isPending) {
      start.mutate(step.kind);
    }
  };
  const failed = step.error !== undefined;
  const first = relay.steps.every((item) => item.outcome === undefined);
  const seconds = first || step.opened || failed ? 0 : COUNTDOWN_SECONDS;
  useCountdown(step.opened || failed ? undefined : seconds, open);
  const name = SOURCE_KIND_LABEL[step.kind];
  const notice = failed
    ? outcomeTitle(step.kind, step.error)
    : noticeOf(relay.steps);
  return (
    <>
      <div className="flex flex-col items-center gap-2.5 px-12 pt-12 pb-10">
        <div className="flex flex-col items-center gap-5">
          <CountdownRing kind={step.kind} seconds={seconds} />
          <DialogFrame.Title className="text-page tracking-tight">
            {failed ? `Connect ${name}` : `Opening ${name}`}
          </DialogFrame.Title>
        </div>
        {notice === undefined ? null : (
          <WaitingPill className="mt-1" tone={failed ? "error" : "warning"}>
            {notice}
          </WaitingPill>
        )}
      </div>
      <StepFooter
        actions={
          <>
            <Button
              className={FOOTER_GHOST}
              disabled={start.isPending}
              onClick={() => resolveStep(step.kind, "skipped")}
              variant="ghost"
            >
              Skip {name}
            </Button>
            <EnterButton disabled={start.isPending} onClick={open}>
              {failed ? "Try again" : "Open now"}
            </EnterButton>
          </>
        }
      >
        <RelayTrail current={step} steps={relay.steps} />
      </StepFooter>
    </>
  );
}
