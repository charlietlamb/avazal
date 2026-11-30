import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ContactsApi } from "../api/contacts";
import { ContactSearchParams } from "../contacts/api";
import {
  ContactId,
  ContactPatch,
  ContactSuggestion,
  ContactSummary,
} from "../contacts/contacts";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const ContactRef = Schema.Struct({ contactId: ContactId });

export class PublicContactsApi extends HttpApiGroup.make("contacts")
  .add(
    rpcList("contacts", "list", endpointOf(ContactsApi, "list"), {
      scope: "contacts:read",
      risk: "read",
      summary: "List contacts",
      description:
        "Everyone you have emailed or chatted with, most recent interaction first.",
      item: ContactSummary,
    })
  )
  .add(
    rpcList("contacts", "search", endpointOf(ContactsApi, "search"), {
      scope: "contacts:read",
      risk: "read",
      summary: "Search contacts by name or email",
      description: "Best matches first.",
      item: ContactSuggestion,
      filters: ContactSearchParams.fields,
    })
  )
  .add(
    rpcFrom("contacts", "get", endpointOf(ContactsApi, "detail"), {
      scope: "contacts:read",
      risk: "read",
      summary: "Read a contact",
      resource: "contacts",
      description: "Their details plus recent threads and meetings with them.",
    }).setPayload(ContactRef)
  )
  .add(
    rpcFrom("contacts", "update", endpointOf(ContactsApi, "update"), {
      scope: "contacts:write",
      risk: "outward",
      summary: "Pin, hide or rename a contact",
    }).setPayload(
      Schema.Struct({ ...ContactRef.fields, ...ContactPatch.fields })
    )
  )
  .middleware(AgentAuthentication) {}
