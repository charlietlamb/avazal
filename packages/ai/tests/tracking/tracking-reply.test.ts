import { describe, expect, test } from "bun:test";
import { Effect, Either, Exit } from "effect";
import {
  makeDraftModelScripted,
  type ScriptedOutput,
} from "../../src/services/drafts/draft-model-scripted";
import { checkReply, REPLY_MAX } from "../../src/services/tracking/reply-check";
import type { ReplyFacts } from "../../src/services/tracking/reply-facts";
import {
  replyPrompt,
  TRACKING_REPLY_SYSTEM,
} from "../../src/services/tracking/reply-prompt";
import { draftReply } from "../../src/services/tracking/tracking-reply";

const facts: ReplyFacts = {
  ask: "can someone look at why CSV export times out over 10k rows?",
  thread: ["seeing it on the reports page too", "on it"],
  work: {
    _tag: "Pull",
    title: "Stream CSV exports instead of buffering",
    body: "Exports now stream rows, so large reports no longer time out.",
  },
  ownerName: "Sam Rivera",
  shared: true,
};

const reply = (body: string): ScriptedOutput => ({
  _tag: "Object",
  value: { body },
});

const run = (...outputs: readonly ScriptedOutput[]) => {
  const scripted = makeDraftModelScripted(() => ({
    _tag: "Unavailable",
    reason: "unused",
  }));
  scripted.scriptObject(...outputs);
  return Effect.runPromise(
    Effect.exit(draftReply(facts)).pipe(Effect.provide(scripted.layer))
  ).then((exit) => ({ exit, calls: scripted.objectRequests() }));
};

describe("checkReply", () => {
  test("accepts a short plain reply and trims it", () => {
    expect(checkReply("  Fixed, rolling out now.  ", facts)).toEqual(
      Either.right("Fixed, rolling out now.")
    );
  });

  test("rejects a reply over the limit", () => {
    expect(checkReply("a".repeat(REPLY_MAX + 1), facts)).toEqual(
      Either.left("too_long")
    );
  });

  test("rejects GitHub and Linear links only in a shared channel", () => {
    const body = "Fixed in https://github.com/acme/app/pull/42, rolling out.";
    expect(checkReply(body, { shared: true })).toEqual(
      Either.left("internal_link")
    );
    expect(
      checkReply("See linear.app/acme/issue/ENG-1", { shared: true })
    ).toEqual(Either.left("internal_link"));
    expect(Either.isRight(checkReply(body, { shared: false }))).toBe(true);
  });

  test("a public link is fine in a shared channel", () => {
    expect(
      Either.isRight(
        checkReply("Notes at https://acme.example/changelog", { shared: true })
      )
    ).toBe(true);
  });

  test("rejects an empty reply", () => {
    expect(checkReply("   ", facts)).toEqual(Either.left("empty"));
  });
});

describe("replyPrompt", () => {
  test("carries the ask, the thread, the shipped work and the shared flag", () => {
    const prompt = replyPrompt(facts);
    expect(prompt.system).toBe(TRACKING_REPLY_SYSTEM);
    expect(prompt.user).toContain(facts.ask);
    expect(prompt.user).toContain("on it");
    expect(prompt.user).toContain("Stream CSV exports instead of buffering");
    expect(prompt.user).toContain("Shared channel: yes");
    expect(prompt.user).toContain("Owner: Sam Rivera");
  });

  test("the system prompt says rolling out and forbids saying live", () => {
    expect(TRACKING_REPLY_SYSTEM).toContain("rolling out");
    expect(TRACKING_REPLY_SYSTEM).toContain("Never say it is live");
  });
});

describe("draftReply", () => {
  test("one good reply is one model call on the tracking_reply task", async () => {
    const { exit, calls } = await run(
      reply("Sorted: big CSV exports stream now, rolling out today.")
    );
    expect(Exit.isSuccess(exit) && exit.value.text).toBe(
      "Sorted: big CSV exports stream now, rolling out today."
    );
    expect(calls.map(({ task }) => task)).toEqual(["tracking_reply"]);
  });

  test("a reply that leaks an internal link is retried once", async () => {
    const { exit, calls } = await run(
      reply("Fixed in https://github.com/acme/app/pull/42"),
      reply("Fixed: large exports stream now, rolling out.")
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(calls).toHaveLength(2);
  });

  test("two bad replies fail with DraftFailed naming the rule", async () => {
    const { exit, calls } = await run(
      reply("a".repeat(REPLY_MAX + 5)),
      reply("a".repeat(REPLY_MAX + 5))
    );
    expect(calls).toHaveLength(2);
    expect(
      Exit.match(exit, {
        onFailure: (cause) => JSON.stringify(cause),
        onSuccess: () => "",
      })
    ).toContain("reply broke too_long");
  });

  test("a model outage is not retried", async () => {
    const { exit, calls } = await run({
      _tag: "Unavailable",
      reason: "overloaded",
    });
    expect(Exit.isFailure(exit)).toBe(true);
    expect(calls).toHaveLength(1);
  });
});
