import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";

interface PendingApproval {
  readonly blocker: boolean;
  readonly createdAt: Date;
  readonly id: string;
  readonly openUrl: string;
}

interface ApprovalQuery {
  readonly before: Date;
  readonly orgId: string;
  readonly owner: string;
}

export class PendingApprovals extends Context.Tag(
  "@avazal/ledger/PendingApprovals"
)<
  PendingApprovals,
  {
    readonly list: (
      query: ApprovalQuery
    ) => Effect.Effect<readonly PendingApproval[], StoreUnavailable>;
  }
>() {}
