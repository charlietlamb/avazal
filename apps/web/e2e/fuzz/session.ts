import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page, TestInfo } from "@playwright/test";
import type { Rng } from "./rng";

const FAILURES = fileURLToPath(
  new URL("../test-results/fuzz", import.meta.url)
);

export interface FuzzContext {
  readonly log: string[];
  readonly page: Page;
  readonly rng: Rng;
  readonly seed: number;
}

type FuzzAction<C extends FuzzContext> = (fuzz: C) => Promise<string>;

export type WeightedActions<C extends FuzzContext> = readonly (readonly [
  string,
  FuzzAction<C>,
  number,
])[];

export interface SessionPlan {
  readonly minutes?: number;
  readonly seed: number;
  readonly steps: number;
}

export interface Session<C extends FuzzContext> {
  readonly actions: WeightedActions<C>;
  readonly check: (fuzz: C) => Promise<void>;
  readonly fuzz: C;
  readonly label?: string;
  readonly onStep?: (fuzz: C, step: number) => Promise<void>;
  readonly plan: SessionPlan;
  readonly verify?: (fuzz: C) => Promise<void>;
}

const saveFailure = async <C extends FuzzContext>(
  { fuzz, label = "fuzz", plan }: Session<C>,
  error: unknown,
  info: TestInfo
) => {
  mkdirSync(FAILURES, { recursive: true });
  const base = `${FAILURES}/${label}-seed-${plan.seed}`;
  writeFileSync(
    `${base}.json`,
    JSON.stringify(
      { error: String(error), log: fuzz.log, seed: plan.seed },
      null,
      2
    )
  );
  await info.attach(`${label} seed ${plan.seed}`, {
    path: `${base}.json`,
    contentType: "application/json",
  });
  await fuzz.page.screenshot({ path: `${base}.png` }).catch(() => undefined);
};

export const runSession = async <C extends FuzzContext>(
  session: Session<C>,
  info: TestInfo
) => {
  const {
    actions,
    check,
    fuzz,
    label = "fuzz",
    onStep,
    plan,
    verify,
  } = session;
  const deadline =
    plan.minutes === undefined ? null : Date.now() + plan.minutes * 60_000;
  const choices = actions.map(
    ([name, run, weight]) => [[name, run] as const, weight] as const
  );
  try {
    for (
      let step = 0;
      deadline === null ? step < plan.steps : Date.now() < deadline;
      step += 1
    ) {
      const [name, action] = fuzz.rng.weighted(choices);
      const detail = await action(fuzz);
      fuzz.log.push(`${step} ${name} ${detail}`);
      await check(fuzz);
      await onStep?.(fuzz, step);
    }
    await verify?.(fuzz);
  } catch (error) {
    await saveFailure(session, error, info);
    throw error;
  }
  await info.attach(`${label} log ${plan.seed}`, {
    body: fuzz.log.join("\n"),
    contentType: "text/plain",
  });
  return fuzz.log;
};
