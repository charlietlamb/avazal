import type { PhaseRecord } from "./media-load-recorder";

export type PhaseKind = "view" | "scroll";

export interface FileTiming {
  readonly name: string;
  readonly requestStart: number;
  readonly responseEnd: number;
  readonly responseStart: number;
  readonly startTime: number;
  readonly transferSize: number;
}

export interface PhaseSample {
  readonly filesInfo: number;
  readonly kind: PhaseKind;
  readonly mediaRequests: number;
  readonly name: string;
  readonly record: PhaseRecord;
  readonly scenario: string;
  readonly serverMs: readonly number[];
  readonly timings?: readonly FileTiming[];
}

export const latencies = (sample: PhaseSample) =>
  Object.entries(sample.record.painted).map(([name, painted]) => {
    const seen = sample.record.seen[name] ?? sample.record.started;
    const from =
      sample.kind === "scroll"
        ? Math.max(seen, sample.record.started)
        : sample.record.started;
    return painted - from;
  });

/* First visual is whichever paints first: the inline blurred preview or the image itself. */
export const firstVisuals = (sample: PhaseSample) =>
  Object.entries(sample.record.painted).map(([name, painted]) => {
    const seen = sample.record.seen[name] ?? sample.record.started;
    const from =
      sample.kind === "scroll"
        ? Math.max(seen, sample.record.started)
        : sample.record.started;
    return Math.min(painted, sample.record.previewed?.[name] ?? painted) - from;
  });

export const afterSeen = (sample: PhaseSample) =>
  Object.entries(sample.record.painted).map(
    ([name, painted]) =>
      painted -
      Math.max(
        sample.record.seen[name] ?? sample.record.started,
        sample.record.started
      )
  );

const percentile = (values: readonly number[], p: number) => {
  if (values.length === 0) {
    return Number.NaN;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1
  );
  return sorted[Math.max(0, index)] ?? Number.NaN;
};

const ms = (value: number) =>
  Number.isNaN(value) ? "-" : String(Math.round(value));

const median = (values: readonly number[]) => percentile(values, 50);

export const summarize = (samples: readonly PhaseSample[]) => {
  const groups = new Map<string, PhaseSample[]>();
  for (const sample of samples) {
    const key = `${sample.scenario} | ${sample.name}`;
    groups.set(key, [...(groups.get(key) ?? []), sample]);
  }
  const rows = [...groups].map(([key, group]) => {
    const values = group.flatMap(latencies);
    const stuck = group.reduce(
      (total, sample) =>
        total +
        Object.keys(sample.record.seen).filter(
          (name) => sample.record.painted[name] === undefined
        ).length,
      0
    );
    const count = (pick: (record: PhaseSample["record"]) => object) =>
      group.reduce(
        (total, sample) => total + Object.keys(pick(sample.record)).length,
        0
      );
    const seen = group.flatMap(afterSeen);
    const visual = group.flatMap(firstVisuals);
    const server = group.flatMap((sample) => sample.serverMs);
    return {
      key,
      line: `| ${key} | ${values.length} | ${ms(percentile(values, 50))} | ${ms(percentile(values, 95))} | ${ms(percentile(values, 99))} | ${ms(percentile(visual, 50))} / ${ms(percentile(visual, 95))} | ${ms(percentile(seen, 95))} | ${stuck} | ${count((r) => r.failed)} / ${count((r) => r.carded ?? {})} | ${median(group.map((s) => s.mediaRequests))} | ${median(group.map((s) => s.filesInfo))} | ${ms(percentile(server, 50))} / ${ms(percentile(server, 95))} |`,
    };
  });
  return [
    "| scenario | phase | images | p50 | p95 | p99 | first visual p50/p95 | on screen to paint p95 | never painted | cards at end / ever | media requests | files.info | server p50/p95 |",
    "| - | - | - | - | - | - | - | - | - | - | - | - | - |",
    ...rows.map((row) => row.line),
  ].join("\n");
};

const absolute = (source: string) =>
  new URL(source).pathname + new URL(source).search;

/* Splits each painted image's wait into: on screen to request start, request to first byte, download, and last byte to paint. */
const breakdown = (sample: PhaseSample) =>
  Object.entries(sample.record.painted).flatMap(([name, painted]) => {
    const source = sample.record.sources?.[name];
    const timing =
      source === undefined
        ? undefined
        : sample.timings?.findLast(
            (entry) => absolute(entry.name) === absolute(source)
          );
    if (timing === undefined) {
      return [];
    }
    const seen = Math.max(
      sample.record.seen[name] ?? sample.record.started,
      sample.record.started
    );
    return [
      {
        queued: timing.startTime - seen,
        waiting: timing.responseStart - timing.startTime,
        download: timing.responseEnd - timing.responseStart,
        paint: painted - timing.responseEnd,
        cached: timing.transferSize === 0,
      },
    ];
  });

export const summarizeBreakdown = (samples: readonly PhaseSample[]) => {
  const groups = new Map<string, PhaseSample[]>();
  for (const sample of samples) {
    const key = `${sample.scenario} | ${sample.name}`;
    groups.set(key, [...(groups.get(key) ?? []), sample]);
  }
  const rows = [...groups].map(([key, group]) => {
    const parts = group.flatMap(breakdown);
    const cell = (pick: (part: (typeof parts)[number]) => number) => {
      const values = parts.map(pick);
      return `${ms(percentile(values, 50))} / ${ms(percentile(values, 95))}`;
    };
    return `| ${key} | ${parts.length} | ${parts.filter((part) => part.cached).length} | ${cell((part) => part.queued)} | ${cell((part) => part.waiting)} | ${cell((part) => part.download)} | ${cell((part) => part.paint)} |`;
  });
  return [
    "| scenario | phase | matched | from cache | on screen → request p50/p95 | request → first byte | download | last byte → paint |",
    "| - | - | - | - | - | - | - | - |",
    ...rows,
  ].join("\n");
};
