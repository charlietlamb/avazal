import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";
import {
  ContactDetail,
  ContactId,
  ContactPatch,
  ContactSuggestion,
  ContactSummary,
} from "./contacts";

export const ContactSearchParams = Schema.Struct({
  q: Schema.String.pipe(Schema.maxLength(200)),
});

const ContactPath = Schema.Struct({ contactId: ContactId });

export class ContactsApi extends HttpApiGroup.make("contacts")
  .add(
    HttpApiEndpoint.get("search", "/v1/contacts/search")
      .setUrlParams(ContactSearchParams)
      .addSuccess(Schema.Array(ContactSuggestion))
  )
  .add(
    HttpApiEndpoint.get("list", "/v1/contacts").addSuccess(
      Schema.Array(ContactSummary)
    )
  )
  .add(
    HttpApiEndpoint.get("detail", "/v1/contacts/:contactId")
      .setPath(ContactPath)
      .addSuccess(ContactDetail)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.patch("update", "/v1/contacts/:contactId")
      .setPath(ContactPath)
      .setPayload(ContactPatch)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
