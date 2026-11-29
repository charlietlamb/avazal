import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  AskAnswer,
  AskExpired,
  AskNotFound,
  NotApprover,
} from "../agents/runs/decisions-api";
import { QuestionClosed } from "../agents/runs/errors";
import { AskId } from "../agents/runs/ids";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

const AsksDecideInput = Schema.extend(
  Schema.Struct({ askId: AskId }),
  AskAnswer
);

export class PublicAsksApi extends HttpApiGroup.make("asks")
  .add(
    rpc("asks", "decide", {
      scope: null,
      personOnly: true,
      risk: "inApp",
      summary: "Answer an agent's ask",
      description:
        "Approve, edit, dismiss or reply to an ask from a run you started. Only that person can answer, never an agent, and an expired ask can't be answered.",
    })
      .setPayload(AsksDecideInput)
      .addSuccess(Schema.Struct({}))
      .addError(AskNotFound)
      .addError(AskExpired)
      .addError(NotApprover)
      .addError(QuestionClosed)
  )
  .middleware(AgentAuthentication) {}
