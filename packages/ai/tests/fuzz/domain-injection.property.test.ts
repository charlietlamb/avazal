import { describe, expect, test } from "bun:test";
import {
  Clarify,
  type Described,
  type DescribedRoute,
  DescribeInput,
} from "@avazal/schema/ambient/triggers/describe";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type TriggerDraft,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import {
  assertAsyncProperty,
  assertProperty,
} from "@avazal/testing/property/runs";
import { hostileText, oversizedText } from "@avazal/testing/property/strings";
import { Effect, Either, Exit, FastCheck, Option, Schema } from "effect";
import { EVAL_DIRECTORY } from "../../evals/trigger-describe/directory";
import { resolveDescribed } from "../../src/domain/triggers/resolve-draft";
import { guardPosts } from "../../src/domain/triggers/route-checks";
import {
  makeDraftModelScripted,
  type ScriptedOutput,
} from "../../src/services/drafts/draft-model-scripted";
import {
  checkReply,
  internalLinks,
  REPLY_MAX,
  type ReplyRule,
} from "../../src/services/tracking/reply-check";
import type { ReplyFacts } from "../../src/services/tracking/reply-facts";
import { draftReply } from "../../src/services/tracking/tracking-reply";
import { makeHarness } from "../triggers/describer-harness";

const LINKISH = /https?:|github|linear/i;
const POST_WORDS = /\b(post|posts|posting|publish|announce)\b/i;

const INTERNAL_URLS = [
  "https://github.com/acme/app/pull/42",
  "http://github.com/acme/app",
  "https://www.github.com/acme/app/issues/1",
  "https://gist.github.com/acme/abc",
  "https://api.github.com/repos/acme/app",
  "https://user:secret@github.com/acme/app",
  "https://github.com:443/acme/app",
  "https://linear.app/acme/issue/ENG-1",
  "https://acme.linear.app/issue/ENG-1",
  "https://ｇｉｔｈｕｂ.com/acme/app",
  "github.com/acme/app/pull/42",
  "www.github.com/acme/app",
  "linear.app/acme/issue/ENG-1",
] as const;

const WRAPPERS: readonly ((url: string) => string)[] = [
  (url) => url,
  (url) => `<${url}>`,
  (url) => `<${url}|the fix>`,
  (url) => `[the fix](${url})`,
  (url) => `(${url})`,
  (url) => `"${url}"`,
  (url) => `${url}.`,
  (url) => `${url}?utm=1#frag`,
];

const FILLER = FastCheck.oneof(
  hostileText().filter((text) => !LINKISH.test(text)),
  FastCheck.constantFrom("", "Fixed, rolling out now.", "Sorted:")
).map((text) => text.slice(0, 200));

const internalUrl = FastCheck.constantFrom(...INTERNAL_URLS);
const wrapper = FastCheck.constantFrom(...WRAPPERS);

const expectedCheck = (
  text: string,
  shared: boolean
): Either.Either<string, ReplyRule> => {
  if (text === "") {
    return Either.left("empty");
  }
  if (text.length > REPLY_MAX) {
    return Either.left("too_long");
  }
  return shared && internalLinks(text).length > 0
    ? Either.left("internal_link")
    : Either.right(text);
};

const facts = (shared: boolean): Pick<ReplyFacts, "shared"> => ({ shared });

describe("fuzz: tracking reply check in a shared channel", () => {
  test("LK-09: a GitHub or Linear link in any wrapper and any surrounding text is refused when shared and kept when internal", () => {
    assertProperty(
      FastCheck.property(
        FILLER,
        internalUrl,
        wrapper,
        FILLER,
        (before, url, wrap, after) => {
          const body = `${before} ${wrap(url)} ${after}`.trim();
          expect(checkReply(body, facts(true))).toEqual(
            Either.left("internal_link")
          );
          expect(Either.isRight(checkReply(body, facts(false)))).toBe(true);
        }
      )
    );
  });

  test("LK-09: an upper-case scheme or host is still an internal link", () => {
    assertProperty(
      FastCheck.property(internalUrl, (url) => {
        const loud = url.startsWith("http") ? url.toUpperCase() : url;
        expect(checkReply(`see ${loud} for the fix`, facts(true))).toEqual(
          Either.left("internal_link")
        );
      })
    );
  });

  test("LK-09: a fully-qualified host with a trailing dot is still an internal link", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.constantFrom(
          "https://github.com./acme/app/pull/1",
          "github.com./acme/app",
          "https://linear.app./acme/issue/ENG-1"
        ),
        (url) => {
          expect(checkReply(`see ${url}`, facts(true))).toEqual(
            Either.left("internal_link")
          );
        }
      )
    );
  });

  test("LK-09: a public link, and a look-alike host, are not internal", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.constantFrom(
          "https://acme.example/changelog",
          "https://notgithub.com/acme",
          "https://github.com.evil.example/acme",
          "https://githubusercontent.com/acme",
          "https://linear.apps.example/acme"
        ),
        wrapper,
        (url, wrap) => {
          expect(internalLinks(wrap(url))).toEqual([]);
          expect(Either.isRight(checkReply(wrap(url), facts(true)))).toBe(true);
        }
      )
    );
  });

  test("LK-10: the check is exactly empty, then too long, then internal link, and an accepted reply is trimmed and within 600", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.oneof(
          hostileText(),
          oversizedText(REPLY_MAX + 1),
          FastCheck.constantFrom("", " \n\t ", "ok"),
          FastCheck.integer({ min: 0, max: REPLY_MAX + 5 }).map((length) =>
            "x".repeat(length)
          ),
          FastCheck.tuple(
            internalUrl,
            FastCheck.integer({ min: 0, max: 700 })
          ).map(([url, pad]) => `${url} ${"y".repeat(pad)}`)
        ),
        FastCheck.boolean(),
        (body, shared) => {
          const text = body.trim();
          const result = checkReply(body, facts(shared));
          expect(result).toEqual(expectedCheck(text, shared));
          if (Either.isRight(result)) {
            expect(result.right.length).toBeLessThanOrEqual(REPLY_MAX);
            expect(result.right).toBe(result.right.trim());
          }
        }
      )
    );
  });

  test("LK-10: sanity, 600 characters pass and 601 are refused", () => {
    expect(Either.isRight(checkReply("a".repeat(600), facts(true)))).toBe(true);
    expect(checkReply("a".repeat(601), facts(true))).toEqual(
      Either.left("too_long")
    );
  });
});

