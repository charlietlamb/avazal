import { HttpApiGroup } from "@effect/platform";
import { PeopleDirectory } from "../../schema/people-directory";
import {
  JoinNotFound,
  MemberNotMovable,
  PersonNotFound,
} from "../../schema/people-errors";
import { PeopleQuery, PeopleResult } from "../../schema/people-find";
import {
  IdentityDecided,
  PeopleDecide,
  PeopleLink,
  PeopleList,
  PeopleMerge,
  PeopleMerged,
  Suggestions,
} from "../../schema/people-list";
import { operation } from "../operation";

const STICKY =
  "An admin's decision wins over every machine join until a later decision, and a rejection blocks that actor and person for every proposer.";

const admin = <const A extends string>(
  action: A,
  summary: string,
  description: string
) =>
  operation("people", action, {
    summary,
    description: `${description} ${STICKY}`,
    scope: "people:link",
    risk: "inApp",
    askFirst: true,
  });

export class PeopleApi extends HttpApiGroup.make("people")
  .add(
    operation("people", "find", {
      summary: "Find a person",
      description:
        'Who someone is, by `name` (name or email), an actor key, or `me: true` for yourself. `match: "exact"` only for an applied join, `me` or a member\'s exact email; otherwise up to 5 `candidates`, so ask before acting on one.',
      scope: "ledger:read",
      risk: "read",
    })
      .setPayload(PeopleQuery)
      .addSuccess(PeopleResult)
  )
  .add(
    operation("people", "list", {
      summary: "List people",
      description:
        "People with the actor keys joined to them, each with its tier, confidence and whether it is applied.",
      scope: "ledger:read",
      risk: "read",
    }).addSuccess(PeopleList)
  )
  .add(
    operation("people", "directory", {
      summary: "List everyone",
      description:
        "Everyone seen in Avazal, by name: people with their linked accounts, then actors no person is linked to yet as one-account entries without a `personId`. Bots and apps are left out. Each has `member` (signed in to Avazal), `team` (in the organization's own Slack workspace, GitHub organization or Linear workspace, or a member; guests, Slack Connect users and outside collaborators are not) and when they were last seen.",
      scope: "ledger:read",
      risk: "read",
    }).addSuccess(PeopleDirectory)
  )
  .add(
    operation("people", "suggestions", {
      summary: "List identity suggestions",
      description:
        "Pending `inferred` joins between an actor key and a person. They are never applied until an admin confirms them with people.decide.",
      scope: "ledger:read",
      risk: "read",
    }).addSuccess(Suggestions)
  )
  .add(
    admin(
      "decide",
      "Decide a suggestion",
      "Confirm or reject a suggested join between an actor key and a person."
    )
      .setPayload(PeopleDecide)
      .addSuccess(IdentityDecided)
      .addError(JoinNotFound)
  )
  .add(
    admin(
      "link",
      "Link an actor to a person",
      "Join an actor key to a person as `confirmed`."
    )
      .setPayload(PeopleLink)
      .addSuccess(IdentityDecided)
      .addError(JoinNotFound)
  )
  .add(
    admin(
      "unlink",
      "Unlink an actor from a person",
      "Separate an actor key from a person by rejecting their join."
    )
      .setPayload(PeopleLink)
      .addSuccess(IdentityDecided)
      .addError(JoinNotFound)
  )
  .add(
    admin(
      "merge",
      "Merge people",
      "Mark two people as the same person. Each side is a person id, or an actor key no person is linked to yet, which then stands as its own person. Every applied actor key of `from` is rejected there and confirmed on `into`; unapplied suggestions stay. A workspace member, or an account applied to one, is never `from`. Returns the person they now share and how many keys moved."
    )
      .setPayload(PeopleMerge)
      .addSuccess(PeopleMerged)
      .addError(PersonNotFound)
      .addError(JoinNotFound)
      .addError(MemberNotMovable)
  ) {}
