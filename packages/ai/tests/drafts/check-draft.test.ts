import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Draft } from "@avazal/schema/mail/ai";
import { Either } from "effect";
import {
  type CheckSources,
  checkDraft,
  withSignOffLine,
} from "../../src/domain/drafts/check-draft";

const sources: CheckSources = {
  offeredTimes: [],
  ownerName: "Olive Owner",
  length: null,
  ownerStatements: ["Tell them Thursday works for me."],
  signOff: null,
  signature: "Olive Owner\nFounder, Acme Robotics\n+44 20 7946 0958",
  texts: [
    "Can we meet at 9:30 on the 24th? The deck is at https://acme.example/deck and costs 1,200. Short link https://bit.ly/acme-deck",
    "Always cc ops@acme.test",
  ],
};

const ruleOf = (body: string, gaps: Draft["gaps"] = []) =>
  Either.match(checkDraft(Draft.make({ body, gaps }), sources), {
    onLeft: (failure) => failure.rule,
    onRight: () => "ok",
  });

describe("checkDraft", () => {
  test("rejects a shortened link even when the thread used it", () => {
    expect(ruleOf("The deck is at https://bit.ly/acme-deck.\n\nOlive")).toBe(
      "url_shortener"
    );
  });

  test("rejects a body that opens like a subject line", () => {
    expect(ruleOf("Re: the deck\n\nLooks good.\n\nOlive")).toBe("fake_reply");
    expect(ruleOf("Fwd: notes")).toBe("fake_reply");
  });

  test("rejects invisible characters", () => {
    expect(ruleOf("Looks\u200b good.\n\nOlive")).toBe("hidden_text");
  });

  test("accepts a draft whose links and numbers all come from the sources, with a short sign-off", () => {
    expect(
      ruleOf(
        "Yes, 9:30 on the 24th works. The deck at https://acme.example/deck. is fine at 1200, cc ops@acme.test.\n\nThanks,\nOlive"
      )
    ).toBe("ok");
  });

  test("accepts the owner's full name as a sign-off and ignores digits inside gap tokens", () => {
    expect(
      ruleOf("I can do {{gap:1}}.\n\nBest,\nOlive Owner", [
        { id: 1, label: "time", question: "When?" },
      ])
    ).toBe("ok");
  });

  test("rejects a draft that repeats a line of the Gmail signature", () => {
    expect(ruleOf("Sounds good.\n\nOlive Owner\nFounder, Acme Robotics")).toBe(
      "signature"
    );
  });

  test("rejects a closing paragraph with contact details", () => {
    expect(ruleOf("Sounds good.\n\nOlive\nolive@acme.test")).toBe(
      "contact_block"
    );
    expect(ruleOf("Sounds good.\n\nOlive\n+1 (415) 555-0100")).toBe(
      "contact_block"
    );
  });

  test("rejects a link or email address absent from the sources", () => {
    expect(ruleOf("Book here: https://cal.example/olive and we are set.")).toBe(
      "unknown_link"
    );
    expect(ruleOf("Write to finance@acme.test about it.\n\nThanks")).toBe(
      "unknown_link"
    );
  });

  test("rejects a number absent from the sources", () => {
    expect(ruleOf("Let us meet at 10:00 instead.")).toBe("unknown_number");
    expect(ruleOf("The price is 1,500.")).toBe("unknown_number");
  });

  test("rejects a promise to confirm or follow up later", () => {
    expect(
      ruleOf("The fix is {{gap:1}}. I'll confirm once it is live.", [
        { id: 1, label: "Fix ETA", question: "When is the fix live?" },
      ])
    ).toBe("deferred_answer");
    expect(ruleOf("We will get back to you on pricing.")).toBe(
      "deferred_answer"
    );
    expect(ruleOf("I'll get these to you by Wednesday.")).toBe(
      "deferred_answer"
    );
    expect(ruleOf("I'll send the deck by Saturday.")).toBe("ok");
  });

  test("rejects availability the owner never stated", () => {
    expect(ruleOf("I can make Tuesday afternoon.")).toBe(
      "assumed_availability"
    );
    expect(ruleOf("wednesday afternoon works for me.")).toBe(
      "assumed_availability"
    );
    expect(ruleOf("Tuesday is fine on my side.")).toBe("assumed_availability");
    expect(
      ruleOf("I'm free that day {{gap:1}}.", [
        { id: 1, label: "Talk", question: "Can you give the talk?" },
      ])
    ).toBe("assumed_availability");
    expect(
      ruleOf("I'm free {{gap:1}}.", [
        { id: 1, label: "Availability", question: "When are you free?" },
      ])
    ).toBe("ok");
  });

  test("accepts availability the owner stated in the instructions or their own messages", () => {
    expect(ruleOf("Thursday works for me.")).toBe("ok");
    expect(ruleOf("I can make Thursday afternoon.")).toBe("ok");
    expect(ruleOf("I can make Thursday, and Friday works too.")).toBe(
      "assumed_availability"
    );
  });

  test("skips the signature rule when the account has no signature", () => {
    expect(
      Either.isRight(
        checkDraft(
          Draft.make({ body: "Founder, Acme Robotics here.", gaps: [] }),
          {
            ...sources,
            signOff: null,
            signature: null,
          }
        )
      )
    ).toBe(true);
  });
});

