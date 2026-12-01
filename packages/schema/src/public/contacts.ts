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

const CONTACT_ID = "contactId is an id from contacts_list or contacts_search.";

const ContactRef = Schema.Struct({ contactId: ContactId });

export class PublicContactsApi extends HttpApiGroup.make("contacts")
  .add(
    rpcList("contacts", "list", endpointOf(ContactsApi, "list"), {
      scope: "contacts:read",
      risk: "read",
      summary: "List contacts",
      description:
        "Lists everyone you have emailed, met or chatted with, most recent interaction first. Each item's id is the contactId the other contacts_ operations take.",
      item: ContactSummary,
    })
  )
  .add(
    rpcList("contacts", "search", endpointOf(ContactsApi, "search"), {
      scope: "contacts:read",
      risk: "read",
      summary: "Search contacts by name or email",
      description:
        "Finds contacts whose name or email address matches q, best match first. Use it to turn a name into an email address before writing to someone.",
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
      description: `Returns a contact's names, email addresses and company, plus your recent email threads and meetings with them. ${CONTACT_ID}`,
    }).setPayload(ContactRef)
  )
  .add(
    rpcFrom("contacts", "update", endpointOf(ContactsApi, "update"), {
      scope: "contacts:write",
      risk: "inApp",
      summary: "Pin, hide or rename a contact",
      description: `Changes how a contact shows in Avazal: pinned keeps them at the top, hidden removes them from lists, and nameOverride sets the name you see (null restores theirs). Only the fields you pass change, and nobody else is told. ${CONTACT_ID}`,
    }).setPayload(
      Schema.Struct({ ...ContactRef.fields, ...ContactPatch.fields })
    )
  )
  .middleware(AgentAuthentication) {}
