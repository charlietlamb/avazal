import { AgentPick, type RunView } from "@avazal/schema/agents/runs/run";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { Schema } from "effect";
import { useReducer } from "react";
import { credentialsQuery } from "@/agents/agents-queries";
import {
  type AgentChoice,
  agentChoices,
  agentModeReducer,
  IDLE_AGENT,
  pickKey,
  steppedKey,
} from "@/agents/composer/agent-choices";
import { useThreadRun } from "@/agents/use-thread-run";
import type { AgentKeys } from "@/chat/composer/editor/composer-keys";
import type { AgentBinding } from "@/chat/composer/editor/use-composer-engine";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";

const lastPick = storedStore(
  "avazal:last-agent:v1",
  Schema.NullOr(AgentPick),
  null
);

const NO_CHOICES: readonly AgentChoice[] = [];

const keysOf = (available: boolean, active: boolean, picking: boolean) => {
  if (!available) {
    return "off";
  }
  if (!active) {
    return "message";
  }
  return picking ? "picking" : "agent";
};

export interface ComposerAgentState {
  readonly active: boolean;
  readonly choices: readonly AgentChoice[];
  readonly keys: AgentKeys;
  readonly picking: boolean;
  readonly selected: AgentChoice | undefined;
  readonly steering: RunView | undefined;
}

export interface ComposerAgentActions {
  readonly choose: (key: string) => void;
  readonly close: () => void;
  readonly open: () => void;
  readonly toggle: () => void;
}

export function useComposerAgent(
  conversationId: ConversationId,
  threadRootId: ExternalId | null
) {
  const choices =
    useQuery({ ...credentialsQuery(), select: agentChoices }).data ??
    NO_CHOICES;
  const steering = useThreadRun(conversationId, threadRootId);
  const remembered = useStore(lastPick);
  const [mode, dispatch] = useReducer(agentModeReducer, IDLE_AGENT);
  const selected =
    choices.find((choice) => choice.key === mode.key) ??
    choices.find(
      (choice) => remembered !== null && choice.key === pickKey(remembered)
    ) ??
    choices[0];
  const available = steering !== undefined || selected !== undefined;
  const active = available && (mode.active ?? steering !== undefined);
  const picking = active && mode.picking && steering === undefined;
  const keys = keysOf(available, active, picking);
  const toggle = () => dispatch({ type: "toggled", active: !active });
  const close = () => dispatch({ type: "closed" });

  const step = (by: number) => {
    const key = steppedKey(choices, selected?.key, by);
    if (steering === undefined && key !== undefined) {
      dispatch({ type: "chosen", key, picking: true });
    }
  };

  const binding: AgentBinding = {
    keys,
    run: (intent) => {
      switch (intent.kind) {
        case "mode":
          toggle();
          return;
        case "agent":
          step(intent.by);
          return;
        default:
          close();
      }
    },
  };

  const state: ComposerAgentState = {
    active,
    choices,
    keys,
    picking,
    selected,
    steering,
  };
  const actions: ComposerAgentActions = {
    choose: (key) => dispatch({ type: "chosen", key, picking: false }),
    close,
    open: () => dispatch({ type: "opened" }),
    toggle,
  };

  const start = active && steering === undefined ? selected : undefined;

  return {
    actions,
    binding,
    start,
    steer: active ? steering : undefined,
    started: (pick: AgentPick) => {
      lastPick.set(pick);
      dispatch({ type: "sent" });
    },
    state,
  };
}
