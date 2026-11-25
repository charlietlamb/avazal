import { app, ipcMain, session, shell } from "electron";
import type { CookieJar } from "../auth/cookie-jar";
import { signInAsTestOrg } from "../auth/test-org";
import { makeControlsWindow } from "./controls-window";
import { demoMenu } from "./demo-menu";
import {
  type DemoConfig,
  runScript,
  stackHealthy,
  startStack,
} from "./demo-stack";
import {
  DEMO_ACTION_CHANNEL,
  type DemoStatus,
  isDemoAction,
  stepsAt,
} from "./demo-state";
import { problemOf, RESEED, RESET, START, STOP, type Task } from "./demo-tasks";
import { readTriggers, sendTrigger, type Triggers } from "./demo-triggers";
import { DEMO_ICON } from "./demo-window";
import { makeLoadingWindow } from "./loading-window";

const WATCH_MS = 4000;

export const makeDemo = ({
  demo,
  apiUrl,
  webUrl,
  hidden,
  jar,
  reload,
  changed,
}: {
  readonly demo: DemoConfig;
  readonly apiUrl: string;
  readonly webUrl: string;
  readonly hidden: boolean;
  readonly jar: Promise<CookieJar>;
  readonly reload: () => Promise<void>;
  readonly changed: () => void;
}) => {
  const loading = makeLoadingWindow(hidden);
  const controls = makeControlsWindow({ webUrl, hidden });
  let busy = false;
  let status: DemoStatus = "starting";
  let triggers: Triggers | null = null;

  app.dock?.setIcon(DEMO_ICON);

  const publish = () => {
    controls.update({ status, busy });
    changed();
  };

  const settle = (next: DemoStatus, nextBusy: boolean) => {
    status = next;
    busy = nextBusy;
    publish();
  };

  const signIn = async () => signInAsTestOrg(apiUrl, await jar);

  const freshSession = async () => {
    await session.defaultSession.clearStorageData();
    await session.defaultSession.clearCache();
    (await jar).clear();
    await signIn();
  };

  const run = async (
    task: Task,
    work: (step: (index: number) => void) => Promise<void>
  ) => {
    const step = (index: number) =>
      loading.show({
        title: task.title,
        steps: stepsAt(task.steps, index),
        problem: null,
        dismiss: task.dismiss,
      });
    for (;;) {
      step(0);
      try {
        await work(step);
        return true;
      } catch (error) {
        const choice = await loading.ask({
          title: task.title,
          steps: [],
          problem: problemOf(error, task),
          dismiss: task.dismiss,
        });
        if (choice === "dismiss") {
          loading.close();
          return false;
        }
      }
    }
  };

  const healthStatus = async (): Promise<DemoStatus> =>
    (await stackHealthy(apiUrl)) ? "running" : "down";

  const watch = async () => {
    if (busy) {
      return;
    }
    const [health, next] = await Promise.all([
      healthStatus(),
      readTriggers(apiUrl),
    ]);
    if (
      !busy &&
      (health !== status || JSON.stringify(next) !== JSON.stringify(triggers))
    ) {
      status = health;
      triggers = next;
      publish();
    }
  };

  const exclusive = async (during: DemoStatus, work: () => Promise<void>) => {
    if (busy) {
      return;
    }
    settle(during, true);
    try {
      await work();
    } finally {
      settle(await healthStatus(), false);
      await watch();
    }
  };

  const launch = async () => {
    settle("starting", true);
    const ready =
      ((await stackHealthy(apiUrl)) &&
        (await freshSession().then(
          () => true,
          () => false
        ))) ||
      (await run(START, async (step) => {
        if (!(await stackHealthy(apiUrl))) {
          await startStack(demo, step);
        }
        step(START.steps.length - 1);
        await freshSession();
      }));
    settle(ready ? "running" : "down", false);
    if (ready) {
      setInterval(watch, WATCH_MS);
      await watch();
    }
    return ready;
  };

  const reset = (reseed: boolean) =>
    exclusive("resetting", async () => {
      const task = reseed ? RESEED : RESET;
      const done = await run(task, async (step) => {
        await runScript(demo.root, "bash", [
          demo.script,
          "reset",
          ...(reseed ? ["--reseed"] : []),
        ]);
        step(1);
        await freshSession();
        await reload();
      });
      if (done) {
        loading.close();
      }
    });

  const stopAndQuit = () =>
    exclusive("stopping", async () => {
      const stopped = await run(STOP, () =>
        runScript(demo.root, "bash", [demo.script, "down"]).then(
          () => undefined
        )
      );
      if (stopped) {
        app.quit();
      }
    });

  ipcMain.on(DEMO_ACTION_CHANNEL, (event, action: unknown) => {
    if (!isDemoAction(action)) {
      return;
    }
    if (loading.owns(event.sender)) {
      loading.answer(action);
    } else if (controls.owns(event.sender) && action === "reset") {
      reset(false);
    } else if (controls.owns(event.sender) && action === "reseed") {
      reset(true);
    }
  });

  const menu = () =>
    demoMenu(
      {
        reset: (reseed) => {
          reset(reseed);
        },
        trigger: (route) => {
          sendTrigger(apiUrl, route).then(watch);
        },
        useScenario: (name) => {
          sendTrigger(apiUrl, "scenario", { name }).then(watch);
        },
        showControls: controls.show,
        openInBrowser: () => {
          shell.openExternal(webUrl);
        },
        stopAndQuit: () => {
          stopAndQuit();
        },
      },
      busy,
      triggers
    );

  return { launch, signIn, menu, loaded: loading.close };
};

export type Demo = ReturnType<typeof makeDemo>;
