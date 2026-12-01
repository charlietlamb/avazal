import { expect, test } from "bun:test";
import { runtimeStats } from "../src/observability/runtime-stats";

const MB = 1024 * 1024;

test("reports CPU as a share of wall time, the 99th percentile and worst event loop lag, and memory", () => {
  const lagsMs = [...Array.from({ length: 118 }, () => 1), 40, 250];
  expect(
    runtimeStats({
      cpuMicros: 30_000_000,
      wallMs: 60_000,
      lagsMs,
      rssBytes: 256 * MB,
      heapBytes: 140 * MB,
      externalBytes: 45 * MB,
    })
  ).toEqual({
    cpuPercent: 50,
    lagP99Ms: 40,
    lagMaxMs: 250,
    rssMb: 256,
    heapMb: 140,
    externalMb: 45,
  });
});

test("reports no lag when nothing was sampled", () => {
  expect(
    runtimeStats({
      cpuMicros: 0,
      wallMs: 1000,
      lagsMs: [],
      rssBytes: 0,
      heapBytes: 0,
      externalBytes: 0,
    })
  ).toEqual({
    cpuPercent: 0,
    lagP99Ms: 0,
    lagMaxMs: 0,
    rssMb: 0,
    heapMb: 0,
    externalMb: 0,
  });
});
