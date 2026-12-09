import { Schema } from "effect";
import { DELIVERY_CHANNEL } from "../intake/store/delivery-repository";
import { OrganizationId } from "../schema/ids";

export const SweepTable = Schema.Literal(
  "ask_jobs",
  "deliveries",
  "fires",
  "link_jobs"
);
export type SweepTable = typeof SweepTable.Type;

export const SweepJob = Schema.Struct({
  orgId: OrganizationId,
  table: SweepTable,
});
export type SweepJob = typeof SweepJob.Type;

export const sweepTables = {
  ask_jobs: {
    channel: "ledger_ask_jobs",
    due: "due_at",
    key: "org_id, event_id",
    reasoned: true,
  },
  deliveries: {
    channel: DELIVERY_CHANNEL,
    due: "received_at",
    key: "org_id, id",
    reasoned: true,
  },
  fires: {
    channel: "ledger_fires",
    due: "created_at",
    key: "org_id, id",
    reasoned: true,
    replayable: "outcome is null",
  },
  link_jobs: {
    channel: "ledger_link_jobs",
    due: "due_at",
    key: "org_id, root, linker_version",
    reasoned: false,
  },
} as const satisfies Record<
  SweepTable,
  {
    readonly channel: string;
    readonly due: string;
    readonly key: string;
    readonly reasoned: boolean;
    readonly replayable?: string;
  }
>;

export const sweepTableNames = SweepTable.literals;
