import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ContactSuggestion } from "./contacts";
import { Authentication } from "./mail";

export const ContactSearchParams = Schema.Struct({
  q: Schema.String.pipe(Schema.maxLength(200)),
});

export class ContactsApi extends HttpApiGroup.make("contacts")
  .add(
    HttpApiEndpoint.get("search", "/v1/contacts/search")
      .setUrlParams(ContactSearchParams)
      .addSuccess(Schema.Array(ContactSuggestion))
  )
  .middleware(Authentication) {}
