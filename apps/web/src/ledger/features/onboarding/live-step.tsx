import { plural } from "@avazal/ui/lib/text/plural";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { SourceStatus } from "@/ledger/api/contract/source";
import { showLedgerInbox } from "@/ledger/components/shell/dashboard-pages";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { StatusLabel } from "@/ledger/components/status/status-label";
import { EnterButton } from "@/ledger/features/onboarding/enter-button";
import type { Provider } from "@/ledger/features/onboarding/providers";
import {
  clearRelay,
  isConnected,
  type Relay,
} from "@/ledger/features/onboarding/relay-store";
import { StepFooter } from "@/ledger/features/onboarding/step-footer";
import { StepTitle } from "@/ledger/features/onboarding/step-title";
import { useRelayTargets } from "@/ledger/features/onboarding/use-relay-targets";
import { CONNECTION_STATE } from "@/ledger/features/sources/connection-state";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { sourcesOptions } from "@/ledger/queries/source-queries";

interface LiveState {
  readonly label?: string;
  readonly status: SourceStatus;
}

const APPROVAL: LiveState = { status: "waiting", label: "Waiting on owner" };

function useLiveStates(relay: Relay) {
  const targets = useRelayTargets(relay);
  const sources = useQuery(sourcesOptions());
  const states: Partial<Record<Provider, LiveState>> = Object.fromEntries(
    Object.entries(targets).flatMap(([kind, id]) => {
      const source = sources.data?.items.find((item) => item.id === id);
      return source ? [[kind, CONNECTION_STATE[source.status]]] : [];
    })
  );
  return relay.steps.flatMap((step) => {
    if (step.outcome === "approval") {
      return [{ kind: step.kind, state: APPROVAL }];
    }
    const state = states[step.kind];
    return isConnected(step.outcome) && state
      ? [{ kind: step.kind, state }]
      : [];
  });
}

const tookSeconds = (relay: Relay) =>
  Math.max(
    1,
    Math.round(((relay.finishedAt ?? relay.startedAt) - relay.startedAt) / 1000)
  );

export function LiveStep({ relay }: { readonly relay: Relay }) {
  const navigate = useNavigate();
  const rows = useLiveStates(relay);
  const enterWorkspace = () => {
    clearRelay();
    navigate({ to: showLedgerInbox ? "/inbox" : "/" });
  };
  return (
    <>
      <StepTitle>You’re live</StepTitle>
      <ul className="flex flex-col gap-1 px-5 pb-5">
        {rows.map(({ kind, state }) => (
          <li className="flex h-11 items-center gap-3 px-3" key={kind}>
            <SourceTile kind={kind} size={24} />
            <span className="grow font-medium text-ink text-label">
              {SOURCE_KIND_LABEL[kind]}
            </span>
            <StatusLabel label={state.label} status={state.status} />
          </li>
        ))}
      </ul>
      <StepFooter
        actions={
          <EnterButton onClick={enterWorkspace}>
            {showLedgerInbox ? "Open inbox" : "Open Workspace"}
          </EnterButton>
        }
      >
        <span className="font-medium text-ink">
          Took {plural(tookSeconds(relay), "second")}
        </span>
      </StepFooter>
    </>
  );
}