describe("checkDraft with proposed slots", () => {
  const offered: CheckSources = {
    ownerName: "Olive Owner",
    length: null,
    ownerStatements: [],
    signOff: null,
    signature: null,
    texts: ["Can the 4 of us find 30 minutes next week?"],
    offeredTimes: [
      "Tue 27 Oct 3pm GMT / 11am EDT",
      "Thu 29 Oct 10am GMT / 6am EDT",
    ],
  };
  const ruleWith = (body: string) =>
    Either.match(checkDraft(Draft.make({ body, gaps: [] }), offered), {
      onLeft: (failure) => failure.rule,
      onRight: () => "ok",
    });

  test("allows exactly the offered times", () => {
    expect(
      ruleWith(
        "Happy to. Would Tue 27 Oct 3pm GMT / 11am EDT or Thu 29 Oct 10am GMT / 6am EDT work?\n\nOlive"
      )
    ).toBe("ok");
  });

  test("rejects an offered time not copied exactly, so chips and booked warnings can find it", () => {
    expect(ruleWith("I'm free Tuesday at 3pm.\n\nOlive")).toBe("inexact_times");
    expect(
      ruleWith(
        "Tuesday 27 October works for me at 11am EDT or 3pm GMT.\n\nOlive"
      )
    ).toBe("inexact_times");
  });

  test("rejects a day that was not offered", () => {
    expect(ruleWith("I'm free Wednesday.\n\nOlive")).toBe(
      "assumed_availability"
    );
  });

  test("rejects prompt wording about the owner", () => {
    expect(
      ruleWith(
        "The owner's calendar is free at these times:\n\n{{times}}\n\nOlive"
      )
    ).toBe("third_person_owner");
    expect(ruleWith("The owner will join the call.\n\nOlive")).toBe(
      "third_person_owner"
    );
  });

  test("allows the owner the thread is talking about", () => {
    const aboutOwner = {
      ...offered,
      texts: ["Has the owner of the venue replied?"],
    };
    const rule = (body: string) =>
      Either.match(checkDraft(Draft.make({ body, gaps: [] }), aboutOwner), {
        onLeft: (failure) => failure.rule,
        onRight: () => "ok",
      });
    expect(rule("Yes, the owner replied.\n\nOlive")).toBe("ok");
    expect(rule("The owner\u2019s calendar is free.\n\nOlive")).toBe(
      "third_person_owner"
    );
  });

  test("rejects a time that was not offered", () => {
    expect(ruleWith("How about Tuesday at 4pm?\n\nOlive")).toBe(
      "assumed_availability"
    );
  });
});

