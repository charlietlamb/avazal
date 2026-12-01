import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { contactPeople } from "../people/contacts";
import { slackPeople } from "../people/slack";
import type { PeopleQuery, PeopleSource } from "../people/source";
import { targetOf } from "../target";

const listSource = (query: PeopleQuery): PeopleSource =>
  query.source === "slack" ||
  query.account !== undefined ||
  query.conversation !== undefined
    ? slackPeople
    : contactPeople;

const sourceOf = (id: string) =>
  Effect.map(targetOf(id), (target) =>
    target._tag === "SlackMember" ? slackPeople : contactPeople
  );

export const PublicPeopleLive = HttpApiBuilder.group(
  PublicApi,
  "people",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) => listSource(payload).list(payload))
      .handle("get", ({ payload: { id } }) =>
        Effect.flatMap(sourceOf(id), (source) => source.get(id))
      )
      .handle("update", ({ payload: { id, ...patch } }) =>
        contactPeople.update(id, patch)
      )
);
