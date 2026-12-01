import { NotApprover } from "@avazal/schema/agents/runs/decisions-api";
import { CurrentMember, type RunGrant } from "@avazal/schema/principal";
import { OutsideRun } from "@avazal/schema/public/agent-authentication";
import { Effect, Option } from "effect";

export const currentRun = CurrentMember.pipe(
  Effect.flatMap((member) => Option.fromNullable(member.agent?.run)),
  Effect.mapError(
    () =>
      new OutsideRun({
        message:
          "This tool only works inside a run Avazal handed to you. Outside a run there is nobody to report to or ask.",
      })
  )
);

export const runOf = (grant: RunGrant) => ({
  id: grant.runId,
  organizationId: grant.organizationId,
});

export const personOnly = CurrentMember.pipe(
  Effect.filterOrFail(
    (member) => member.agent === undefined,
    () =>
      new NotApprover({
        message: "Only the person who started this run can answer its asks.",
      })
  )
);
