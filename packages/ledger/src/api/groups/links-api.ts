import { HttpApiGroup } from "@effect/platform";
import { EventNotFound } from "../../schema/errors";
import {
  EventLinks,
  LinkDecide,
  LinkDecided,
  LinksQuery,
} from "../../schema/links-list";
import { Hinted } from "../budget";
import { operation } from "../operation";

const LinksList = Hinted(EventLinks);

export class LinksApi extends HttpApiGroup.make("links")
  .add(
    operation("links", "list", {
      summary: "List an event's links",
      description:
        "Every current link to or from an event or its subject, highest confidence first. Each link carries its tier, the rule that made it (`basis`), its confidence and its evidence quotes. `inferred` links are suggestions, `auto` links were accepted without a person, and only bridging tiers join work.",
      scope: "ledger:read",
      risk: "read",
    })
      .setPayload(LinksQuery)
      .addSuccess(LinksList)
      .addError(EventNotFound)
  )
  .add(
    operation("links", "decide", {
      summary: "Decide a link",
      description:
        "Confirm or reject a suggestion or an `auto` link, or undo your earlier decision. A person's decision wins over every machine row, and a rejection blocks every machine relation between the pair until it is undone. Returns the decision with `outcome.logged` and its seq, or `skipped` when it repeats the standing decision.",
      scope: "links:decide",
      risk: "inApp",
    })
      .setPayload(LinkDecide)
      .addSuccess(LinkDecided)
      .addError(EventNotFound)
  ) {}
