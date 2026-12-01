import { TaskItemPane } from "@/panes/lazy-panes";
import { newPane, type Pane } from "@/panes/pane-layout";
import { forgetPaneRouter, paneRouterFor } from "@/panes/pane-routers";

interface Warm {
  readonly pane: Pane;
  readonly ready: Promise<unknown>;
}

let warm: Warm | null = null;

const load = (pane: Pane) =>
  Promise.all([
    paneRouterFor(pane.id, pane.href).load(),
    TaskItemPane.preload(),
  ]);

export const warmItemPane = (href: string) => {
  if (warm !== null) {
    forgetPaneRouter(warm.pane.id);
  }
  const pane = newPane(href);
  const prepared = { pane, ready: load(pane) };
  prepared.ready.catch(() => undefined);
  warm = prepared;
  return () => {
    if (warm === prepared) {
      warm = null;
      forgetPaneRouter(pane.id);
    }
  };
};

export const prepareItemPane = async (href: string): Promise<Pane> => {
  const taken = warm;
  warm = null;
  const pane = taken?.pane ?? newPane(href);
  const router = paneRouterFor(pane.id, pane.href);
  try {
    if (taken === null) {
      await load(pane);
    } else {
      await taken.ready;
      router.history.replace(href);
      await router.load();
    }
  } catch (error) {
    forgetPaneRouter(pane.id);
    throw error;
  }
  return { id: pane.id, href: router.state.location.href };
};