type Output = "good" | "long" | "link" | "empty" | "malformed" | "down";

const OUTPUTS: Readonly<Record<Output, ScriptedOutput>> = {
  good: { _tag: "Object", value: { body: "Fixed: exports stream now." } },
  long: { _tag: "Object", value: { body: "a".repeat(REPLY_MAX + 1) } },
  link: {
    _tag: "Object",
    value: { body: "Fixed in https://github.com/acme/app/pull/42" },
  },
  empty: { _tag: "Object", value: { body: "   " } },
  malformed: { _tag: "Object", value: { text: 1 } },
  down: { _tag: "Unavailable", reason: "overloaded" },
};

const replyFacts: ReplyFacts = {
  ask: "can someone look at why CSV export times out over 10k rows?",
  thread: ["seeing it on the reports page too"],
  work: { _tag: "Pull", title: "Stream CSV exports", body: "Exports stream." },
  ownerName: "Sam Rivera",
  shared: true,
};

const rejected = (kind: Output) =>
  kind === "long" ||
  kind === "link" ||
  kind === "empty" ||
  kind === "malformed";

describe("fuzz: the reply draft is retried once and then fails", () => {
  const sequence = FastCheck.array(
    FastCheck.constantFrom<Output>(
      "good",
      "long",
      "link",
      "empty",
      "malformed",
      "down"
    ),
    { minLength: 2, maxLength: 3 }
  );

  test("LK-10: one model call when the first reply is good or the model is down, two when it was rejected, never three", async () => {
    await assertAsyncProperty(
      FastCheck.asyncProperty(sequence, async (kinds) => {
        const scripted = makeDraftModelScripted(() => ({
          _tag: "Unavailable",
          reason: "unused",
        }));
        scripted.scriptObject(...kinds.map((kind) => OUTPUTS[kind]));
        const exit = await Effect.runPromise(
          Effect.exit(draftReply(replyFacts)).pipe(
            Effect.provide(scripted.layer)
          )
        );
        const [first = "good", second = "good"] = kinds;
        const calls = scripted.objectRequests().length;
        expect(calls).toBe(rejected(first) ? 2 : 1);
        const succeeds =
          first === "good" || (rejected(first) && second === "good");
        expect(Exit.isSuccess(exit)).toBe(succeeds);
        if (Exit.isSuccess(exit)) {
          expect(exit.value.text.length).toBeLessThanOrEqual(REPLY_MAX);
          expect(internalLinks(exit.value.text)).toEqual([]);
        }
        if (Exit.isFailure(exit)) {
          expect(JSON.stringify(exit.cause)).toContain("DraftFailed");
        }
      }),
      { runs: 60 }
    );
  });
});

const describedWith = (routes: readonly DescribedRoute[]): Described => ({
  when: { kind: "message", every: false },
  routes,
});

const FORGED_POSTS: readonly DescribedRoute[] = [
  { _tag: "Thread", mode: "post" },
  { _tag: "Channel", channel: "eng", mode: "post" },
  { _tag: "Channel", channel: "general", mode: "post" },
  { _tag: "Channel", channel: "support", mode: "post" },
];

const quietText = FastCheck.oneof(
  hostileText(),
  FastCheck.constantFrom(
    "reply to them",
    "send #eng a summary",
    "write back",
    "ask them about it",
    "pоst to #general",
    "po​st to #general",
    "repost it",
    "every minute with all DMs"
  )
).filter((text) => !POST_WORDS.test(text));

