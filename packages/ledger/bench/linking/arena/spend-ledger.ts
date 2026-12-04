import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Effect, Layer, Schedule } from "effect";
import {
  JudgeError,
  type JudgeQuestion,
  LinkJudge,
} from "../../../src/links/judge";
import { releaseLock, tryLock } from "./file-lock";

const LOCK_TTL_MS = 60_000;

type Status = "opening" | "reserved" | "settled" | "failed";

interface Entry {
  readonly at: string;
  readonly id: string;
  readonly reason?: string;
  readonly run: string;
  readonly slug: string;
  readonly status: Status;
  readonly usd: number;
}

export interface SpendLimits {
  readonly poolUsd: number;
  readonly slugUsd: number;
}

export interface Opening {
  readonly slug: string;
  readonly source: string;
  readonly usd: number;
}

const entriesOf = (path: string): Entry[] =>
  existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Entry)
    : [];

export const ledgerSpend = (path: string) => {
  const latest = [
    ...new Map(entriesOf(path).map((entry) => [entry.id, entry])).values(),
  ];
  const usdOf = (entries: readonly Entry[]) =>
    entries.reduce((sum, { usd }) => sum + usd, 0);
  const tally = (entries: readonly Entry[]) => ({
    usd: usdOf(entries),
    attempts: entries.filter(({ status }) => status !== "opening").length,
    failed: entries.filter(({ status }) => status === "failed").length,
    failedUsd: usdOf(entries.filter(({ status }) => status === "failed")),
  });
  return {
    poolUsd: usdOf(latest),
    slug: (slug: string) =>
      tally(latest.filter((entry) => entry.slug === slug)),
    run: (slug: string, run: string) =>
      tally(latest.filter((entry) => entry.slug === slug && entry.run === run)),
  };
};

const append = (path: string, entry: Omit<Entry, "at">) =>
  appendFileSync(
    path,
    `${JSON.stringify({ ...entry, at: new Date().toISOString() })}\n`
  );

const locked = <A>(path: string, body: () => A) =>
  Effect.suspend(() =>
    tryLock(`${path}.lock`, LOCK_TTL_MS)
      ? Effect.void
      : new JudgeError({ reason: `spend ledger ${path} is locked` })
  ).pipe(
    Effect.retry(Schedule.spaced("5 millis").pipe(Schedule.upTo("2 minutes"))),
    Effect.map(() => {
      try {
        return body();
      } finally {
        releaseLock(`${path}.lock`);
      }
    })
  );

export const openLedger = (path: string, openings: () => readonly Opening[]) =>
  Effect.suspend(() => {
    const found = openings();
    return locked(path, () => {
      const opened = new Set(entriesOf(path).map(({ id }) => id));
      for (const { source, slug, usd } of found) {
        const id = `opening:${source}`;
        if (!opened.has(id)) {
          append(path, { id, slug, run: "opening", usd, status: "opening" });
        }
      }
    });
  });

export const ledgerJudge = (
  path: string,
  slug: string,
  run: string,
  limits: SpendLimits,
  estimateUsd: (state: unknown, questions: readonly JudgeQuestion[]) => number
) =>
  Layer.effect(
    LinkJudge,
    Effect.map(LinkJudge, (inner) =>
      LinkJudge.of({
        model: inner.model,
        decide: (state, questions) => {
          const id = randomUUID();
          const usd = estimateUsd(state, questions);
          const reserve = locked(path, () => {
            const spend = ledgerSpend(path);
            const allowed =
              spend.slug(slug).usd + usd <= limits.slugUsd &&
              spend.poolUsd + usd <= limits.poolUsd;
            if (allowed) {
              append(path, { id, slug, run, usd, status: "reserved" });
            }
            return allowed;
          });
          return reserve.pipe(
            Effect.flatMap((allowed) =>
              allowed
                ? inner.decide(state, questions).pipe(
                    Effect.tap((decision) =>
                      locked(path, () =>
                        append(path, {
                          id,
                          slug,
                          run,
                          usd: decision.costUsd,
                          status: "settled",
                        })
                      )
                    ),
                    Effect.tapError(({ reason }) =>
                      locked(path, () =>
                        append(path, {
                          id,
                          slug,
                          run,
                          usd,
                          status: "failed",
                          reason,
                        })
                      )
                    )
                  )
                : new JudgeError({ reason: "budget exhausted" })
            )
          );
        },
      })
    )
  );
