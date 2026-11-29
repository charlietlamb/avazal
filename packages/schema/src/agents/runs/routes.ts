import { Option } from "effect";
import type { AccessKind, RunAccess } from "../connections/access";
import { HARNESS_IDS, HARNESS_INFO } from "./catalog";
import type { Capabilities, HarnessId } from "./harness";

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
  hoplite: { key: stream(["queue"]), oauth: poll(["queue"]) },
  fake: { key: stream(["steer", "queue"]) },
} satisfies Record<HarnessId, Partial<Record<AccessKind, Capabilities>>>;

const routesOfHarness: Readonly<
  Record<HarnessId, Partial<Record<RunAccess, Capabilities>>>
> = ROUTES;

export const routeOf = (harness: HarnessId, access: RunAccess) =>
  Option.fromNullable(routesOfHarness[harness][access]);

export const harnessesWith = (access: AccessKind) =>
  HARNESS_IDS.filter(
    (id) => id !== "fake" && Option.isSome(routeOf(id, access))
  );

export const KEY_AGENT_NAMES = new Intl.ListFormat("en-GB", {
  type: "disjunction",
}).format(harnessesWith("key").map((id) => HARNESS_INFO[id].name));