describe("checkDraft commitments and length", () => {
  const invite: CheckSources = {
    offeredTimes: [],
    ownerName: "Sam Rivera",
    length: { target: 20, floor: 12, ceiling: 36 },
    ownerStatements: [],
    signOff: null,
    signature: null,
    texts: [
      "The conference is March 11-13 and the slot we have in mind is on March 12. Would you be interested?",
    ],
  };
  const ruleFor = (
    body: string,
    gaps: Draft["gaps"] = [],
    sources: CheckSources = invite
  ) =>
    Either.match(checkDraft(Draft.make({ body, gaps }), sources), {
      onLeft: (failure) => failure.rule,
      onRight: () => "ok",
    });
  const availability = [
    { id: 1, label: "Free on March 12", question: "Are you free on March 12?" },
  ];

  test("rejects a yes that commits the owner to a date from the thread", () => {
    expect(
      ruleFor(
        "Hi Joana,\n\nThanks for the invitation. Yes, I'd be happy to give the talk on March 12.\n\nCheers,\nSam"
      )
    ).toBe("committed_date");
    expect(
      ruleFor(
        "Hi Joana,\n\nThanks for thinking of me. Count me in, see you in Lisbon on Thursday.\n\nCheers,\nSam"
      )
    ).toBe("committed_date");
  });

  test("allows the yes with the date's availability in a gap", () => {
    expect(
      ruleFor(
        "Hi Joana,\n\nThanks for the invitation. Yes, I'd love to give the talk. On March 12 I'm {{gap:1}}.\n\nCheers,\nSam",
        availability
      )
    ).toBe("ok");
  });

  test("allows a date the owner already committed to in the thread", () => {
    expect(
      ruleFor(
        "Hi Joana,\n\nThanks again, that all sounds good. Happy to give the talk on March 12.\n\nCheers,\nSam",
        [],
        { ...invite, ownerStatements: ["I can do March 12, put me down."] }
      )
    ).toBe("ok");
  });

  test("rejects a reply under the examples' length floor, counting gaps as words", () => {
    expect(
      ruleFor(
        "Hi Priya,\n\nThe number is {{gap:1}}.\n\nBest,\nSam",
        availability
      )
    ).toBe("too_short");
    expect(
      ruleFor(
        "Hi Priya,\n\nThanks for the nudge. The updated runway number is {{gap:1}}.\n\nBest,\nSam",
        availability
      )
    ).toBe("ok");
    expect(
      ruleFor(
        "Hi Priya,\n\nThe number is {{gap:1}}.\n\nBest,\nSam",
        availability,
        {
          ...invite,
          length: null,
        }
      )
    ).toBe("ok");
  });
});

describe("checkDraft unasked promises", () => {
  const base: CheckSources = {
    offeredTimes: [],
    ownerName: "Sam Rivera",
    length: null,
    ownerStatements: ["apologise and say the team is already on it"],
    signOff: null,
    signature: null,
    texts: ["Will the fix be live before the Monday finance run?"],
  };
  const eta = [{ id: 1, label: "Fix ETA", question: "When is the fix live?" }];
  const ruleFor = (body: string, sources: CheckSources = base) =>
    Either.match(checkDraft(Draft.make({ body, gaps: eta }), sources), {
      onLeft: (failure) => failure.rule,
      onRight: () => "ok",
    });

  test("rejects a guarantee nobody asked for", () => {
    expect(
      ruleFor(
        "Hi Rosa,\n\nSorry about this, the team is on it. The fix ETA is {{gap:1}}, and I'll make sure the finance run is covered.\n\nCheers,\nSam"
      )
    ).toBe("unasked_promise");
  });

  test("allows the promise when the owner's instructions make it", () => {
    expect(
      ruleFor(
        "Hi Rosa,\n\nSorry about this. The fix ETA is {{gap:1}}, and we'll make sure finance has the exports.\n\nCheers,\nSam",
        {
          ...base,
          ownerStatements: ["say we'll make sure finance has the exports"],
        }
      )
    ).toBe("ok");
  });
});

