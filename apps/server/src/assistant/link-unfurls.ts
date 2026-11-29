import {
  makeSharedPlaces,
  type SharedPlace,
} from "@avazal/access/repositories/shared-places";
import type { UnfurlLinks } from "@avazal/ambient/domain/jobs";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { SlackActors } from "@avazal/chat/repositories/accounts/slack-actors";
import { Rosters } from "@avazal/chat/repositories/members/rosters";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { SharedLink, UnfurlView } from "@avazal/schema/slack/links";
import {
  genericUnfurl,
  unfurlBlocks,
  unfurlView,
} from "@avazal/slack/render/unfurl";
import {
  Array as Arr,
  Context,
  Effect,
  Layer,
  Option,
  Order,
  Schedule,
} from "effect";
import { reachOf } from "../routes/shared/shared-access";
import { contentOf, targetOf } from "./unfurl-content";

const MAX_CONCURRENT_LINKS = 4;

const VIEW_RANK: Readonly<Record<UnfurlView, number>> = {
  full: 0,
  private_source: 1,
  generic: 2,
};

const RateLimitedRetries = Schedule.exponential("500 millis").pipe(
  Schedule.jittered,
  Schedule.intersect(Schedule.recurs(3))
);

export class LinkUnfurls extends Context.Tag("@avazal/server/LinkUnfurls")<
  LinkUnfurls,
  { readonly unfurl: (job: UnfurlLinks) => Effect.Effect<void> }
>() {}

export const LinkUnfurlsLive = Layer.effect(
  LinkUnfurls,
  Effect.gen(function* () {
    const places = yield* makeSharedPlaces;
    const surfaces = yield* SlackSurfaces;
    const actors = yield* SlackActors;
    const rosters = yield* Rosters;

    const posterSees = (place: SharedPlace, user: string) =>
      Effect.gen(function* () {
        const found = yield* actors.resolve(
          ExternalId.make(place.workspaceExternalId),
          ExternalId.make(user)
        );
        const actor = found.find(
          ({ workspaceId }) => workspaceId === place.workspaceId
        );
        return (
          actor !== undefined &&
          Option.isSome(reachOf(place, yield* places.seats(actor.userId)))
        );
      });

    const cardOf = (
      job: UnfurlLinks,
      posting: Option.Option<ConversationId>,
      link: SharedLink
    ) =>
      Effect.gen(function* () {
        const target = targetOf(link.url);
        const { user } = job.shared;
        if (Option.isNone(target) || Option.isNone(posting) || !user) {
          return genericUnfurl(link.url);
        }
        const place = (yield* places.places(target.value.fileId)).find(
          ({ organizationId, workspaceId }) =>
            organizationId === job.organizationId &&
            workspaceId === job.workspaceId
        );
        if (place === undefined || !(yield* posterSees(place, user))) {
          return genericUnfurl(link.url);
        }
        const snapshot = yield* rosters.rosters(
          job.organizationId,
          job.workspaceId,
          [posting.value, ...place.hosts.map(({ id }) => id)]
        );
        const best = Arr.head(
          Arr.sortBy(
            Order.mapInput(
              Order.number,
              ({ view }: { readonly view: UnfurlView }) => VIEW_RANK[view]
            )
          )(
            place.hosts.map((host) => ({
              host,
              view: unfurlView({
                posterId: user,
                posting: posting.value,
                source: host.id,
                rosters: snapshot,
              }),
            }))
          )
        );
        if (Option.isNone(best) || best.value.view === "generic") {
          return genericUnfurl(link.url);
        }
        const { rows, members } = yield* places.syncedRows(place);
        return Option.match(
          contentOf(target.value, place, best.value.host, rows, members),
          {
            onNone: () => genericUnfurl(link.url),
            onSome: (content) =>
              unfurlBlocks(
                {
                  url: link.url,
                  workspaceName: place.workspaceName,
                  content,
                  ...Option.match(place.sharerName, {
                    onNone: () => ({}),
                    onSome: (sharerName) => ({ sharerName }),
                  }),
                },
                best.value.view
              ),
          }
        );
      }).pipe(
        Effect.catchAllDefect((defect) =>
          Effect.logError("unfurl card failed", defect).pipe(
            Effect.as(genericUnfurl(link.url))
          )
        )
      );

    const unfurl = (job: UnfurlLinks) =>
      Effect.gen(function* () {
        const posting = yield* actors.conversation(
          job.workspaceId,
          ExternalId.make(job.shared.channel)
        );
        const cards = yield* Effect.forEach(
          job.shared.links,
          (link) =>
            Effect.map(
              cardOf(job, posting, link),
              (blocks) => [link.url, { blocks }] as const
            ),
          { concurrency: MAX_CONCURRENT_LINKS }
        );
        yield* surfaces
          .unfurl(job.workspaceId, job.shared, Object.fromEntries(cards))
          .pipe(
            Effect.retry({
              schedule: RateLimitedRetries,
              while: (error) => error._tag === "RateLimited",
            }),
            Effect.catchAll((error) =>
              Effect.logWarning("links not unfurled").pipe(
                Effect.annotateLogs({ reason: error._tag })
              )
            )
          );
      }).pipe(
        Effect.withSpan("LinkUnfurls.unfurl"),
        Effect.annotateLogs({ workspaceId: job.workspaceId })
      );

    return LinkUnfurls.of({ unfurl });
  })
);
