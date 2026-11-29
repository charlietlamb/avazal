import { accessKindOf } from "@avazal/schema/agents/connections/access";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { deviceOf } from "@/agents/agent-labels";
import type { AgentOption } from "@/agents/composer/agent-choices";

export type NoticeAction =
  | {
      readonly _tag: "Use";
      readonly label: string;
      readonly option: AgentOption;
    }
  | { readonly _tag: "Open"; readonly label: string; readonly url: string };

export interface RouteNotice {
  readonly _tag: "Offline" | "Browser";
  readonly action: NoticeAction | null;
  readonly text: string;
}

const fallbackAction = (
  selected: AgentOption,
  options: readonly AgentOption[]
): NoticeAction | null => {
  const option = options.find(
    (candidate) =>
      candidate.harness === selected.harness &&
      deviceOf(candidate.access) === null
  );
  return option === undefined
    ? null
    : {
        _tag: "Use",
        label: `Use ${routeCopy(option.harness, accessKindOf(option.access)).short}`,
        option,
      };
};

export const routeNotice = (
  selected: AgentOption | undefined,
  options: readonly AgentOption[],
  inDesktopApp: boolean
): RouteNotice | null => {
  const device = selected === undefined ? null : deviceOf(selected.access);
  if (selected === undefined || device === null || device.online) {
    return null;
  }
  const info = HARNESS_INFO[selected.harness];
  if (inDesktopApp) {
    return {
      _tag: "Offline",
      action: fallbackAction(selected, options),
      text: `${device.deviceName} is offline. The run starts when it's back.`,
    };
  }
  return {
    _tag: "Browser",
    action:
      info.web === undefined
        ? null
        : { _tag: "Open", label: `Open in ${info.name} ↗`, url: info.web },
    text: `Your ${info.plan ?? info.name} plan runs from the Avazal app on your Mac.`,
  };
};
