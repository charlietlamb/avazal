import { Option, Schema } from "effect";
import type { SharedMessage } from "@/ledger/api/contract/event";

const Attachments = Schema.Array(
  Schema.Struct({
    author: Schema.optional(Schema.String),
    service: Schema.optional(Schema.String),
    from: Schema.optional(Schema.String),
    link: Schema.optional(Schema.String),
    text: Schema.optional(Schema.String),
  })
);

const decode = Schema.decodeUnknownOption(Attachments);

export const sharedMessages = (attachments: unknown): SharedMessage[] =>
  Option.getOrElse(decode(attachments), () => []).flatMap(
    ({ author, service, from, link, text }) => {
      if (text === undefined) {
        return [];
      }
      const by = author ?? service;
      const url = from ?? link;
      return [
        {
          ...(by === undefined ? {} : { author: by }),
          ...(url === undefined ? {} : { link: url }),
          text,
        },
      ];
    }
  );
