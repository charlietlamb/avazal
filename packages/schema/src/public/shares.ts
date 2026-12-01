import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc } from "./rpc";

export const PublicShare = Schema.Struct({
  ...ItemFields,
  shared: Schema.Boolean,
  enabledBy: Schema.NullOr(Schema.String),
  enabledAt: Schema.NullOr(Schema.Date),
}).annotations({
  identifier: "PublicShare",
  description:
    "Whether an object has a public link. When shared, url is the link anyone can open without signing in.",
});
export type PublicShare = typeof PublicShare.Type;

const TARGET =
  "target is a Slack canvas (a doc_ id from documents_list, or chcv_…/<file>), a Slack List task from tasks_list, or something a run saved (aart_…).";

const scope = (access: "read" | "write") =>
  ({ access, concepts: ["documents", "tasks", "automations"] }) as const;

const Target = Schema.Struct({ target: PublicId });

export class PublicSharesApi extends HttpApiGroup.make("shares")
  .add(
    rpc("shares", "get", {
      scope: scope("read"),
      risk: "read",
      summary: "Read a public link",
      description: `Whether the object has a public link, and who turned it on. ${TARGET}`,
    })
      .setPayload(Target)
      .addSuccess(PublicShare)
  )
  .add(
    rpc("shares", "update", {
      scope: scope("write"),
      risk: "outward",
      summary: "Turn a public link on or off",
      description: `shared: true creates the public link, or returns the existing one. shared: false stops it working; turning it on again makes a new link. ${TARGET}`,
    })
      .setPayload(Schema.Struct({ ...Target.fields, shared: Schema.Boolean }))
      .addSuccess(PublicShare)
  )
  .middleware(AgentAuthentication) {}
