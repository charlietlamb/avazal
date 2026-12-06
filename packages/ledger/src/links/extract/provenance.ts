import { isAgentActor } from "../../schema/agent-actor";
import type { LinkModel } from "../model/link-model";
import { authorOf, roleOf } from "../model/roles";
import type { Provenance } from "../model/rows";
import type { LinkEvent } from "./link-event";

const namespaceOf = (subject: string) => subject.split(":", 1)[0];

export const ownerVerified = (provenance: Provenance) =>
  provenance.author === "owner" && provenance.signed && provenance.owns;

export const provenanceOf = (
  model: LinkModel,
  event: LinkEvent,
  path: string,
  target: string
): Provenance => ({
  producer: event.producer,
  field: path,
  author: authorOf(
    roleOf(model, event.subject),
    path,
    isAgentActor(event.actor)
  ),
  signed:
    model.producers.find((producer) => producer.name === event.producer)
      ?.signed ?? false,
  owns: namespaceOf(target) === event.producer,
});
