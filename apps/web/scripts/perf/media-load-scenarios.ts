import { control } from "./media-session";

const SLACK_API_MS = Number(process.env.PERF_SLACK_API_MS ?? 150);
const SLACK_FILE_MS = Number(process.env.PERF_SLACK_FILE_MS ?? 80);
const FILES_INFO_PACE_MS = 600;
const OUTAGE_REQUESTS = 60;

export interface FaultScenario {
  readonly beforeOpen?: () => Promise<unknown>;
  readonly configure: () => Promise<unknown>;
  readonly name: string;
}

const baseline = (fileMs = SLACK_FILE_MS) =>
  Promise.all([
    control("/latency", { apiMs: SLACK_API_MS, fileMs }),
    control("/pace", { method: "files.info", intervalMs: FILES_INFO_PACE_MS }),
  ]);

const faults = (input: Record<string, unknown>) =>
  control("/cdn-faults", input);

export const scenariosFrom = (fileIds: readonly string[]) => {
  const all: readonly FaultScenario[] = [
    {
      name: "clean",
      configure: () => Promise.all([baseline(), faults({})]),
    },
    {
      name: "slow cdn",
      configure: () => Promise.all([baseline(300), faults({ jitterMs: 1200 })]),
    },
    {
      name: "flaky cdn",
      configure: () =>
        Promise.all([
          baseline(),
          faults({ failRate: 0.15, rateLimitRate: 0.05 }),
        ]),
    },
    {
      name: "cdn outage then recovery",
      configure: () => Promise.all([baseline(), faults({})]),
      beforeOpen: () =>
        faults({ next: Array.from({ length: OUTAGE_REQUESTS }, () => 503) }),
    },
    {
      name: "expired urls",
      configure: () => Promise.all([baseline(), faults({})]),
      beforeOpen: () =>
        Promise.all(
          fileIds.map((fileId) => control("/expire-file", { fileId }))
        ),
    },
  ];
  const only = process.env.PERF_SCENARIOS;
  return only === undefined
    ? all
    : all.filter((scenario) => new RegExp(only).test(scenario.name));
};
