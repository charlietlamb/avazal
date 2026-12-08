import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { SendAsAlias } from "../mail/sending/send-as";
import { AgentAuthentication } from "./agent-authentication";
import { ItemFields } from "./item";
import { rpcList } from "./rpc";

const AccountProvider = Schema.Union(
  Schema.TaggedStruct("slack", {
    domain: Schema.NullOr(Schema.String),
    memberId: Schema.String.pipe(Schema.brand("ExternalId")).annotations({
      description:
        "Your Slack member id in this workspace, such as U07…. A person id is chws_…@<member id>.",
    }),
  }),
  Schema.TaggedStruct("gmail", {
    sendAs: Schema.Array(SendAsAlias).annotations({
      description:
        "Addresses you can send from, default first. Pass one as from when you write an email.",
    }),
  }),
  Schema.TaggedStruct("google-calendar", {
    mailbox: Schema.String,
    shown: Schema.Boolean.annotations({
      description: "Whether Avazal shows this calendar's events.",
    }),
    primary: Schema.Boolean,
    timeZone: Schema.String,
  }),
  Schema.TaggedStruct("linear", { workspace: Schema.NullOr(Schema.String) }),
  Schema.TaggedStruct("github", { installations: Schema.Number })
);

export const PublicAccount = Schema.Struct({
  ...ItemFields,
  name: Schema.String,
  status: Schema.String,
  provider: AccountProvider,
}).annotations({
  identifier: "PublicAccount",
  description:
    "A connected account: a Slack workspace (chws_…), a mailbox (macc_…), a Google calendar, Linear or GitHub.",
});
export type PublicAccount = typeof PublicAccount.Type;

export class PublicAccountsApi extends HttpApiGroup.make("accounts")
  .add(
    rpcList("accounts", "list", {
      scope: null,
      risk: "read",
      summary: "List connected accounts",
      description:
        "The Slack workspaces, mailboxes, Google calendars, Linear and GitHub connected to Avazal. An account's id is the account other operations take: chws_… for Slack, macc_… for a mailbox.",
      item: PublicAccount,
      filters: {
        source: Schema.optional(
          Schema.Literal(
            "slack",
            "gmail",
            "google-calendar",
            "linear",
            "github"
          )
        ),
      },
    })
  )
  .middleware(AgentAuthentication) {}