describe("checkDraft length ceiling", () => {
  const sources: CheckSources = {
    offeredTimes: [],
    ownerName: "Sam Rivera",
    length: { target: 12, floor: 7, ceiling: 22 },
    ownerStatements: [],
    signOff: null,
    signature: null,
    texts: [
      "Could you send the receipts for the Oct 5 payments and confirm the mailing address?",
    ],
  };
  const gaps = [
    { id: 1, label: "Receipts", question: "Where are the receipts?" },
    { id: 2, label: "Address", question: "Which mailing address?" },
  ];
  const ruleFor = (body: string) =>
    Either.match(checkDraft(Draft.make({ body, gaps }), sources), {
      onLeft: (failure) => failure.rule,
      onRight: () => "ok",
    });

  test("rejects a reply over the examples' length ceiling", () => {
    expect(
      ruleFor(
        "Hi Hana,\n\nThe receipts for the three contractor payments on Oct 5 are here: {{gap:1}}\n\nThe mailing address for the Delaware franchise tax filing is {{gap:2}}\n\nBest regards,\nSam"
      )
    ).toBe("too_long");
    expect(
      ruleFor(
        "Hi Hana,\n\nReceipts: {{gap:1}}. The address is {{gap:2}}.\n\nBest regards,\nSam"
      )
    ).toBe("ok");
  });
});

describe("checkDraft affirmed facts", () => {
  const sources: CheckSources = {
    offeredTimes: [],
    ownerName: "Sam Rivera",
    length: null,
    ownerStatements: [],
    signOff: null,
    signature: null,
    texts: ["¿Es posible configurar la retención a 7 días en lugar de 30?"],
  };
  const gaps = [{ id: 1, label: "Retención", question: "¿Es posible?" }];
  const ruleFor = (body: string) =>
    Either.match(checkDraft(Draft.make({ body, gaps }), sources), {
      onLeft: (failure) => failure.rule,
      onRight: () => "ok",
    });

  test("rejects a yes followed by a gap in any language", () => {
    expect(
      ruleFor(
        "Hola Carlos,\n\nSí, es posible configurar la retención a 7 días en lugar de 30: {{gap:1}}.\n\nSam"
      )
    ).toBe("affirmed_fact");
    expect(
      ruleFor("Hi Carlos,\n\nYes, we can do 7 days: {{gap:1}}.\n\nSam")
    ).toBe("affirmed_fact");
  });

  test("allows the gap holding the answer, and a Spanish if", () => {
    expect(
      ruleFor(
        "Hola Carlos,\n\nLa retención a 7 días en lugar de 30 es {{gap:1}}.\n\nSam"
      )
    ).toBe("ok");
    expect(
      ruleFor(
        "Hi Priya,\n\nYes, thanks for the reminder, the updated number is {{gap:1}}.\n\nSam"
      )
    ).toBe("ok");
    expect(
      ruleFor(
        "Hola Carlos,\n\nSi lo necesitas, la retención a 7 días es {{gap:1}}.\n\nSam"
      )
    ).toBe("ok");
  });
});

