import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { CONNECTABLE, routesOf } from "@avazal/schema/agents/runs/routes";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { LabelledSelect } from "@avazal/ui/components/form/labelled-select";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useQuery } from "@tanstack/react-query";
import { sentence } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { type ConnectState, connectStart } from "@/agents/connect-step";
import { useSignIn } from "@/agents/use-sign-in";
import { AgentMark } from "@/components/agents/agent-mark";
import { DevicePanel } from "@/components/settings/agents/connect/device-panel";
import { KeyForm } from "@/components/settings/agents/connect/key-form";
import { OAuthPanel } from "@/components/settings/agents/connect/oauth-panel";
import { RoutineForm } from "@/components/settings/agents/connect/routine-form";
import { POLL } from "@/data/policy";

const AGENTS = CONNECTABLE.map((harness) => ({
  value: harness,
  label: (
    <>
      <AgentMark harness={harness} />
      {HARNESS_INFO[harness].name}
    </>
  ),
}));

const isAgent = (value: string): value is HarnessId =>
  CONNECTABLE.some((harness) => harness === value);

function RouteBody({
  onClose,
  onState,
  state,
}: {
  readonly onClose: () => void;
  readonly onState: (state: ConnectState) => void;
  readonly state: ConnectState;
}) {
  const list =
    useQuery({
      ...credentialsQuery(),
      refetchInterval: state.waiting === null ? false : POLL.pending,
    }).data ?? [];
  const signIn = useSignIn(state, onState);
  const { access, harness } = state;
  if (access === "key") {
    return <KeyForm harness={harness} key={harness} onConnected={onClose} />;
  }
  if (access === "routine") {
    return <RoutineForm onConnected={onClose} />;
  }
  if (access === "device") {
    return (
      <DevicePanel harness={harness} onCancel={onClose} onConnected={onClose} />
    );
  }
  return (
    <OAuthPanel
      list={list}
      onCancel={() => onState({ ...state, waiting: null })}
      onClose={onClose}
      onSignIn={signIn}
      state={state}
    />
  );
}

export function ConnectAgentDialog({
  onClose,
  onState,
  state,
}: {
  readonly onClose: () => void;
  readonly onState: (state: ConnectState) => void;
  readonly state: ConnectState | null;
}) {
  const routes = state === null ? [] : routesOf(state.harness);
  return (
    <DialogFrame onClose={onClose} open={state !== null} width="form">
      <DialogFrame.Header className="items-center">
        <DialogFrame.Heading>
          <DialogFrame.Title>Connect an agent</DialogFrame.Title>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
      {state === null ? null : (
        <div className="flex flex-col gap-3.5" data-connect={state.harness}>
          {state.failure === null ? null : (
            <DialogFrame.Failure
              reason={state.failure}
              title="Couldn't connect"
            />
          )}
          <LabelledSelect
            id="connect-agent"
            label="Agent"
            onChange={(value) => {
              if (isAgent(value)) {
                onState(connectStart(value));
              }
            }}
            options={AGENTS}
            value={state.harness}
          />
          {routes.length > 1 ? (
            <div className="flex flex-col gap-1.5">
              <span className="font-medium text-ink-muted text-xs leading-4">
                Connect with
              </span>
              <Tabs
                aria-label="Connect with"
                className="w-full"
                size="md"
                variant="segmented"
              >
                {routes.map((access) => (
                  <Tabs.Tab
                    active={access === state.access}
                    className="flex-1 justify-center"
                    data-route={`${state.harness}.${access}`}
                    key={access}
                    onClick={() => onState(connectStart(state.harness, access))}
                  >
                    {sentence(routeCopy(state.harness, access).short)}
                  </Tabs.Tab>
                ))}
              </Tabs>
            </div>
          ) : null}
          <RouteBody onClose={onClose} onState={onState} state={state} />
        </div>
      )}
    </DialogFrame>
  );
}
