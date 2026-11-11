import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { OrganizationRole } from "../access/org-permissions";
import { AgentScopes } from "../agents/agent-scopes";
import { OrganizationId, UserId } from "../principal";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

const Identity = Schema.Struct({
  userId: UserId,
  organizationId: OrganizationId,
  role: OrganizationRole,
  key: Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    scopes: AgentScopes,
  }),
});

export class PublicMeApi extends HttpApiGroup.make("me")
  .add(
    rpc("me", "get", {
      scope: null,
      summary: "Who am I",
      description:
        "The member and organization this key acts for, and the scopes it carries. Call it first to check what you can do.",
    }).addSuccess(Identity)
  )
  .middleware(AgentAuthentication) {}
