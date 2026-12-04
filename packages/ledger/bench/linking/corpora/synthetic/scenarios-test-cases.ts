import type { Scenario } from "./scenarios-draft";

export const testReferences = {
  "fixes-no-linear": ({ link, post, pull, work }) => {
    const unresolved = pull(
      "catalog",
      502,
      "Normalize volume units",
      "Fixes ENG-12. The new formatter always emits milliliters."
    );
    const [tracked] = pull(
      "catalog",
      408,
      "Add the sample export for altitude validation"
    );
    const dispatch = post(
      "survey",
      `The skipped-record sample export is attached to ${tracked.input.url}`
    );
    const [patch] = pull(
      "catalog",
      503,
      "Skip records that have no elevation",
      `See ${tracked.input.url} for the sample export.`
    );
    const item = work([tracked, dispatch, patch]);
    link(dispatch, "discusses", tracked, item, "url");
    link(patch, "refs", tracked, item, "url");
    work(unresolved, "unresolved-linear-key");
  },
  "bare-number": ({ link, post, pull, work }) => {
    const docs = pull(
      "manual",
      12,
      "Clarify how to calibrate the spectrometer",
      undefined,
      "merged"
    );
    const tools = pull(
      "instrument",
      12,
      "Recover the instrument after calibration timeout"
    );
    const ambiguous = post("lobby", "What happened to #12?");
    const root = post(
      "bench",
      "The instrument never exits setup if the calibration lamp is cold.",
      { benchContextOnly: true }
    );
    const reply = post(
      "bench",
      "Try #12 on the instrument firmware before swapping the lamp.",
      { root }
    );
    work([ambiguous], "ambiguous-number");
    work(docs, "same-number");
    link(
      reply,
      "discusses",
      tools[0],
      work([...tools, root, reply]),
      "bare-number"
    );
  },
  "unmentioned-pr": ({ link, post, pull, ticket, work }) => {
    const patch = pull(
      "playback",
      237,
      "Reuse decoder when changing commentary tracks"
    );
    const bug = ticket(
      "REEL-16",
      "Playback stutters when switching to director commentary"
    );
    const witness = post(
      "screening",
      "Picture freezes for a beat going from the cast audio to the director's track, even though the video itself is the same."
    );
    const item = work([...patch, bug, witness]);
    link(witness, "discusses", patch[0], item, "paraphrase");
    link(witness, "discusses", bug, item, "paraphrase");
    link(patch[0], "implements", bug, item, "paraphrase");
  },
  "sibling-pr-trap": ({ link, post, pull, ticket, work }) => {
    const task = ticket(
      "LAB-61",
      "Make sample labels legible at subzero temperatures"
    );
    const material = pull("specimens", 915, "Add freezer-safe label stock");
    const typography = pull(
      "specimens",
      918,
      "Increase specimen label barcode size"
    );
    const project = post(
      "wet-lab",
      "The scanner can read the larger test prints. The actual freezer labels crack: please use adhesive rated for cryostorage."
    );
    const item = work([task, ...material, ...typography, project]);
    link(material[0], "implements", task, item, "paraphrase");
    link(typography[0], "implements", task, item, "paraphrase");
    link(project, "discusses", material[0], item, "paraphrase");
  },
  revert: ({ link, post, pull, work }) => {
    const feature = pull(
      "dispatch",
      229,
      "Auto-assign urgent shipments",
      undefined,
      "merged"
    );
    const rollback = pull(
      "dispatch",
      240,
      "Revert auto-assignment",
      "Undo the change that handed urgent shipments to docks automatically. Restore the manual queue."
    );
    const support = post(
      "dispatch",
      "Please put urgent shipments back in the manual queue. Automatic assignment is routing them to unstaffed docks."
    );
    const previous = pull(
      "dispatch",
      196,
      "Revert pallet auto-assignment",
      undefined,
      "merged"
    );
    const item = work([...feature, ...rollback, support]);
    link(rollback[0], "refs", feature[0], item, "paraphrase");
    link(support, "discusses", rollback[0], item, "paraphrase");
    work(previous, "different-rollback");
  },
  "multi-pr-deploy": ({ post, pull, touch, work }) => {
    const parse = pull(
      "beacon",
      665,
      "Ignore malformed beacon frames",
      undefined,
      "merged"
    );
    const timeout = pull(
      "beacon",
      671,
      "Increase receiver timeout in cold start",
      undefined,
      "merged"
    );
    const rejected = pull(
      "beacon",
      672,
      "Increase receiver timeout in handover",
      undefined,
      "closed"
    );
    const otherRepo = pull(
      "relay",
      671,
      "Increase relay timeout in cold start",
      undefined,
      "merged"
    );
    const release = post(
      "receiver-rollout",
      `Receiver rollout complete: malformed frame handling is in ${parse[0].input.url}. The other change is ${timeout[0].input.url} for cold starts.`
    );
    touch(release, "deploy", [
      [parse[0], work(parse), "url"],
      [timeout[0], work(timeout), "url"],
    ]);
    work(rejected, "closed-unmerged");
    work(otherRepo, "foreign-repo");
  },
} satisfies Record<string, Scenario>;
