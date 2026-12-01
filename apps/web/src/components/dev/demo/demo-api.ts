import {
  DEMO_API_PATH,
  type DemoFireRequest,
  DemoPresets,
  DemoScenarios,
  DemoState,
} from "@avazal/schema/dev/demo";
import { queryOptions } from "@tanstack/react-query";
import { POLL } from "@/data/policy";
import { jsonBody, requestJson } from "@/lib/network/api";

const path = (name: string) => `${DEMO_API_PATH}/${name}`;

export const demoPresetsQuery = queryOptions({
  queryKey: ["dev", "demo", "presets"],
  queryFn: () => requestJson(DemoPresets, path("presets")),
  retry: false,
  staleTime: Number.POSITIVE_INFINITY,
});

export const demoScenariosQuery = queryOptions({
  queryKey: ["dev", "demo", "scenarios"],
  queryFn: () => requestJson(DemoScenarios, path("scenarios")),
  retry: false,
  staleTime: Number.POSITIVE_INFINITY,
});

export const demoStateQuery = queryOptions({
  queryKey: ["dev", "demo", "state"],
  queryFn: () => requestJson(DemoState, path("state")),
  retry: false,
  refetchInterval: (query) =>
    query.state.data?.playing === true ? POLL.live : POLL.steady,
});

const post = (name: string, body: unknown = {}) =>
  requestJson(DemoState, path(name), jsonBody("POST", body));

export const demoCommands = {
  fire: (request: DemoFireRequest) => post("fire", request),
  next: () => post("next"),
  pick: (name: string) => post("scenario", { name }),
  play: () => post("play"),
  stop: () => post("stop"),
};
