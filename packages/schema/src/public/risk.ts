import { Schema } from "effect";

export const Risk = Schema.Literal("read", "inApp", "outward").annotations({
  identifier: "Risk",
  description:
    "read changes nothing; inApp changes only Avazal; outward reaches people or systems outside Avazal.",
});
export type Risk = typeof Risk.Type;
