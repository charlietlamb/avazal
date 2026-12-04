import { Context, Effect, Layer, Option } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { SlackApi } from "../api/slack-api";
import { viewsPublish } from "../api/slack-methods";
import { SlackInstalls } from "../store/slack-installs";
import { SlackTargetsStore } from "../store/slack-targets-store";
import { mayChoose, SlackActors } from "../targets/choice";
import { homeView } from "./home-view";

export class HomePublisher extends Context.Tag("@avazal/ledger/HomePublisher")<
  HomePublisher,
  {
    readonly publish: (
      orgId: string,
      sourceId: string,
      slackUserId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly publishAll: (
      orgId: string,
      sourceId: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly opened: (
      orgId: string,
      sourceId: string,
      slackUserId: string
    ) => Effect.Effect<void, StoreUnavailable>;
  }
>() {}

export const HomePublisherLive = Layer.effect(
  HomePublisher,
  Effect.gen(function* () {
    const api = yield* SlackApi;
    const installs = yield* SlackInstalls;
    const targets = yield* SlackTargetsStore;
    const actors = yield* SlackActors;

    const publish = (orgId: string, sourceId: string, slackUserId: string) =>
      Effect.gen(function* () {
        const install = yield* installs.read(orgId, sourceId);
        const token = yield* installs.token(orgId, sourceId);
        if (Option.isNone(install) || Option.isNone(token)) {
          return;
        }
        const rows = yield* targets.list(orgId, sourceId);
        const actor = yield* actors.fromSlack(
          orgId,
          install.value.team_id,
          slackUserId
        );
        const canChoose =
          Option.isSome(actor) &&
          mayChoose(install.value.members_may_choose, actor.value);
        yield* viewsPublish(
          sourceId,
          token.value,
          slackUserId,
          homeView(rows, canChoose)
        ).pipe(
          Effect.provideService(SlackApi, api),
          Effect.catchAll((failure) =>
            Effect.logWarning("home view not published").pipe(
              Effect.annotateLogs({ code: String(failure._tag) })
            )
          )
        );
      }).pipe(
        Effect.annotateLogs({ sourceId }),
        Effect.withSpan("HomePublisher.publish")
      );

    return HomePublisher.of({
      publish,
      publishAll: (orgId, sourceId) =>
        targets.homeUsers(orgId, sourceId).pipe(
          Effect.flatMap((users) =>
            Effect.forEach(users, (user) => publish(orgId, sourceId, user), {
              discard: true,
            })
          ),
          Effect.withSpan("HomePublisher.publishAll")
        ),
      opened: (orgId, sourceId, slackUserId) =>
        Effect.zipRight(
          targets.touchHome(orgId, sourceId, slackUserId),
          publish(orgId, sourceId, slackUserId)
        ).pipe(Effect.withSpan("HomePublisher.opened")),
    });
  })
);
