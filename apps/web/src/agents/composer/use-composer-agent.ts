import { RunSelection as AgentPick } from "@avazal/schema/agents/run-selection";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { Schema } from "effect";
import { useReducer } from "react";
import { credentialsQuery, devicesQuery } from "@/agents/agents-queries";
import {
  type AgentChoice,
  type AgentMenu,
  type AgentOption,
  agentModeReducer,
  agentOptions,
  choiceOf,
  IDLE_AGENT,
  inTargets,
  optionChoice,
  remembered,
  selectedChoice,
  stepped,
} from "@/agents/composer/agent-choices";
import { deviceOptions } from "@/agents/composer/device-options";
import { useThreadRun } from "@/agents/use-thread-run";
import type { AgentKeys } from "@/chat/composer/editor/composer-keys";
import type { AgentBinding } from "@/chat/composer/editor/use-composer-engine";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";

const lastPicks = storedStore(
  "avazal:agent-picks:v1",
  Schema.Array(AgentPick),
  []
);

const NO_OPTIONS: readonly AgentOption[] = [];

const keysOf = (available: boolean, active: boolean, menu: AgentMenu) => {
  if (!available) {
    return "off";
  }
  if (!active) {
    return "message";
  }
  if (menu === "agents") {
    return "picking";
  }
  return inTargets(menu) ? "targets" : "agent";
};

export interface ComposerAgentState {
  readonly active: boolean;
  readonly keys: AgentKeys;
  readonly menu: AgentMenu;
  readonly options: readonly AgentOption[];
  readonly picks: readonly AgentPick[];
  readonly selected: AgentChoice | undefined;
  readonly steering: RunView | undefined;
}

export interface ComposerAgentActions {
  readonly browse: (option: AgentOption) => void;
  readonly captains: () => void;
  readonly choose: (pick: AgentPick) => void;
  readonly close: () => void;
  readonly open: () => void;
  readonly projects: () => void;
}

export const useComposerAgent = (
  conversationId: ConversationId,
  threadRootId: ExternalId | null
) =>
  useAgentPicker({
    agentFirst: false,
    steering: useThreadRun(conversationId, threadRootId),
  });

export function useAgentPicker({
  agentFirst,
  steering,
}: {
  readonly agentFirst: boolean;
  readonly steering: RunView | undefined;
}) {
  const cloud =
    useQuery({ ...credentialsQuery(), select: agentOptions }).data ??
    NO_OPTIONS;
  const devices = useQuery(devicesQuery());
  const me = useSessionUser()?.id;
  const options = [...cloud, ...deviceOptions(devices.data ?? [], me)];
  const recent = useStore(lastPicks);
  const [mode, dispatch] = useReducer(agentModeReducer, IDLE_AGENT);
  const picks = mode.pick === null ? recent : remembered(recent, mode.pick);
  const selected = selectedChoice(options, picks);
  const available = steering !== undefined || selected !== undefined;
  const active =
    available && (mode.active ?? (agentFirst || steering !== undefined));
  const menu = active && steering === undefined ? mode.menu : "closed";
  const keys = keysOf(available, active, menu);
  const browse = (next: AgentMenu) => dispatch({ type: "browsed", menu: next });
  const toggle = () => dispatch({ type: "toggled", active: !active });
  const close = () => browse("closed");

  const step = (by: number) => {
    if (steering !== undefined || selected === undefined) {
      return;
    }
    const choice = inTargets(menu)
      ? choiceOf(
          selected,
          stepped(
            selected.targets,
            (target) => target.id === selected.target?.id,
            by
          )?.id
        )
      : optionChoice(
          stepped(options, (option) => option.id === selected.id, by) ??
            selected,
          picks
        );
    dispatch({
      type: "chosen",
      pick: choice.pick,
      menu: menu === "closed" ? "agents" : menu,
    });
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
        case "targets":
          if (!intent.open) {
            browse("agents");
          } else if (
            menu !== "projects" &&
            (selected?.targets.length ?? 0) > 1
          ) {
            browse("targets");
          }
          return;
        default:
          close();
      }
    },
  };

  const state: ComposerAgentState = {
    active,
    keys,
    menu,
    options,
    picks,
    selected,
    steering,
  };
  const actions: ComposerAgentActions = {
    browse: (option) =>
      dispatch({
        type: "chosen",
        pick: optionChoice(option, picks).pick,
        menu: "targets",
      }),
    captains: () => browse(menu === "captains" ? "closed" : "captains"),
    choose: (pick) => dispatch({ type: "chosen", pick, menu: "closed" }),
    close,
    open: () => browse("agents"),
    projects: () => browse(menu === "projects" ? "closed" : "projects"),
  };

  const start = active && steering === undefined ? selected : undefined;

  return {
    actions,
    binding,
    start,
    steer: active ? steering : undefined,
    started: (pick: AgentPick) => {
      lastPicks.set(remembered(lastPicks.get(), pick));
      dispatch({ type: "sent" });
    },
    state,
  };
}
