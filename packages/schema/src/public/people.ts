import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { MemberStatus, PresenceState } from "../chat/chat";
import { ChatWorkspaceId, ConversationId } from "../chat/ids";
import { ContactMeeting, ContactThread, Strength } from "../contacts/contacts";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

const SlackProfile = Schema.TaggedStruct("slack", {
  displayName: Schema.NullOr(Schema.String),
  timeZone: Schema.NullOr(Schema.String),
  pronouns: Schema.NullOr(Schema.String),
  status: Schema.NullOr(MemberStatus),
  presence: Schema.optional(Schema.NullOr(PresenceState)),
  admin: Schema.Boolean,
  guest: Schema.Boolean,
  bot: Schema.Boolean,
});

const ContactProfile = Schema.TaggedStruct("contacts", {
  company: Schema.NullOr(Schema.String),
  strength: Strength,
  pinned: Schema.Boolean,
  lastInteractionAt: Schema.NullOr(Schema.Date),
  emails: Schema.optional(Schema.Array(Schema.String)),
  typicalReplyHours: Schema.optional(Schema.NullOr(Schema.Number)),
  lastEmailedAt: Schema.optional(Schema.NullOr(Schema.Date)),
  lastMetAt: Schema.optional(Schema.NullOr(Schema.Date)),
  nextMeetingAt: Schema.optional(Schema.NullOr(Schema.Date)),
  threads: Schema.optional(Schema.Array(ContactThread)),
  meetings: Schema.optional(Schema.Array(ContactMeeting)),
});

export const PublicPerson = Schema.Struct({
  ...ItemFields,
  name: Schema.String,
  email: Schema.NullOr(Schema.String),
  title: Schema.NullOr(Schema.String),
  photoUrl: Schema.NullOr(Schema.String),
  account: Schema.NullOr(Schema.String).annotations({
    description: "The Slack workspace a member belongs to; null for contacts.",
  }),
  provider: Schema.Union(SlackProfile, ContactProfile),
}).annotations({
  identifier: "PublicPerson",
  description:
    "A contact (cnt_…) or a Slack workspace member (chws_…@<member id>).",
});
export type PublicPerson = typeof PublicPerson.Type;

export const PublicUserGroup = Schema.Struct({
  ...ItemFields,
  name: Schema.String,
  handle: Schema.String,
  description: Schema.NullOr(Schema.String),
  account: ChatWorkspaceId,
  members: Schema.Array(Schema.String).annotations({
    description: "The ids of the group's members, as people_get takes them.",
  }),
}).annotations({
  identifier: "PublicUserGroup",
  description: "A Slack user group such as @design.",
});
export type PublicUserGroup = typeof PublicUserGroup.Type;

const PersonRef = Schema.Struct({
  id: PublicId.annotations({
    description: "A person's id from people_list: cnt_… or chws_…@<member id>.",
  }),
});

export class PublicPeopleApi extends HttpApiGroup.make("people")
  .add(
    rpcList("people", "list", {
      scope: "people:read",
      risk: "read",
      summary: "List people",
      description:
        "Contacts (the default), or Slack workspace members when account, conversation or source slack is set. query matches name, display name or email. groups lists a workspace's user groups instead. account comes from accounts_list and conversation from conversations_list.",
      item: Schema.Union(PublicPerson, PublicUserGroup),
      filters: {
        account: Schema.optional(ChatWorkspaceId),
        conversation: Schema.optional(ConversationId).annotations({
          description: "List the members of this channel or DM.",
        }),
        query: Schema.optional(Schema.String),
        source: Schema.optional(Schema.Literal("slack", "contacts")),
        groups: Schema.optional(Schema.Boolean).annotations({
          description: "List user groups of account instead of people.",
        }),
      },
    })
  )
  .add(
    rpc("people", "get", {
      scope: "people:read",
      risk: "read",
      summary: "Read a person",
      resource: "people",
      description:
        "A contact with their addresses and your recent email threads and meetings with them, or a Slack member's profile, status, time zone and presence.",
    })
      .setPayload(PersonRef)
      .addSuccess(PublicPerson)
  )
  .add(
    rpc("people", "update", {
      scope: "people:write",
      risk: "inApp",
      summary: "Pin, hide or rename a contact",
      description:
        "Changes how a contact shows in Avazal: pinned keeps them at the top, hidden removes them from lists, name sets the name you see (null restores theirs). Only the fields you pass change, and nobody else is told.",
    })
      .setPayload(
        Schema.Struct({
          ...PersonRef.fields,
          pinned: Schema.optional(Schema.Boolean),
          hidden: Schema.optional(Schema.Boolean),
          name: Schema.optional(
            Schema.NullOr(Schema.String.pipe(Schema.maxLength(200)))
          ),
        })
      )
      .addSuccess(PublicPerson)
  )
  .middleware(AgentAuthentication) {}
