import { app, session, shell } from "electron";
import type { CookieJar } from "../auth/cookie-jar";
import { signInAsTestOrg } from "../auth/test-org";
import { demoMenu } from "./demo-menu";
import {
  type DemoConfig,
  runScript,
  stackHealthy,
  startStack,
} from "./demo-stack";
import { DemoFailure, type DemoProblem, stepsAt } from "./demo-state";
import { DEMO_ICON, makeLoadingWindow } from "./loading-window";

interface Task {
  readonly dismiss: string;
  readonly failed: string;
  readonly steps: readonly string[];
  readonly title: string;
}

const START: Task = {
  title: "Getting the demo ready",
  steps: [
    "Starting the database",
    "Loading demo data",
    "Starting the server",
    "Starting the web app",
    "Signing in",
  ],
  failed: "The demo didn't start",
  dismiss: "Quit",
};

const RESET: Task = {
  title: "Resetting the demo",
  steps: ["Restoring demo data", "Signing in"],
  failed: "The demo didn't reset",
  dismiss: "Close",
};

const RESEED: Task = {
  ...RESET,
  steps: ["Reseeding demo data with fresh dates", "Signing in"],
};

const STOP: Task = {
  title: "Stopping the demo",
  steps: ["Stopping every demo process"],
  failed: "The demo didn't stop",
  dismiss: "Close",
};

const problemOf = (error: unknown, task: Task): DemoProblem =>
  error instanceof DemoFailure
    ? error.problem
    : {
        title: task.failed,
        fix: "Try again. Logs are in .e2e/demo and .e2e/demo-desktop in the repository.",
        detail: error instanceof Error ? error.message : String(error),
      };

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
  let busy = false;

  app.dock?.setIcon(DEMO_ICON);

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

  const exclusive = async (work: () => Promise<unknown>) => {
    if (busy) {
      return;
    }
    busy = true;
    changed();
    try {
      await work();
    } finally {
      busy = false;
      changed();
    }
  };

  const launch = async () => {
    if (await stackHealthy(apiUrl)) {
      const ready = await freshSession().then(
        () => true,
        () => false
      );
      if (ready) {
        return true;
      }
    }
    return run(START, async (step) => {
      if (!(await stackHealthy(apiUrl))) {
        await startStack(demo, step);
      }
      step(START.steps.length - 1);
      await freshSession();
    });
  };

  const reset = (reseed: boolean) =>
    exclusive(async () => {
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
    exclusive(async () => {
      const stopped = await run(STOP, () =>
        runScript(demo.root, "bash", [demo.script, "down"]).then(
          () => undefined
        )
      );
      if (stopped) {
        app.quit();
      }
    });

  const menu = () =>
    demoMenu(
      {
        reset: (reseed) => {
          reset(reseed);
        },
        openInBrowser: () => {
          shell.openExternal(webUrl);
        },
        stopAndQuit: () => {
          stopAndQuit();
        },
      },
      busy
    );

  return { launch, signIn, menu, loaded: loading.close };
};

export type Demo = ReturnType<typeof makeDemo>;
