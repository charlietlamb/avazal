import { Option } from "effect";
import { addresseesOf } from "../../asks/cues/addressees";
import { askCuesFor } from "../../asks/cues/ask-cues";
import { isAgentActor, isAgentEvent } from "../../schema/agent-actor";
import { type LinkEvent, textAt } from "./link-event";
import type { Reference } from "./resolve";

export const WORK_REQUEST = "work-request";

const REQUEST =
  /\b(?:please|(?:can|could|would) you)\s+(?:review|merge|close|finish|complete|fix)\s+(?:(?:this|the) (?:PR|issue|ticket)\s+)?[<(]?$/iu;

export const workRequestOf = (event: LinkEvent, reference: Reference) => {
  const { actor } = event;
  if (
    actor === undefined ||
    isAgentEvent({ actor, data: event.data }) ||
    reference.cue === "against" ||
    reference.path !== "text" ||
    !["url", "key"].includes(reference.pattern.name) ||
    !(
      reference.target.startsWith("linear:") ||
      (reference.target.startsWith("github:") &&
        reference.target.includes("/pull/"))
    ) ||
    !REQUEST.test(
      textAt(event, reference.path)?.slice(0, reference.span.start) ?? ""
    )
  ) {
    return false;
  }
  return askCuesFor(event.type, false).some(
    (cue) =>
      cue.kind === "reply" &&
      addresseesOf(
        {
          ...event,
          occurredAt: new Date(event.occurredAt.epochMillis),
          data: event.data ?? {},
        },
        cue.addressing,
        Option.none()
      ).some((person) => person !== actor && !isAgentActor(person))
  );
};
