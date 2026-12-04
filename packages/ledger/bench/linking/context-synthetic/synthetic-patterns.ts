import type { scenarios } from "./synthetic-scenarios";

type Seed = (typeof scenarios)[number];

const day = 1440;
const switchPrefix = /^[^:]+:\s*/u;

interface Pattern {
  readonly delay?: number;
  readonly exact?: "primary" | "distractor";
  readonly family: string;
  readonly focal: string;
  readonly root?: string;
  readonly switchText?: string;
  readonly work?: "primary" | "distractor";
}

export const chainPatterns = (seed: Seed): readonly Pattern[] => [
  {
    family: "short-continuation",
    focal: "Could we get one last check on this before we roll it out?",
    exact: "primary",
    work: "primary",
  },
  {
    family: "multi-day-continuation",
    focal:
      "Coming back to the change in the opening post: could that go into the next rollout?",
    delay: 3 * day,
    exact: "primary",
    work: "primary",
  },
  {
    family: "id-free-paraphrase",
    focal: seed.paraphrase,
    root: `Is anyone around to look at the outstanding ${seed.domain.toLowerCase()} changes tomorrow?`,
    delay: 2 * day,
    exact: "primary",
    work: "primary",
  },
  {
    family: "explicit-switch",
    focal: seed.subjectChange,
    exact: "distractor",
    work: "distractor",
  },
  {
    family: "implicit-switch",
    focal: seed.subjectChange.replace(switchPrefix, ""),
    exact: "distractor",
    work: "distractor",
  },
  {
    family: "after-switch",
    focal: "That test is in place now. Can we land that patch?",
    switchText: seed.subjectChange,
    exact: "distractor",
    work: "distractor",
  },
  {
    family: "work-only",
    focal:
      "Do we have one go/no-go for the whole change, including the follow-up, rather than just one of the PRs?",
    root: seed.observation,
    delay: day,
    work: "primary",
  },
  {
    family: "ambiguous",
    focal:
      "I can take another look if you tell me which of the open patches you meant.",
    root: `Two distinct patches are up for review: “${seed.primary}” and “${seed.distraction}”. Either is fine to start with.`,
  },
  { family: "off-topic", focal: seed.offTopic },
  {
    family: "future-only",
    focal: `One more ${seed.domain.toLowerCase()} request: can the audit bundle download omit the requester's email address?`,
    root: `Collecting unrelated ${seed.domain.toLowerCase()} requests for triage; no patch exists for them yet.`,
    delay: 2 * day,
  },
];