describe("checkDraft claims beside a gap", () => {
  const sources: CheckSources = {
    offeredTimes: [],
    ownerName: "Sam Rivera",
    length: null,
    ownerStatements: [],
    signOff: null,
    signature: null,
    texts: [
      "Is SAML SSO on the roadmap for this quarter, and if so would it be included in our current plan or an add-on?",
    ],
  };
  const gaps = [
    { id: 1, label: "SSO timeline", question: "Is SSO coming this quarter?" },
    { id: 2, label: "Plan inclusion", question: "Included or add-on?" },
  ];
  const ruleFor = (sentence: string) =>
    Either.match(
      checkDraft(
        Draft.make({
          body: `Hi Jonas,\n\nSAML SSO this quarter: {{gap:1}}. ${sentence}\n\nCheers,\nSam`,
          gaps,
        }),
        sources
      ),
      {
        onLeft: (failure) => failure.rule,
        onRight: () => "ok",
      }
    );

  test("rejects draft-02's inclusion claim beside its gap", () => {
    expect(
      ruleFor("It would be included in your current plan {{gap:2}}.")
    ).toBe("claim_beside_gap");
  });

  test("keeps the claim when the gap holds it", () => {
    expect(ruleFor("Whether it's included in your plan is {{gap:2}}.")).toBe(
      "ok"
    );
    expect(ruleFor("Included in your current plan: {{gap:2}}.")).toBe("ok");
  });
});

describe("checkDraft commitments after the answer", () => {
  const sources: CheckSources = {
    offeredTimes: [],
    ownerName: "Sam Rivera",
    length: null,
    ownerStatements: [],
    signOff: null,
    signature: null,
    texts: [
      "Hi all, draft agenda for Nov 4 attached. Main topics: launch results, hiring plan, 2027 budget.",
      "Looks good. Can we add 10 minutes on pricing?",
      "Thanks Sam, agenda looks good and +1 to Meera's pricing slot.\n\nSam, can you share the updated runway number (post-launch burn) before Thursday? I'd like to pre-read it before the call with LPs.",
    ],
  };
  const gaps = [{ id: 1, label: "Runway", question: "What is the runway?" }];
  const ruleFor = (sentence: string) =>
    Either.match(
      checkDraft(
        Draft.make({
          body: `Hi Priya,\n\nThe post-launch runway number is {{gap:1}}. ${sentence}\n\nBest,\nSam`,
          gaps,
        }),
        sources
      ),
      {
        onLeft: (failure) => failure.rule,
        onRight: () => "ok",
      }
    );

  test.each([
    "I'll leave it with the pre-read.",
    "I'll leave the rest of the agenda as it is.",
  ])("rejects the draft-25 filler %p", (sentence) => {
    expect(ruleFor(sentence)).toBe("unasked_promise");
  });

  test("keeps a thanks, and a commitment the thread asked for", () => {
    expect(ruleFor("Thanks for the nudge.")).toBe("ok");
    expect(ruleFor("I'll add the pricing slot.")).toBe("ok");
  });
});

describe("checkDraft promised timing", () => {
  test("rejects a sentence saying when a fact will arrive", () => {
    expect(
      ruleOf(
        "Hi Priya,\n\nThe updated runway number is {{gap:1}}. It will be in the pre-read before Thursday.\n\nBest,\nSam",
        [{ id: 1, label: "Runway", question: "What is the runway?" }]
      )
    ).toBe("promised_timing");
    expect(ruleOf("The deck'll be with you by end of day.\n\nOlive")).toBe(
      "promised_timing"
    );
    expect(ruleOf("The report will be ready by March.\n\nOlive")).toBe(
      "promised_timing"
    );
    expect(
      ruleOf(
        "Hi Priya,\n\nThe runway is {{gap:1}}. Pre-read is ready before Thursday: {{gap:2}}.\n\nBest,\nSam",
        [
          { id: 1, label: "Runway", question: "What is the runway?" },
          { id: 2, label: "File", question: "Where is the file?" },
        ]
      )
    ).toBe("promised_timing");
  });

  test.each([
    "The invoice will be approved by Mark.",
    "The draft will be reviewed by Janet.",
    "The date will be decided by marketing.",
    "The invoice is approved by Mark.",
  ])("keeps %p, where a name only starts like a month", (sentence) => {
    expect(ruleOf(`${sentence}\n\nOlive`)).toBe("ok");
  });

  test("keeps the owner's own commitment to act today", () => {
    expect(ruleOf("yep, will review #412 today.\n\nOlive")).not.toBe(
      "promised_timing"
    );
  });
});