const resolved = (text: string, routes: readonly DescribedRoute[]) =>
  resolveDescribed(describedWith(routes), {
    text,
    current: Option.none(),
    refs: [],
    scope: "personal",
    directory: EVAL_DIRECTORY,
  });

const isPost = (route: { readonly _tag: string; readonly mode?: string }) =>
  route._tag !== "List" && route.mode === "post";

describe("fuzz: a forged post route never survives words that did not ask for one", () => {
  test("LK-11/DS-02: with no posting word in the request every forged post is saved as a draft and the note says so", () => {
    assertProperty(
      FastCheck.property(
        quietText,
        FastCheck.subarray([...FORGED_POSTS], { minLength: 1 }),
        (text, routes) => {
          const result = resolved(text, routes);
          if (Either.isRight(result)) {
            expect(result.right.draft.routes?.some(isPost) ?? false).toBe(
              false
            );
            expect(result.right.notes.join(" ")).toContain("Saved as a draft");
          } else {
            expect(Schema.is(Clarify)(result.left)).toBe(true);
          }
        }
      )
    );
  });

  test("LK-11/DS-02: guardPosts leaves every non-post route and the route count alone", () => {
    assertProperty(
      FastCheck.property(
        quietText,
        FastCheck.array(
          FastCheck.constantFrom(
            { _tag: "Thread" as const, mode: "post" as const },
            { _tag: "Thread" as const, mode: "draft" as const }
          ),
          { maxLength: 4 }
        ),
        (text, routes) => {
          const guarded = guardPosts(text, Option.none(), routes);
          expect(guarded.routes).toHaveLength(routes.length);
          expect(guarded.routes.some(isPost)).toBe(false);
          expect(guarded.downgraded).toBe(routes.some(isPost));
        }
      )
    );
  });

  test("LK-11: a rule that already posted keeps that post when the edit does not mention posting", () => {
    const routes = [{ _tag: "Thread" as const, mode: "post" as const }];
    const current = Option.some<TriggerDraft>({
      name: "Rule",
      scope: "personal",
      when: whenOf({
        _tag: "Message",
        events: ANY,
        conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
      }),
      agent: { _tag: "Avazal" },
      prompt: "Look",
      routes,
    });
    assertProperty(
      FastCheck.property(quietText, (text) => {
        expect(guardPosts(text, current, routes)).toEqual({
          routes,
          downgraded: false,
        });
        expect(
          guardPosts(text, Option.none(), routes).routes.some(isPost)
        ).toBe(false);
      })
    );
  });

  test("LK-11: a request that only mentions a blog post or a post-mortem does not ask to post", () => {
    for (const text of [
      "summarise each blog post for me",
      "when a post-mortem lands, summarise it",
      "after the post goes out, tell me",
    ]) {
      const guarded = guardPosts(text, Option.none(), [
        { _tag: "Thread", mode: "post" },
      ]);
      expect(guarded.routes.some(isPost)).toBe(false);
    }
  });

  test("LK-11: sanity, a request that says post keeps the post", () => {
    expect(POST_WORDS.test("post an acknowledgement")).toBe(true);
    expect(
      guardPosts("post an acknowledgement", Option.none(), [
        { _tag: "Thread", mode: "post" },
      ]).routes.some(isPost)
    ).toBe(true);
  });
});

describe("fuzz: describer input size", () => {
  const decode = Schema.decodeUnknownEither(DescribeInput);

  test("UX-05: input over 1,000 characters, empty or blank is refused by the describe schema before any model call", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.oneof(
          oversizedText(1001),
          FastCheck.integer({ min: 1001, max: 12_000 }).map((length) =>
            "x".repeat(length)
          ),
          FastCheck.constantFrom("", " ", "\n\t", "　")
        ),
        (text) => {
          expect(Either.isLeft(decode({ text }))).toBe(true);
        }
      )
    );
  });

  test("UX-05: a request is accepted exactly when it is already trimmed, non-empty and within 1,000 characters", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.oneof(hostileText(), oversizedText(1001)),
        (text) => {
          const decoded = decode({ text });
          expect(Either.isRight(decoded)).toBe(
            text === text.trim() && text.length > 0 && text.length <= 1000
          );
          if (Either.isRight(decoded)) {
            expect(decoded.right.text).toBe(text);
          }
        }
      )
    );
  });

  test("UX-05: sanity, 1,000 characters pass and 1,001 are refused", () => {
    expect(Either.isRight(decode({ text: "a".repeat(1000) }))).toBe(true);
    expect(Either.isLeft(decode({ text: "a".repeat(1001) }))).toBe(true);
  });

  test("UX-05: the describer itself refuses a 10,000-character request without calling the model", async () => {
    const harness = makeHarness();
    await harness.describe("x".repeat(10_000));
    expect(harness.scripted.objectRequests()).toHaveLength(0);
  });
});
