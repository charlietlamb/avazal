import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";

export const WELCOME_PATH = "/w/welcome";

const WelcomeSearch = Schema.Struct({
  step: Schema.optional(Schema.Literal("google")),
});
type WelcomeSearch = typeof WelcomeSearch.Type;

const decodeWelcomeSearch = Schema.decodeUnknownOption(WelcomeSearch);

export const validateWelcomeSearch = (
  search: SearchSchemaInput & { readonly step?: unknown }
): WelcomeSearch => Option.getOrElse(decodeWelcomeSearch(search), () => ({}));
