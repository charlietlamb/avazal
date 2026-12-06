import { titleShare } from "@avazal/schema/refs/title-match";
import { Option, Schema } from "effect";

const SAME = 0.93;
const OTHER = 0.04;
const RELATED = 0.5;

const Card = Schema.Struct({
  title: Schema.String,
  conversation: Schema.optional(Schema.String),
  namedBySource: Schema.optional(Schema.Boolean),
});

const LinkState = Schema.Struct({
  source: Card,
  candidates: Schema.Record({ key: Schema.String, value: Card }),
});

const decodeLinkState = Schema.decodeUnknownOption(LinkState);

export const linkAnswerOf = (key: string, state: unknown) =>
  Option.flatMap(decodeLinkState(state), ({ source, candidates }) =>
    Option.map(Option.fromNullable(candidates[key]), (card) =>
      card.namedBySource === true ||
      titleShare(card.title, `${source.title}\n${source.conversation ?? ""}`) >=
        RELATED
        ? SAME
        : OTHER
    )
  );
