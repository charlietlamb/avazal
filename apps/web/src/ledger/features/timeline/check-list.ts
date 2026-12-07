import type { EventView } from "@/ledger/api/contract/event";
import {
  CHECK_OUTCOMES,
  CHECK_RUN,
  type CheckOutcome,
  checkedSha,
  checkOutcome,
  isCheck,
} from "@/ledger/features/timeline/check-outcome";
import {
  ink,
  mono,
  muted,
  type PhraseSegment,
} from "@/ledger/features/timeline/phrase-segment";

export interface CheckItem {
  readonly app: string | undefined;
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly outcome: CheckOutcome;
  readonly runs: number;
  readonly took: string | undefined;
}

const APP_NAME: Readonly<Record<string, string>> = {
  "github-actions": "GitHub Actions",
  vercel: "Vercel",
};

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

export const checkApp = (event: EventView) => {
  const slug = textOf(event.data?.app);
  return textOf(event.data?.appName) ?? (slug && (APP_NAME[slug] ?? slug));
};

const SECOND = 1000;
const MINUTE = 60;

export const tookBetween = (start: unknown, end: unknown) => {
  const from = Date.parse(String(start));
  const to = Date.parse(String(end));
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) {
    return;
  }
  const seconds = Math.round((to - from) / SECOND);
  const minutes = Math.floor(seconds / MINUTE);
  const rest = String(seconds % MINUTE).padStart(2, "0");
  return minutes === 0 ? `${seconds}s` : `${minutes}m ${rest}s`;
};

const isRun = (event: EventView) => event.type === CHECK_RUN;

const keyOf = (event: EventView) =>
  isRun(event)
    ? [checkApp(event), textOf(event.data?.name)].join("\n")
    : event.subject;

export const checkItem = (event: EventView, runs = 1): CheckItem => ({
  id: event.id,
  key: keyOf(event),
  name: textOf(event.data?.name) ?? checkApp(event) ?? "Checks",
  app: isRun(event) ? checkApp(event) : undefined,
  outcome: checkOutcome(event),
  runs,
  took: tookBetween(event.data?.startedAt, event.data?.completedAt),
});

const RANK: Readonly<Record<CheckOutcome, number>> = {
  failed: 0,
  skipped: 1,
  passed: 2,
};

export const checkItems = (events: readonly EventView[]): CheckItem[] => {
  const runs = events.filter(isRun);
  return [...Map.groupBy(runs.length > 0 ? runs : events, keyOf).values()]
    .flatMap((group) => {
      const latest = group.at(-1);
      return latest ? [checkItem(latest, group.length)] : [];
    })
    .sort((a, b) => RANK[a.outcome] - RANK[b.outcome]);
};

export const outcomeCounts = (outcomes: readonly CheckOutcome[]) =>
  CHECK_OUTCOMES.map((outcome) => ({
    outcome,
    count: outcomes.filter((each) => each === outcome).length,
  })).filter(({ count }) => count > 0);

const leadOf = (items: readonly CheckItem[]): PhraseSegment[] => {
  const failed = items.filter(({ outcome }) => outcome === "failed");
  const named = failed.length > 0 ? failed : items;
  const [only] = named;
  if (named.length === 1 && only) {
    return [ink(only.name), muted(`${only.outcome} on`)];
  }
  return [
    muted(
      failed.length > 0
        ? `${failed.length} checks failed on`
        : "checks passed on"
    ),
  ];
};

export const checksPhrase = (
  items: readonly CheckItem[],
  sha: string | undefined
): PhraseSegment[] => [...leadOf(items), mono(sha)];

export const gatherChecks = (events: readonly EventView[]): EventView[] => {
  const lastAt = new Map(
    events.flatMap((event, index) => {
      const sha = checkedSha(event);
      return sha === undefined ? [] : [[sha, index] as const];
    })
  );
  const bySha = Map.groupBy(events.filter(isCheck), (event) =>
    String(checkedSha(event))
  );
  return events.flatMap((event, index) => {
    const sha = checkedSha(event);
    if (sha === undefined) {
      return [event];
    }
    return lastAt.get(sha) === index ? (bySha.get(sha) ?? []) : [];
  });
};
