import { accessKindOf } from "@avazal/schema/agents/connections/access";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { deviceOf } from "@/agents/agent-labels";
import type { AgentOption } from "@/agents/composer/agent-choices";

export type RouteNotice =
  | {
      readonly _tag: "Offline";
      readonly fallback: AgentOption | undefined;
      readonly fallbackLabel: string;
      readonly text: string;
    }
  | {
      readonly _tag: "Browser";
      readonly label: string;
      readonly text: string;
      readonly url: string | undefined;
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
  if (!inDesktopApp) {
    return {
      _tag: "Browser",
      label: `Open in ${info.name} ↗`,
      text: `Your ${info.plan ?? info.name} plan runs from the Avazal app on your Mac.`,
      url: info.web,
    };
  }
  const fallback = options.find(
    (option) =>
      option.harness === selected.harness && deviceOf(option.access) === null
  );
  return {
    _tag: "Offline",
    fallback,
    fallbackLabel:
      fallback === undefined
        ? ""
        : `Use ${routeCopy(fallback.harness, accessKindOf(fallback.access)).short}`,
    text: `${device.deviceName} is offline. The run starts when it's back.`,
  };
};
