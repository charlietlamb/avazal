import { DemoFailure, type DemoProblem } from "./demo-state";

export interface Task {
  readonly dismiss: string;
  readonly failed: string;
  readonly steps: readonly string[];
  readonly title: string;
}

export const START: Task = {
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

export const RESET: Task = {
  title: "Resetting the demo",
  steps: ["Restoring demo data", "Signing in"],
  failed: "The demo didn't reset",
  dismiss: "Close",
};

export const RESEED: Task = {
  ...RESET,
  steps: ["Reseeding demo data with fresh dates", "Signing in"],
};

export const STOP: Task = {
  title: "Stopping the demo",
  steps: ["Stopping every demo process"],
  failed: "The demo didn't stop",
  dismiss: "Close",
};

export const problemOf = (error: unknown, task: Task): DemoProblem =>
  error instanceof DemoFailure
    ? error.problem
    : {
        title: task.failed,
        fix: "Try again. Logs are in .e2e/demo and .e2e/demo-desktop in the repository.",
        detail: error instanceof Error ? error.message : String(error),
      };
