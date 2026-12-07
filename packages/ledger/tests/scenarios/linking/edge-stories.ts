import { Effect } from "effect";
import { edit, erase, say } from "../harness/slack-steps";
import {
  all,
  type LinkingStory,
  P,
  pr,
  T,
  thread,
  ticket,
  url,
} from "./story-steps";

const PASSING_THREAD =
  "lunch order is in, also unrelated but the docs site is slow";
const EDITED_THREAD = "Looks like ENG-418 again for Initech";
const EDITED_TEXT = "Initech invoice totals are a cent off again";
const DELETED_THREAD = "the deploy this morning went fine";
const DRIFT_THREAD = "Umbrella's dashboard is blank for everyone since noon";
const DRIFT = [
  "unrelated, the offsite venue booking needs catering numbers by friday",
  "also hotel blocks, travel reimbursements and the train timetable changed",
  "quarterly roadmap review moved, hiring loops and onboarding checklists too",
  "holiday party rsvp, secret santa signup, parking passes and badge renewals",
  "wellness stipend forms, laptop procurement and the coffee machine repair",
  "pension enrolment opens monday, payroll cutoff shifts, expense receipts due",
  "marketing webinar slides, conference booth shipping, swag inventory counts",
  "legal wants vendor contracts signed, insurance renewal quotes, audit binders",
  "facilities: elevator inspection, fire drill rota, bike storage and lockers",
  "recruiting dinner reservation, referral bonus policy, intern housing search",
];

export const edgeStories: readonly LinkingStory[] = [
  {
    name: "an edit removes the only reference",
    groups: [[T("northwind")], [T("initech"), EDITED_THREAD, EDITED_TEXT]],
    absent: [[EDITED_THREAD, T("northwind")]],
    play: (org) =>
      Effect.gen(function* () {
        const found = yield* all(
          ticket(org, "northwind"),
          ticket(org, "initech")
        );
        const { root, subjects } = yield* thread(org, "support", [
          ["ines", EDITED_THREAD],
        ]);
        yield* org.transport.settle;
        yield* edit(org, root, EDITED_TEXT, {
          in: "support",
          at: { day: 3, hour: 10 },
        });
        return { ...found, ...subjects };
      }),
  },
  {
    name: "a deleted reply took the only reference",
    groups: [[P("retries")], [DELETED_THREAD]],
    absent: [[DELETED_THREAD, P("retries")]],
    play: (org) =>
      Effect.gen(function* () {
        const found = yield* pr(
          org,
          "retries",
          "Caps the backoff at five minutes."
        );
        const { root, subjects } = yield* thread(org, "eng", [
          ["priya", DELETED_THREAD],
        ]);
        const reply = yield* say(org, "dan", url("retries"), {
          in: "eng",
          at: { day: 3, hour: 9, minute: 2 },
          thread: root,
        });
        yield* org.transport.settle;
        yield* erase(org, reply, { in: "eng", at: { day: 3, hour: 10 } });
        return { ...found, ...subjects };
      }),
  },
  {
    name: "an edit in a thread that drifted keeps its judged link",
    groups: [[T("umbrella"), DRIFT_THREAD]],
    standing: [[DRIFT_THREAD, T("umbrella")]],
    play: (org) =>
      Effect.gen(function* () {
        const found = yield* ticket(org, "umbrella");
        const { root, subjects } = yield* thread(org, "support", [
          ["ines", DRIFT_THREAD],
        ]);
        yield* org.transport.settle;
        const replies = yield* Effect.forEach(DRIFT, (text, index) =>
          say(org, "dan", text, {
            in: "support",
            at: { day: 3, hour: 11, minute: index },
            thread: root,
          })
        );
        yield* org.transport.settle;
        const [first] = replies;
        if (first !== undefined) {
          yield* edit(org, first, `${first.text} (edited)`, {
            in: "support",
            at: { day: 3, hour: 12 },
          });
        }
        return { ...found, ...subjects };
      }),
  },
  {
    name: "a URL pasted in passing",
    groups: [[P("rounding")], [PASSING_THREAD]],
    play: (org) =>
      all(
        pr(org, "rounding", "Rounds each invoice line before summing."),
        Effect.map(
          thread(org, "eng", [
            ["priya", PASSING_THREAD],
            ["dan", `ha, not as slow as CI on ${url("rounding")} was`],
          ]),
          ({ subjects }) => subjects
        )
      ),
  },
];
