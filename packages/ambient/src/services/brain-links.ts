import type { RelatedLink } from "@avazal/schema/ambient/api";
import type { Classification } from "@avazal/schema/ambient/classification";
import {
  type Link,
  type LinkId,
  LinkNotFound,
} from "@avazal/schema/ambient/links";
import type { Member } from "@avazal/schema/principal";
import {
  type ObjectRef,
  type RefKey,
  refKey,
} from "@avazal/schema/refs/object-ref";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import {
  decideLink,
  FUZZY_CHECKS,
  FUZZY_TYPES,
  FUZZY_WINDOW,
  type FuzzyCheck,
  type FuzzyPlace,
  fuzzyChecks,
  linkable,
  SHOWN_LINKS,
} from "../domain/links/decide";
import { explicitReferences } from "../domain/links/explicit";
import { messageObject } from "../domain/links/message-object";
import { IssueTeams } from "../ports/issue-teams";
import { SameThing } from "../ports/same-thing";
import { LabelStore } from "../repositories/label-store";
import { LinkStore, type NewLink } from "../repositories/link-store";

export interface Arrival extends FuzzyPlace {
  readonly label: Classification;
  readonly organizationId: string;
  readonly text: string;
  readonly threadId: string | null;
  readonly urls: readonly string[];
}

export interface BrainLinksShape {
  readonly add: (link: NewLink) => Effect.Effect<Link>;
  readonly connect: (arrival: Arrival) => Effect.Effect<readonly Link[]>;
  readonly related: (
    viewer: Member,
    refs: readonly ObjectRef[]
  ) => Effect.Effect<ReadonlyMap<RefKey, readonly RelatedLink[]>>;
  readonly unlink: (
    member: Member,
    id: LinkId
  ) => Effect.Effect<void, LinkNotFound>;
}

export class BrainLinks extends Context.Tag("@avazal/ambient/BrainLinks")<
  BrainLinks,
  BrainLinksShape
>() {}

const isLive = (link: Link) => link.undoneAt === undefined;

export const BrainLinksLive = Layer.effect(
  BrainLinks,
  Effect.gen(function* () {
    const store = yield* LinkStore;
    const labels = yield* LabelStore;
    const objects = yield* ObjectRefs;
    const teams = yield* Effect.serviceOption(IssueTeams);
    const same = yield* Effect.serviceOption(SameThing);
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const add = (link: NewLink) =>
      Effect.flatMap(now, (at) => store.add(link, at));

    const teamsOf = (organizationId: string) =>
      Option.match(teams, {
        onNone: () => Effect.succeed(null),
        onSome: (port) => Effect.map(port.of(organizationId), Option.getOrNull),
      });

    const fuzzy = (arrival: Arrival, { kind, threadId }: FuzzyCheck) =>
      Option.match(same, {
        onNone: () => Effect.succeedNone,
        onSome: (port) =>
          Effect.gen(function* () {
            const { label, organizationId } = arrival;
            const since = new Date(
              (yield* Clock.currentTimeMillis) - Duration.toMillis(FUZZY_WINDOW)
            );
            const candidates = yield* labels.recent(
              organizationId,
              label.message,
              FUZZY_TYPES[kind],
              since,
              FUZZY_CHECKS,
              threadId
            );
            const answers = yield* Effect.forEach(candidates, (candidate) =>
              Effect.map(
                port.check(organizationId, label.message, candidate, kind),
                (answer) =>
                  Option.map(decideLink(answer), (confidence) => ({
                    candidate,
                    confidence,
                  }))
              )
            );
            return Option.fromNullable(
              answers
                .flatMap(Option.toArray)
                .toSorted((a, b) => b.confidence - a.confidence)[0]
            );
          }),
      });

    const connect = (arrival: Arrival) =>
      Effect.gen(function* () {
        const { label, organizationId } = arrival;
        if (!linkable(label)) {
          return [];
        }
        const from = messageObject(label.message, arrival.threadId);
        const references = explicitReferences({
          self: from,
          teams: yield* teamsOf(organizationId),
          text: arrival.text,
          urls: arrival.urls,
        });
        const explicit = yield* Effect.forEach(references, ({ basis, to }) =>
          add({ organizationId, from, to, kind: "about", basis, by: null })
        );
        const checks = fuzzyChecks(label, arrival);
        const matched = yield* Effect.forEach(checks, (check) =>
          Effect.flatMap(
            fuzzy(arrival, check),
            Option.match({
              onNone: () => Effect.succeed([]),
              onSome: ({ candidate, confidence }) =>
                Effect.map(
                  add({
                    organizationId,
                    from,
                    to: messageObject(candidate),
                    kind: check.kind,
                    basis: "model",
                    confidence,
                    by: null,
                  }),
                  (link) => [link]
                ),
            })
          )
        );
        return [...explicit, ...matched.flat()].filter(isLive);
      }).pipe(
        Effect.tap((links) =>
          Effect.logInfo("message connected").pipe(
            Effect.annotateLogs({ links: links.length })
          )
        ),
        Effect.catchAllCause((cause) =>
          Effect.logWarning("brain failed, no links written").pipe(
            Effect.annotateLogs({ cause: String(cause) }),
            Effect.as([])
          )
        ),
        Effect.withSpan("BrainLinks.connect"),
        Effect.annotateLogs({
          organizationId: arrival.organizationId,
          messageId: arrival.label.message.id,
        })
      );

    const related = (viewer: Member, refs: readonly ObjectRef[]) =>
      Effect.gen(function* () {
        const keys = new Set(refs.map(refKey));
        const live = (yield* store.touching(viewer.organizationId, [...keys]))
          .filter(isLive)
          .filter((link) => keys.has(refKey(link.from)));
        const seen = yield* objects.summaries(viewer, [
          ...refs,
          ...live.map(({ to }) => to),
        ]);
        const byKey = new Map<RefKey, RelatedLink[]>();
        for (const link of live) {
          const from = refKey(link.from);
          const target = seen.get(refKey(link.to));
          const shown = byKey.get(from) ?? [];
          if (
            target !== undefined &&
            seen.has(from) &&
            shown.length < SHOWN_LINKS
          ) {
            const { id, kind, basis, confidence } = link;
            byKey.set(from, [
              ...shown,
              { id, kind, basis, confidence, target },
            ]);
          }
        }
        return byKey as ReadonlyMap<RefKey, readonly RelatedLink[]>;
      }).pipe(Effect.withSpan("BrainLinks.related"));

    const unlink = Effect.fn("BrainLinks.unlink")(function* (
      member: Member,
      id: LinkId
    ) {
      const undone = yield* store.undo(
        member.organizationId,
        id,
        member.userId,
        yield* now
      );
      if (!undone) {
        return yield* new LinkNotFound({
          message: "No link with that id, or it was already removed.",
        });
      }
    });

    return BrainLinks.of({ add, connect, related, unlink });
  })
);
