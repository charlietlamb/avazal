import {
  DEMO_API_PATH,
  type DemoScenarioInfo,
  DemoScenarios,
} from "@avazal/schema/dev/demo";
import { Option, Schema } from "effect";

const TRIGGERS_TIMEOUT_MS = 2000;

const decodeScenarios = Schema.decodeUnknownOption(DemoScenarios);

export interface Triggers {
  readonly active: string | null;
  readonly playing: boolean;
  readonly scenarios: readonly Pick<DemoScenarioInfo, "label" | "name">[];
}

const toTriggers = ({ scenarios, state }: DemoScenarios): Triggers => ({
  scenarios: scenarios.map(({ name, label }) => ({ name, label })),
  active: state.scenario,
  playing: state.playing,
});

const triggersUrl = (apiUrl: string, route: string) =>
  new URL(`${DEMO_API_PATH}/${route}`, apiUrl);

export const readTriggers = (apiUrl: string): Promise<Triggers | null> =>
  fetch(triggersUrl(apiUrl, "scenarios"), {
    signal: AbortSignal.timeout(TRIGGERS_TIMEOUT_MS),
  })
    .then((response) => (response.ok ? response.json() : null))
    .then((body: unknown) =>
      Option.getOrNull(Option.map(decodeScenarios(body), toTriggers))
    )
    .catch(() => null);

export const sendTrigger = (
  apiUrl: string,
  route: "next" | "scenario" | "play" | "stop",
  body: Record<string, string> = {}
) =>
  fetch(triggersUrl(apiUrl, route), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TRIGGERS_TIMEOUT_MS),
  }).then(
    (response) => {
      if (!response.ok) {
        console.error(`demo trigger ${route} failed: ${response.status}`);
      }
    },
    (error: unknown) =>
      console.error(`demo trigger ${route} failed: ${String(error)}`)
  );
