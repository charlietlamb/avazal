import { expect, test } from "bun:test";
import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { findMentions, textFields } from "../../../../src/links/mentions";
import { threadRootOf } from "../../../../src/links/structural";
import { subjectKind } from "../../../../src/links/subject-kind";
import { tokens } from "../../../../src/links/text-tokens";
import { worldOf } from "../../corpus";
import { regressionCandidates } from "../../regression-candidates";
import { makeScenarioCorpus } from "./scenarios";

const scopes = [
  "prior-thread-parent",
  "prior-channel-root",
  "prior-author-posts",
] as const;
const mentions = (input: LinkInput) =>
  findMentions(textFields(input.title, input.text, input.data), false);

for (const split of ["dev", "test"] as const) {
  const world = worldOf(makeScenarioCorpus(split));
  const { set, inputs, truth } = world;

  for (const scope of scopes) {
    test(`${split} ${scope} needs earlier context for its latest ambiguous message`, () => {
      const links = truth.links.filter(({ evidence }) => evidence === scope);
      expect(links).toHaveLength(1);
      const [label] = links;
      const focus = inputs.find(
        ({ subject }) => subject === label?.fromSubject
      );
      const target = inputs.find(({ subject }) => subject === label?.to);
      if (!(label && focus && target)) {
        throw new Error("Missing conversational source, target, or label");
      }
      const channel = focus.data?.channelId;
      const messages = inputs.filter(
        ({ subject, organizationId }) =>
          subjectKind(subject) === "message" &&
          organizationId === focus.organizationId
      );
      const earlier = messages.filter(
        ({ occurredAt }) => occurredAt < focus.occurredAt
      );
      const sameWork = (message: LinkInput) =>
        truth.sameItem(message.subject, target.subject);
      const context = earlier.filter(sameWork);
      const latestInThread = messages
        .filter((message) => threadRootOf(message) === label.source)
        .at(-1);
      expect(label.rel).toBe("discusses");
      expect(
        set.events.find(({ input }) => input.subject === focus.subject)?.input
          .idempotencyKey
      ).toBe(label.from);
      expect(subjectKind(target.subject)).toBe("pr");
      expect(
        messages.filter(({ data }) => data?.benchContextOnly !== true)
      ).toEqual([focus]);
      expect(label.source).toBe(threadRootOf(focus));
      expect(latestInThread?.subject).toBe(focus.subject);
      expect(truth.items.get(label.workItem)?.category).toBe(scope);
      expect(target.occurredAt < focus.occurredAt).toBe(true);
      expect(typeof channel).toBe("string");
      expect(focus.actor).toBeDefined();
      expect(focus.refs).toEqual([]);
      expect(mentions(focus)).toEqual([]);
      const targetTerms = new Set(tokens(target.title));
      expect(
        tokens(focus.text ?? "").some((token) => targetTerms.has(token))
      ).toBe(false);
      expect(messages.some((message) => !sameWork(message))).toBe(
        scope !== "prior-thread-parent"
      );

      if (scope === "prior-thread-parent") {
        const parent = context.find(({ subject }) => subject === label.source);
        if (!parent) {
          throw new Error("Missing earlier parent");
        }
        expect(parent.data?.channelId).toBe(channel);
        expect(focus.data?.threadTs).toBe(parent.data?.ts);
        expect(
          context.some(
            (message) =>
              message.subject !== parent.subject &&
              threadRootOf(message) === label.source
          )
        ).toBe(true);
        expect(
          messages.filter((message) => mentions(message).length > 0)
        ).toEqual([parent]);
        expect(mentions(parent).map(({ target: anchor }) => anchor)).toEqual([
          target.subject,
        ]);
      } else if (scope === "prior-channel-root") {
        expect(context).toHaveLength(1);
        expect(context[0]?.data?.channelId).toBe(channel);
        expect(context[0]?.data?.threadTs).toBeUndefined();
        expect(context[0]?.actor).not.toBe(focus.actor);
        expect(label.source).toBe(focus.subject);
      } else {
        expect(context).toHaveLength(2);
        expect(label.source).toBe(focus.subject);
        expect(new Set(context.map(({ data }) => data?.channelId)).size).toBe(
          2
        );
        for (const message of context) {
          expect(message.actor).toBe(focus.actor);
          expect(message.data?.channelId).not.toBe(channel);
          expect(
            Date.parse(focus.occurredAt) - Date.parse(message.occurredAt)
          ).toBeLessThan(10 * 60_000);
        }
        expect(
          earlier.some(
            (message) => message.actor !== focus.actor && !sameWork(message)
          )
        ).toBe(true);
      }

      if (scope !== "prior-thread-parent") {
        expect(messages.flatMap(mentions)).toEqual([]);
        expect(
          inputs.some(
            (input) =>
              input.subject === target.subject &&
              input.type === "github.pull_request.merged" &&
              input.occurredAt < focus.occurredAt
          )
        ).toBe(true);
      }
    });
  }

  test(`${split} shortlists conversational PRs without embeddings or a judge`, async () => {
    const groups = await Effect.runPromise(
      regressionCandidates(world, { semantic: false })
    );
    for (const label of truth.links.filter(({ evidence }) =>
      scopes.some((scope) => scope === evidence)
    )) {
      const group = groups.find(
        ({ source, kind }) => source.subject === label.source && kind === "pr"
      );
      expect(group?.candidates.map(({ target }) => target.subject)).toContain(
        label.to
      );
    }
  });

  test(`${split} keeps most original scenarios identifier-free`, () => {
    const original = Map.groupBy(
      set.workItems.filter(({ category }) => !category.startsWith("prior-")),
      ({ category }) => category
    );
    const identifierFree = [...original.values()].filter(([item]) =>
      inputs
        .filter(({ organizationId }) => organizationId === item?.orgId)
        .every((input) => mentions(input).length === 0)
    );
    expect(identifierFree.length).toBeGreaterThan(original.size / 2);
  });
}
