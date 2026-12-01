import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { OrganizationRole } from "../access/org-permissions";
import { AgentScopes } from "../agents/agent-scopes";
import { Persona } from "../agents/identity";
import { describedId } from "../ids/prefixed-id";
import { OrganizationId, UserId } from "../principal";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

export const Me = Schema.Struct({
  userId: describedId(UserId, "The Avazal user who owns the API key."),
  organizationId: describedId(
    OrganizationId,
    "The Avazal organisation the key belongs to."
  ),
  role: OrganizationRole,
  key: Schema.Struct({
    id: Schema.String.annotations({
      description: "The API key making the call.",
    }),
    name: Schema.String,
    scopes: AgentScopes,
  }),
  identity: Schema.NullOr(
    Schema.Struct({
      id: Schema.String.annotations({
        description: "The agent identity the key posts as, an agid_ id.",
      }),
      ...Persona.fields,
    })
  ),
});
export type Me = typeof Me.Type;

export class PublicMeApi extends HttpApiGroup.make("me")
  .add(
    rpc("me", "get", {
      scope: null,
      risk: "read",
      summary: "Who am I",
      description:
        "The member and organization this key acts for, the scopes it carries and the identity it posts as. Call it first to check what you can do.",
    }).addSuccess(Me)
  )
  .middleware(AgentAuthentication) {}
