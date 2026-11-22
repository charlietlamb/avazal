import type { MenuItemConstructorOptions } from "electron";
import type { Triggers } from "./demo-triggers";

export interface DemoMenuActions {
  readonly openInBrowser: () => void;
  readonly reset: (reseed: boolean) => void;
  readonly showControls: () => void;
  readonly stopAndQuit: () => void;
  readonly trigger: (route: "next" | "play" | "stop") => void;
  readonly useScenario: (name: string) => void;
}

const scenarioItems = (
  triggers: Triggers | null,
  actions: DemoMenuActions
): MenuItemConstructorOptions[] =>
  triggers === null || triggers.scenarios.length === 0
    ? [{ label: "No Scenarios Yet", enabled: false }]
    : triggers.scenarios.map(({ name, label }) => ({
        id: `demo.scenario.${name}`,
        label,
        type: "radio",
        checked: name === triggers.active,
        click: () => actions.useScenario(name),
      }));

export const demoMenu = (
  actions: DemoMenuActions,
  busy: boolean,
  triggers: Triggers | null
): MenuItemConstructorOptions => {
  const live = triggers !== null && !busy;
  return {
    label: "Demo",
    submenu: [
      {
        id: "demo.reset",
        label: "Reset Demo",
        accelerator: "CmdOrCtrl+Shift+R",
        enabled: !busy,
        click: () => actions.reset(false),
      },
      {
        id: "demo.reseed",
        label: "Reset with Fresh Dates",
        enabled: !busy,
        click: () => actions.reset(true),
      },
      { type: "separator" },
      {
        id: "demo.next",
        label: "Next Message",
        accelerator: "CmdOrCtrl+Shift+N",
        enabled: live,
        click: () => actions.trigger("next"),
      },
      {
        id: "demo.scenario",
        label: "Scenario",
        enabled: live,
        submenu: scenarioItems(triggers, actions),
      },
      {
        id: "demo.play",
        label: "Play Scenario",
        enabled: live && triggers.active !== null && !triggers.playing,
        click: () => actions.trigger("play"),
      },
      {
        id: "demo.pause",
        label: "Stop Scenario",
        enabled: live && triggers.playing,
        click: () => actions.trigger("stop"),
      },
      { type: "separator" },
      {
        id: "demo.controls",
        label: "Show Demo Controls",
        accelerator: "CmdOrCtrl+Shift+D",
        click: actions.showControls,
      },
      {
        id: "demo.browser",
        label: "Open in Browser",
        click: actions.openInBrowser,
      },
      { type: "separator" },
      {
        id: "demo.stop",
        label: "Stop Demo and Quit",
        enabled: !busy,
        click: actions.stopAndQuit,
      },
    ],
  };
};
