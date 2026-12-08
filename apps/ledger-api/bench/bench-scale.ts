import type { BenchScale } from "../tests/support/bench-org";

export const scaleOptions = {
  events: { type: "string", default: "40000" },
  people: { type: "string", default: "2000" },
  asks: { type: "string", default: "3000" },
  snapshot: { type: "string", default: ".e2e/perf/seed" },
} as const;

export const scaleOf = (values: {
  readonly asks?: string;
  readonly events?: string;
  readonly people?: string;
}): BenchScale => ({
  events: Number(values.events),
  people: Number(values.people),
  asks: Number(values.asks),
});
