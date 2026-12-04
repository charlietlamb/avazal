export interface SharedPhrases {
  readonly blocks: readonly string[];
  readonly lines: readonly string[];
  readonly replies: readonly string[];
  readonly roots: readonly string[];
  readonly standups: readonly string[];
}

const devShared: SharedPhrases = {
  standups: [
    "Yesterday: finished the {a} specs. Today: reviewing {b}, then {c} if time.",
    "Standup. Done: {a}, the cleanup is merged. Doing: {b}. Next up: {c}.",
    "Y: wrapped up {a}. T: pairing on {b}, picking up {c} after lunch. No blockers.",
    "Morning all. Yesterday I got {a} over the line and started on {b}. Today more of {b}, plus a first look at {c}.",
    "Status: {a} is in review, {b} is waiting on QA, {c} still needs a design pass. Blocked on nothing.",
    "Quick update from me: closed out {a}, moving to {b} now, {c} is next in the queue.",
  ],
  roots: [
    "Heads up: {a} and {b} both change the {area} config, so let's merge the first one first.",
    "These two overlap on {area}: {a} / {b}. I'd land the first before the second.",
    "{a} and {b} are touching the same {area} code. Can we sequence them?",
  ],
  replies: [
    "Makes sense, I'll rebase once the first lands.",
    "Agreed, the first one is smaller so it should go in first.",
    "Can someone re-run CI after the first merge?",
    "Done, rebased on main.",
  ],
  lines: [
    "Canary reached 100%. Shipped in this release: {list}",
    "Rolled out to production with {list}.",
  ],
  blocks: ["Release notes:\n{list}", "Rolled out. Included changes:\n{list}"],
};

const testShared: SharedPhrases = {
  standups: [
    "Yesterday I paired on {c} and fixed the flaky bits in {a}. Today I'm on {b}.",
    "Daily: shipped {b}, reviewing {a} this morning, and {c} stays parked until Thursday.",
    "Update. Finished: {c}. In progress: {a} and {b}. Blockers: none.",
    "Done since the last standup: handoff notes for {b}. Today: {a}, then {c} once the review is back.",
    "Heads down on {a} today. {b} and {c} are still waiting on feedback, I'll ping if they slip.",
    "Y: reviewed two PRs, started {c}. T: finish {c}, unblock {b}, triage {a}.",
  ],
  roots: [
    "FYI {a} and {b} will conflict in {area}. Suggest merging {a} first, then rebasing {b}.",
    "Two PRs in flight on {area}: {a} and {b}. Whichever is ready first goes in, the other rebases.",
    "Flagging {a} + {b}: both rework the {area} path, so ordering matters.",
  ],
  replies: [
    "Sounds right to me, the ordering is fine.",
    "I can hold mine until the other one merges.",
    "Ping me when the first is in and I'll rebase.",
    "Works for me, thanks for catching the overlap.",
  ],
  lines: [
    "Deployed to production. This release contains {list}.",
    "Release shipped, {count} changes went out together: {list}",
  ],
  blocks: [
    "Rollout finished with no alerts. Includes:\n{list}",
    "Production deploy complete. Changes in this release:\n{list}",
  ],
};

export const sharedBook = (split: "dev" | "test") =>
  split === "dev" ? devShared : testShared;
