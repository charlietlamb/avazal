import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { BudgetExceeded, EffectRejected } from "../ambient/effects";
import { LinkKind } from "../ambient/links";
import { ObjectRef } from "../refs/object-ref";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

export const LinkAddInput = Schema.Struct({
  from: ObjectRef,
  to: ObjectRef,
  kind: LinkKind,
});
export type LinkAddInput = typeof LinkAddInput.Type;

export const PublicLink = Schema.Struct({
  ...ItemFields,
  from: Schema.String.annotations({
    description: "The object the link hangs from.",
  }),
  to: Schema.NullOr(Schema.String).annotations({
    description: "The object it points to, null for a plain url.",
  }),
  title: Schema.NullOr(Schema.String),
  emoji: Schema.NullOr(Schema.String),
  kind: Schema.NullOr(LinkKind),
}).annotations({
  identifier: "PublicLink",
  description:
    "A conversation's bookmarked url, a document attached to a task, or a relation between two objects.",
});
export type PublicLink = typeof PublicLink.Type;

const FROM =
  "from is a conversation (chcv_…) for bookmarks, a Slack List task for attached documents, or any message, thread, task or issue for relations.";

const scope = (access: "read" | "write") =>
  ({ access, concepts: ["messages", "tasks", "documents"] }) as const;

const Url = Schema.String.pipe(Schema.pattern(/^https?:\/\//));
const Title = Schema.String.pipe(Schema.minLength(1));

export const LinkCreateRequest = Schema.Struct({
  from: PublicId,
  to: Schema.optional(
    Schema.NonEmptyString.pipe(Schema.maxLength(2048))
  ).annotations({
    description:
      "The object to link to: an id, or for a relation a link to a Linear issue, email or other object.",
  }),
  url: Schema.optional(Url),
  title: Schema.optional(Title),
  emoji: Schema.optional(Schema.String),
  kind: Schema.optional(LinkKind),
});
export type LinkCreateRequest = typeof LinkCreateRequest.Type;

const LinkRef = Schema.Struct({
  from: PublicId,
  id: Schema.String.annotations({
    description:
      "A link's id from links_list or links_create: a bookmark id, a doc_ id for an attached document, or arcp_… for a relation.",
  }),
});

export class PublicLinksApi extends HttpApiGroup.make("links")
  .add(
    rpcList("links", "list", {
      scope: scope("read"),
      risk: "read",
      summary: "List links",
      description: `A conversation's bookmarks, a task's attached documents, or the tasks a document is attached to. ${FROM}`,
      item: PublicLink,
      filters: { from: PublicId },
    })
  )
  .add(
    rpc("links", "create", {
      scope: scope("write"),
      risk: "outward",
      summary: "Create a link",
      description: `Pass url (with title, optional emoji) to bookmark it at the top of a conversation. Pass to to attach a document (doc_…) to a Slack List task, or to record that one object is about, duplicates, answers or waits on another; a relation someone removed stays removed. The result's id undoes a relation in links_delete. ${FROM}`,
    })
      .setPayload(LinkCreateRequest)
      .addSuccess(PublicLink)
      .addError(EffectRejected)
      .addError(BudgetExceeded)
  )
  .add(
    rpc("links", "update", {
      scope: scope("write"),
      risk: "outward",
      summary: "Change a bookmark",
      description:
        "Changes a bookmark's url, title or emoji. Only bookmarks can be changed; delete and create other links again.",
    })
      .setPayload(
        Schema.Struct({
          ...LinkRef.fields,
          url: Schema.optional(Url),
          title: Schema.optional(Title),
          emoji: Schema.optional(Schema.String),
        })
      )
      .addSuccess(PublicLink)
  )
  .add(
    rpc("links", "delete", {
      scope: scope("write"),
      risk: "outward",
      summary: "Delete a link",
      description:
        "Removes a bookmark, detaches a document from a task, or undoes a relation made with links_create.",
    })
      .setPayload(LinkRef)
      .addSuccess(Schema.Struct({ id: Schema.String }))
  )
  .middleware(AgentAuthentication) {}
