import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { OrganizationRole } from "../access/org-permissions";
import { AgentScopes } from "../agents/agent-scopes";
import { AgentIdentityWireId, Persona } from "../agents/identity";
import { ManualPresence, ProfileRequest } from "../chat/api/people";
import { MemberStatus } from "../chat/chat";
import { ChatWorkspaceId } from "../chat/ids";
import { describedId } from "../ids/prefixed-id";
import { OrganizationId, UserId } from "../principal";
import { AgentAuthentication } from "./agent-authentication";
import { PublicPerson } from "./people";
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
      id: AgentIdentityWireId.annotations({
        description: "The agent identity the key posts as, an agid_ id.",
      }),
      ...Persona.fields,
    })
  ),
});
export type Me = typeof Me.Type;

export const MeUpdate = Schema.Struct({
  account: ChatWorkspaceId.annotations({
    description: "The Slack workspace to change your profile in.",
  }),
  status: Schema.optional(MemberStatus).annotations({
    description:
      "The status everyone sees next to your name. emoji is a Slack name with colons such as :palm_tree:, or null; expiresAt is an ISO date-time or null to keep it. Clear it with empty text and a null emoji.",
  }),
  dnd: Schema.optional(Schema.NullOr(Schema.Date)).annotations({
    description:
      "Do not disturb until this date-time; null turns it off. Others see that you are not being notified.",
  }),
  presence: Schema.optional(ManualPresence).annotations({
    description: "away shows you as away; auto goes back to automatic.",
  }),
  profile: Schema.optional(ProfileRequest).annotations({
    description:
      "Your full name, display name, title or pronouns; fields you leave out stay as they are.",
  }),
}).pipe(
  Schema.filter(
    ({ account: _, ...changes }) => Object.keys(changes).length > 0,
    { message: () => "Pass status, dnd, presence or profile" }
  )
);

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
  .add(
    rpc("me", "update", {
      scope: "people:write",
      risk: "outward",
      summary: "Change my profile, status or presence",
      description:
        "Changes how you appear in one Slack workspace: status, do not disturb, presence and profile. Only the fields you pass change. account comes from accounts_list. Returns your member profile.",
    })
      .setPayload(MeUpdate)
      .addSuccess(PublicPerson)
  )
  .middleware(AgentAuthentication) {}
