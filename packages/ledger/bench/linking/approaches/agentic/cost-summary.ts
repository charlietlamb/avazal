import type { ArenaRow } from "../../arena/score";

interface Timing {
  readonly extraCalls: number;
  readonly extraProviderMs: number;
  readonly extraUsd: number;
  readonly extraWallMs: number;
  readonly routed: boolean;
}

const p95 = (values: readonly number[]) =>
  values.toSorted((left, right) => left - right)[
    Math.ceil(values.length * 0.95) - 1
  ] ?? null;

const total = (row: ArenaRow, key: "ms" | "costUsd") =>
  row.calls.reduce((sum, call) => sum + call[key], 0);

export const extraCost = (
  baseline: ArenaRow,
  variant: ArenaRow & { readonly routed: boolean }
): Timing => {
  const baselineCache = baseline.calls.reduce(
    (sum, call) => sum + (call.cached ? call.ms : 0),
    0
  );
  const variantCache = variant.calls.reduce(
    (sum, call) => sum + (call.cached ? call.ms : 0),
    0
  );
  return {
    extraCalls: variant.calls.length - baseline.calls.length,
    extraUsd: total(variant, "costUsd") - total(baseline, "costUsd"),
    extraProviderMs: total(variant, "ms") - total(baseline, "ms"),
    extraWallMs: variant.ms + variantCache - baseline.ms - baselineCache,
    routed: variant.routed,
  };
};

export const costSummary = (rows: readonly Timing[]) => {
  const escalated = rows.filter(({ routed }) => routed);
  const sum = (field: "extraCalls" | "extraUsd" | "extraWallMs") =>
    rows.reduce((cost, row) => cost + row[field], 0);
  const count = rows.length;
  return {
    count,
    escalated: escalated.length,
    extraCalls: sum("extraCalls"),
    extraUsd: sum("extraUsd"),
    extraUsdPerEscalation: escalated.length
      ? escalated.reduce((cost, row) => cost + row.extraUsd, 0) /
        escalated.length
      : null,
    extraWallP95MsPerEscalation: p95(
      escalated.map(({ extraWallMs }) => extraWallMs)
    ),
    extraProviderP95MsPerEscalation: p95(
      escalated.map(({ extraProviderMs }) => extraProviderMs)
    ),
    extraUsdPer1kEvents: count ? (sum("extraUsd") * 1000) / count : null,
    extraSerialMsPer1kEvents: count
      ? (sum("extraWallMs") * 1000) / count
      : null,
    extraWallP95MsAcrossEvents: p95(rows.map(({ extraWallMs }) => extraWallMs)),
  };
};
