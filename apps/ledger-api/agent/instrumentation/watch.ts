import { agentHost } from "@avazal/ledger/agent/agent-host";
import { defineInstrumentation } from "eve/instrumentation";

interface Scoped {
  readonly idempotencyKey: string;
  readonly scope: {
    readonly attempt: number;
    readonly runId: string;
    readonly sessionId: string;
  };
}

const turn =
  (open: boolean) =>
  ({ scope }: Scoped) =>
    agentHost().watch({
      key: `turn:${scope.runId}:${scope.attempt}`,
      kind: "turn",
      open,
      runId: scope.sessionId,
    });

const call =
  (open: boolean) =>
  ({ idempotencyKey, scope }: Scoped) =>
    agentHost().watch({
      key: idempotencyKey,
      kind: "call",
      open,
      runId: scope.sessionId,
    });

export default defineInstrumentation({
  events: {
    "model.started": turn(true),
    "model.retried": turn(false),
    "model.settled": turn(false),
    "call.requested": call(true),
    "call.settled": call(false),
  },
});
