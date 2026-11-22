export const DEMO_STATE_CHANNEL = "avazal:demo:state";
export const DEMO_ACTION_CHANNEL = "avazal:demo:action";

export type StepStatus = "done" | "active" | "pending";

export interface DemoStep {
  readonly label: string;
  readonly status: StepStatus;
}

export interface DemoProblem {
  readonly detail: string;
  readonly fix: string;
  readonly title: string;
}

export interface LoadingState {
  readonly dismiss: string;
  readonly problem: DemoProblem | null;
  readonly steps: readonly DemoStep[];
  readonly title: string;
}

export type DemoAction = "retry" | "dismiss";

export const isDemoAction = (value: unknown): value is DemoAction =>
  value === "retry" || value === "dismiss";

const statusAt = (index: number, active: number): StepStatus => {
  if (index < active) {
    return "done";
  }
  return index === active ? "active" : "pending";
};

export const stepsAt = (
  labels: readonly string[],
  active: number
): readonly DemoStep[] =>
  labels.map((label, index) => ({ label, status: statusAt(index, active) }));

export class DemoFailure extends Error {
  readonly problem: DemoProblem;

  constructor(problem: DemoProblem) {
    super(problem.title);
    this.problem = problem;
  }
}
