import type { Capabilities, HarnessId } from "@avazal/harnesses/schema/harness";
import { Option } from "effect";
import {
  type AccessKind,
  isConnectionAccess,
  type RunAccess,
} from "../connections/access";
import { HARNESS_IDS, HARNESS_INFO } from "./catalog";

const stream = (delivery: Capabilities["delivery"]): Capabilities => ({
  transport: "stream",
  delivery,
  steps: true,
});

const poll = (delivery: Capabilities["delivery"]): Capabilities => ({
  transport: "poll",
  delivery,
  steps: false,
});

const push = (delivery: Capabilities["delivery"]): Capabilities => ({
  transport: "push",
  delivery,
  steps: false,
});

const link = (delivery: Capabilities["delivery"]): Capabilities => ({
  transport: "link",
  delivery,
  steps: false,
});

export const ROUTES = {
  claude: {
    device: link(["queue"]),
    routine: link([]),
    key: stream(["queue", "interrupt"]),
    mirror: push(["queue"]),
  },
  codex: {
    device: poll([]),
    key: stream(["steer", "interrupt"]),
    mirror: push(["queue"]),
  },
  cursor: { key: stream(["queue", "steer"]) },
  devin: { key: poll(["steer"]) },
  capy: { key: stream(["steer", "queue", "interrupt"]) },
  hoplite: { oauth: poll(["queue"]), key: stream(["queue"]) },
  fake: { key: stream(["steer", "queue"]) },
} satisfies Record<HarnessId, Partial<Record<AccessKind, Capabilities>>>;

const routesOfHarness: Readonly<
  Record<HarnessId, Partial<Record<RunAccess, Capabilities>>>
> = ROUTES;

export const routeOf = (harness: HarnessId, access: RunAccess) =>
  Option.fromNullable(routesOfHarness[harness][access]);

export const routesOf = (harness: HarnessId) =>
  Object.keys(ROUTES[harness]).filter(isConnectionAccess);

export const harnessesWith = (access: AccessKind) =>
  HARNESS_IDS.filter(
    (id) => id !== "fake" && Option.isSome(routeOf(id, access))
  );

export const CONNECTABLE = (Object.keys(ROUTES) as HarnessId[]).filter(
  (id) => id !== "fake"
);

const namesOf = (harnesses: readonly HarnessId[]) =>
  new Intl.ListFormat("en-GB", { type: "disjunction" }).format(
    harnesses.map((id) => HARNESS_INFO[id].name)
  );

export const KEY_AGENT_NAMES = namesOf(harnessesWith("key"));

export const AGENT_NAMES = namesOf(CONNECTABLE);
