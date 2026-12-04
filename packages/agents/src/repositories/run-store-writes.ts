import { agentRun } from "@avazal/db/schema";
import { RouteDelivery } from "@avazal/schema/agents/runs/run";
import type { ThreadReply } from "@avazal/triggers/runs/run-replies";
import { eq, sql } from "drizzle-orm";
import { Array as Arr, Effect, Schema } from "effect";
import { linkedTo, type StoreContext } from "./run-store-context";

const encodeDeliveries = Schema.encodeSync(Schema.Array(RouteDelivery));

export const makeRunWrites = ({ patch, patched }: StoreContext) => ({
  touch: (
    organizationId: string,
    harness: string,
    externalId: string,
    at: Date
  ) =>
    patched(
      { updatedAt: at },
      linkedTo(organizationId, harness, externalId)
    ).pipe(Effect.withSpan("RunStore.touch")),
  attach: (runId: string, external: { id: string; url: string | null }) =>
    patch(
      { externalId: external.id, externalUrl: external.url },
      eq(agentRun.id, runId)
    ).pipe(Effect.withSpan("RunStore.attach")),
  recordDeliveries: (runId: string, deliveries: readonly RouteDelivery[]) =>
    Arr.isEmptyReadonlyArray(deliveries)
      ? Effect.void
      : patch(
          {
            deliveries: sql`coalesce(${agentRun.deliveries}, '[]'::jsonb) || ${JSON.stringify(
              encodeDeliveries(deliveries)
            )}::jsonb`,
          },
          eq(agentRun.id, runId)
        ).pipe(Effect.withSpan("RunStore.recordDeliveries")),
  reply: (runId: string, reply: ThreadReply) =>
    patch({ reply }, eq(agentRun.id, runId)).pipe(
      Effect.withSpan("RunStore.reply")
    ),
});