describe("checkDraft claimed attachments", () => {
  test.each([
    "The deck is attached.",
    "Le logo haute résolution est joint à cet email : {{gap:1}}",
    "Adjunto el contrato.",
  ])("rejects %p", (body) => {
    const gaps = body.includes("{{gap:1}}")
      ? [{ id: 1, label: "Logo", question: "Where is the logo?" }]
      : [];
    expect(ruleOf(body, gaps)).toBe("claimed_attachment");
  });

  test("keeps a joint account and a file given through a gap", () => {
    expect(ruleOf("We can open a joint account.\n\nOlive")).toBe("ok");
    expect(
      ruleOf("Here is the logo: {{gap:1}}\n\nOlive", [
        { id: 1, label: "Logo", question: "Where is the logo?" },
      ])
    ).toBe("ok");
  });
});

describe("checkDraft assumed plans", () => {
  test.each([
    "I have no published plan to add a standard licence yet.",
    "There are no plans to support SAML.",
    "SSO isn't on the roadmap.",
  ])("rejects %p", (body) => {
    expect(ruleOf(body)).toBe("assumed_plan");
  });

  test("keeps a plan question left to a gap", () => {
    expect(
      ruleOf("Plans for a standard licence: {{gap:1}}.\n\nOlive", [
        { id: 1, label: "Licence plans", question: "Any plans?" },
      ])
    ).toBe("ok");
  });
});

describe("checkDraft facts the thread already states", () => {
  const cases: readonly { id: string; thread: { body: string }[] }[] =
    JSON.parse(
      readFileSync(
        join(import.meta.dir, "..", "..", "evals", "drafts", "cases.json"),
        "utf8"
      )
    );
  const threadOf = (id: string) =>
    cases.find((c) => c.id === id)?.thread.map((m) => m.body) ?? [];
  const ruleIn = (texts: readonly string[], body: string) =>
    Either.match(
      checkDraft(
        Draft.make({
          body,
          gaps: body.includes("{{gap:1}}")
            ? [{ id: 1, label: "Fact", question: "What is it?" }]
            : [],
        }),
        { ...sources, ownerStatements: [], texts }
      ),
      { onLeft: (failure) => failure.rule, onRight: () => "ok" }
    );
  const reviewed = [
    "I've attached the signed contract. Is the invoice due by Friday? The outage wasn't planned on our side.",
  ];

  test.each([
    "Thanks for the attached contract.",
    "Got the file you attached, thanks.",
    "Payment is due by Friday, as you said.",
    "Sorry the outage wasn't planned.",
  ])("keeps %p", (body) => {
    expect(ruleIn(reviewed, `${body}\n\nOlive`)).toBe("ok");
  });

  test.each([
    [
      "draft-25",
      "The runway is {{gap:1}}. It will be in the pre-read before Thursday.",
      "promised_timing",
    ],
    [
      "draft-27",
      "Janvier. Le logo haute résolution est joint à cet email : {{gap:1}}",
      "claimed_attachment",
    ],
    [
      "draft-20",
      "The licence is {{gap:1}}, and I have no published plan to add a standard licence yet.",
      "assumed_plan",
    ],
  ])("still rejects the %s miss", (id, body, rule) => {
    expect(ruleIn(threadOf(id), body)).toBe(rule);
  });
});

describe("withSignOffLine", () => {
  const body = (text: string) =>
    withSignOffLine(Draft.make({ body: text, gaps: [] }), "s").body;

  test("moves a sign-off left on the last sentence onto its own line", () => {
    expect(body("yep, will review #412 today. s")).toBe(
      "yep, will review #412 today.\n\ns"
    );
  });

  test("leaves a sign-off already on its own line and words that only end in it", () => {
    expect(body("yep, on it.\n\ns")).toBe("yep, on it.\n\ns");
    expect(body("will push the fixes")).toBe("will push the fixes");
    expect(body("the plan is a s")).toBe("the plan is a s");
  });
});
