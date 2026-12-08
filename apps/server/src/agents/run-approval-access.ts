import { RunApprovalAccess } from "@avazal/agents/ports/run-approval-access";
import { AgentCredentials } from "@avazal/auth/agents/agent-credentials";
import { AuthConfig } from "@avazal/auth/config";
import { harnessError } from "@avazal/harnesses/harness-error";
import { approvalPath, OPENAPI_PATH } from "@avazal/schema/public/endpoints";
import { Effect, Layer } from "effect";

const KEY = "AVAZAL_APPROVAL_API_KEY";
const URL = "AVAZAL_APPROVAL_URL";
const OWNER = "AVAZAL_APPROVAL_OWNER_ID";
const instructions = [
  `For human approval use the Avazal API at the origin in ${URL}; its JSON schemas are at ${OPENAPI_PATH}.`,
  `Send JSON POST requests with the token read from ${KEY} as an Authorization: Bearer header; do not print or disclose the token. Do not send a run ID header.`,
  `Create at ${approvalPath("create")} using the requester ID in ${OWNER} as approval.approver and a stable approval.requestId for retries.`,
  `Poll ${approvalPath("status")} with the returned askId in the id field for the owner's decision; don't proceed with the proposed action while pending or if denied.`,
  `Withdraw an unneeded pending request at ${approvalPath("withdraw")} with its askId in the id field.`,
].join(" ");

export const RunApprovalAccessLive = Layer.effect(
  RunApprovalAccess,
  Effect.gen(function* () {
    const credentials = yield* AgentCredentials;
    const { origins } = yield* AuthConfig;
    const provision = Effect.fn("RunApprovalAccess.provision")(
      function* (member, runId) {
        const { secret } = yield* credentials
          .create(
            member,
            {
              name: "Hosted run approval",
              scopes: ["automations:read"],
              expiresInDays: 1,
            },
            { purpose: "approval", runId }
          )
          .pipe(
            Effect.catchAllDefect(() =>
              Effect.fail(
                harnessError(
                  "unavailable",
                  "Could not provision the run approval credential."
                )
              )
            )
          );
        return {
          env: { [KEY]: secret, [URL]: origins.api, [OWNER]: member.userId },
          instructions,
        };
      }
    );
    return RunApprovalAccess.of({ provision });
  })
);
