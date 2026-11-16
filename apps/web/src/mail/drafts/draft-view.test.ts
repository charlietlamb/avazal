import { describe, expect, test } from "bun:test";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import {
  DESIGN_NOW,
  DESIGN_THREADS,
} from "@/components/dev/design/design-fixtures";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { DRAFTING } from "@/components/dev/mail/fixtures/mail-fixtures-drafting";
import { OTHER } from "@/components/dev/mail/fixtures/mail-fixtures-elsewhere";
import { NEEDS_REPLY } from "@/components/dev/mail/fixtures/mail-fixtures-needs-reply";
import {
  canAskForReply,
  DRAFT_SLOW_MS,
  draftSignature,
  draftState,
  draftView,
  staleNote,
} from "@/mail/drafts/draft-view";
import { draftsToReview } from "@/mail/reader/reader-intro";

const [maya, daniel] = NEEDS_REPLY;
const [nina, omar] = DRAFTING;
const [tom] = OTHER;

const later = (ms: number) => new Date(FIXTURE_NOW.getTime() + ms);

describe("draftView", () => {
  test("composes a ready draft", () => {
    const view = daniel ? draftView(daniel, undefined, FIXTURE_NOW) : null;
    expect(view?.kind).toBe("compose");
  });

  test("marks a stale draft with the reply it missed", () => {
    const view = maya ? draftView(maya, undefined, FIXTURE_NOW) : null;
    expect(view?.kind === "compose" ? view.before?.messageId : null).toBe(
      "mmsg_maya_2"
    );
  });

  test("hides a ready draft while its reply is in the outbox", () => {
    const sending =
      daniel?.draft === null || daniel === undefined
        ? null
        : {
            ...daniel,
            draft: {
              ...daniel.draft,
              sending: {
                outboxId: OutboxId.make("mout_1"),
                status: "scheduled" as const,
                sendAt: FIXTURE_NOW,
              },
            },
          };
    expect(sending ? draftView(sending, undefined, FIXTURE_NOW) : null).toEqual(
      { kind: "none" }
    );
  });

  test("offers a draft on a needs reply thread without one", () => {
    expect(omar ? draftView(omar, undefined, FIXTURE_NOW) : null).toEqual({
      kind: "write",
      followUp: false,
    });
  });

  test("shows a failed draft", () => {
    expect(nina ? draftView(nina, undefined, FIXTURE_NOW) : null).toEqual({
      kind: "failed",
    });
  });

  test("offers a follow-up once the reply is sent", () => {
    expect(tom ? draftView(tom, undefined, FIXTURE_NOW) : null).toEqual({
      kind: "write",
      followUp: true,
    });
  });

  test("writes until the draft changes, then says it is slow", () => {
    if (!omar) {
      throw new Error("missing fixture");
    }
    const request = {
      status: "writing",
      baseline: draftSignature(omar.draft),
      startedAt: FIXTURE_NOW,
    } as const;
    expect(draftView(omar, request, later(1000))).toEqual({ kind: "writing" });
    expect(draftView(omar, request, later(DRAFT_SLOW_MS))).toEqual({
      kind: "slow",
    });
  });

  test("ignores a request once a new draft arrives", () => {
    if (!daniel) {
      throw new Error("missing fixture");
    }
    const request = {
      status: "writing",
      baseline: "none",
      startedAt: FIXTURE_NOW,
    } as const;
    expect(draftView(daniel, request, FIXTURE_NOW).kind).toBe("compose");
  });
});

describe("canAskForReply", () => {
  test("asks for a reply or a follow-up in any tab", () => {
    const asked = [omar, tom].map((detail) => {
      if (detail === undefined) {
        return null;
      }
      const elsewhere = {
        ...detail,
        thread: { ...detail.thread, tab: "other" as const },
      };
      return canAskForReply(
        elsewhere,
        draftView(elsewhere, undefined, FIXTURE_NOW)
      );
    });
    expect(asked).toEqual([true, true]);
  });
});

describe("closing and failing drafts", () => {
  test("a regeneration that failed and kept the draft ends the writing state", () => {
    const draft = daniel?.draft;
    if (!(daniel && draft)) {
      throw new Error("missing fixture");
    }
    const request = {
      status: "writing",
      baseline: draftSignature(draft),
      startedAt: FIXTURE_NOW,
    } as const;
    const failed = {
      ...daniel,
      draft: { ...draft, regenerationFailedAt: later(500) },
    };

    expect(draftView(daniel, request, later(1000))).toEqual({
      kind: "writing",
    });
    expect(draftView(failed, request, later(1000)).kind).toBe("compose");
  });

  test("an owner reply sent from Gmail closes the draft and offers a follow-up", () => {
    const draft = tom?.draft;
    if (!(tom && draft)) {
      throw new Error("missing fixture");
    }
    const superseded = {
      ...tom,
      draft: { ...draft, status: { _tag: "Superseded" } as const },
    };

    expect(draftView(superseded, undefined, FIXTURE_NOW)).toEqual({
      kind: "write",
      followUp: true,
    });
  });
});

test("names the reply a stale draft missed", () => {
  expect(
    staleNote(
      {
        messageId: "mmsg_maya_2",
        from: "Maya Chen <maya@northbeam.vc>",
        at: new Date(2026, 9, 19, 9, 58),
      },
      FIXTURE_NOW
    )
  ).toBe("Written before Maya's 9:58 reply.");
});

test("counts ready and stale drafts for review", () => {
  expect(
    draftsToReview([...NEEDS_REPLY, ...DRAFTING].map((d) => d.thread))
  ).toBe(4);
});

test("draftState tells a draft with gaps from a ready one and ignores stale drafts", () => {
  const states = [
    "thr_design_daniel",
    "thr_design_maya",
    "thr_design_sarah",
    "thr_design_stripe",
  ].map((id) => {
    const detail = DESIGN_THREADS.find(
      (candidate) => candidate.thread.id === id
    );
    return detail ? draftState(draftView(detail, undefined, DESIGN_NOW)) : null;
  });
  expect(states).toEqual(["gaps", "ready", "none", "none"]);
});
