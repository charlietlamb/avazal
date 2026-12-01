import { HttpApiGroup } from "@effect/platform";
import { ArtifactInput, ArtifactSaved } from "../agents/runs/artifacts";
import { AgentAuthentication, OutsideRun } from "./agent-authentication";
import { rpc } from "./rpc";

export class PublicArtifactsApi extends HttpApiGroup.make("artifacts")
  .add(
    rpc("artifacts", "create", {
      scope: null,
      risk: "inApp",
      summary: "Save something you made",
      description:
        "Save a page, screenshots, a markdown report or a file to this run. It shows on the run card and opens in Avazal beside the chat, visible to the workspace. Pages render sandboxed with no network, so inline every script, style and image.",
    })
      .setPayload(ArtifactInput)
      .addSuccess(ArtifactSaved)
      .addError(OutsideRun)
  )
  .middleware(AgentAuthentication) {}
