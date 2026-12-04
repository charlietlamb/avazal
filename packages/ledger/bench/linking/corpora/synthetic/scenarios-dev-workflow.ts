import type { Scenario } from "./scenarios-draft";

export const devWorkflow = {
  incident: ({ link, post, pull, ticket, work }) => {
    const record = ticket(
      "SEARCH-401",
      "Incident: every query returns an empty page"
    );
    const alarm = post(
      "alerts",
      "This is the live empty-search incident. None of the queries are returning any results."
    );
    const remedy = pull("search", 407, "Roll back the empty shard map");
    const command = post(
      "incident-room",
      "The shard map is empty. Restore the previous shard assignments so queries are routed again."
    );
    const rehearsal = post(
      "training",
      "For the incident drill, hand out the empty shard map printout."
    );
    const item = work([record, alarm, ...remedy, command]);
    link(alarm, "discusses", record, item, "paraphrase");
    link(command, "discusses", remedy[0], item, "paraphrase");
    work([rehearsal], "rehearsal-not-incident");
  },
  "follow-up-duplicate": ({ link, post, pull, ticket, work }) => {
    const original = ticket(
      "FORM-33",
      "Preserve address input when validation fails"
    );
    const duplicate = ticket(
      "FORM-36",
      "Street field reset on invalid postal code",
      "Duplicate of FORM-33: same form reset after validation."
    );
    const followUp = ticket(
      "FORM-40",
      "Add inline postal-code guidance",
      "FORM-33 fixed the reset; this follow-up explains which postal formats are valid."
    );
    const patch = pull("forms", 705, "Offer country-specific postal examples");
    const request = post(
      "forms",
      "The address stays now. Can the helper show what a valid postcode looks like?"
    );
    const prior = work([original, duplicate]);
    link(duplicate, "refs", original, prior, "key");
    link(followUp, "refs", original, prior, "key");
    const item = work([followUp, ...patch, request]);
    link(patch[0], "implements", followUp, item, "paraphrase");
    link(request, "discusses", patch[0], item, "paraphrase");
  },
  handoff: ({ link, post, pull, ticket, work }) => {
    const key = ticket(
      "SIGN-28",
      "Rotate invite secret without breaking pending links"
    );
    const origin = post(
      "team-east",
      "Pending invite links still need a grace window after we rotate the signing secret."
    );
    const relay = post(
      "team-west",
      "Picking up the invitation cutover from the morning team: keep accepting the previous signature until pending links expire."
    );
    const patch = pull(
      "invites",
      95,
      "Verify invitation signatures against prior key during rotation"
    );
    const item = work([key, origin, relay, ...patch]);
    link(origin, "discusses", key, item, "paraphrase");
    link(relay, "discusses", patch[0], item, "paraphrase");
  },
  standup: ({ link, post, pull, ticket, touch, work }) => {
    const pickup = ticket("VAN-55", "Reject jobs outside pickup radius");
    const patch = pull(
      "routing",
      85,
      "Apply maximum pickup distance to job offers"
    );
    const badges = ticket("OPS-58", "Order replacement depot badges");
    const offAgenda = ticket(
      "VAN-59",
      "Clean up obsolete pickup radius metrics"
    );
    const meeting = post(
      "standup",
      "Today's notes:\n- VAN-55 pickup radius patch in review.\n- OPS-58 waiting for the badge vendor."
    );
    const route = work([pickup, ...patch]);
    link(patch[0], "implements", pickup, route, "paraphrase");
    touch(meeting, "standup", [
      [pickup, route, "key"],
      [badges, work([badges]), "key"],
    ]);
    work([offAgenda], "not-in-standup");
  },
  "shared-word-decoys": ({ link, post, pull, work }) => {
    const correct = pull(
      "dock",
      62,
      "Throttle crane status updates in the operator panel"
    );
    const similar = pull(
      "dock",
      63,
      "Throttle incident updates in the customer status panel"
    );
    const report = post(
      "dock",
      "The operator screen flickers every time the crane sends its position. Slow those updates down."
    );
    const unrelated = post(
      "dock",
      "Status panel update: the crane operator swapped lunch shifts."
    );
    link(
      report,
      "discusses",
      correct[0],
      work([...correct, report]),
      "paraphrase"
    );
    work(similar, "shared-vocabulary");
    work([unrelated], "unrelated-shared-word-thread");
  },
} satisfies Record<string, Scenario>;
