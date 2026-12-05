import { Context, Effect, Layer, Option, Schema } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { SlackApi } from "../api/slack-api";
import { viewsOpen } from "../api/slack-methods";
import type { InstallRoute } from "../store/install-repository";
import { SlackInstalls } from "../store/slack-installs";
import { SlackTargetsStore } from "../store/slack-targets-store";
import {
  DEFAULT_BACKFILL_DAYS,
  mayChoose,
  SlackActors,
} from "../targets/choice";
import { SlackTargets } from "../targets/slack-targets";
import {
  CHOOSE_ACTION,
  CHOOSE_BLOCK,
  CHOOSE_CALLBACK,
  CHOOSE_ELEMENT,
  chooseModal,
  readOnlyModal,
  recordedOf,
} from "./home-view";

const nullable = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.optionalWith(schema, { nullable: true });

const Party = Schema.Struct({ id: Schema.String });

const Common = {
  api_app_id: Schema.String,
  team: nullable(Party),
  enterprise: nullable(Party),
  user: Party,
};

const BlockActions = Schema.Struct({
  type: Schema.Literal("block_actions"),
  ...Common,
  trigger_id: Schema.String,
  actions: Schema.Array(Schema.Struct({ action_id: Schema.String })),
});

const ViewSubmission = Schema.Struct({
  type: Schema.Literal("view_submission"),
  ...Common,
  view: Schema.Struct({
    callback_id: Schema.String,
    state: Schema.Struct({
      values: Schema.Record({
        key: Schema.String,
        value: Schema.Record({
          key: Schema.String,
          value: Schema.Struct({
            selected_conversations: nullable(Schema.Array(Schema.String)),
          }),
        }),
      }),
    }),
  }),
});

export const Interaction = Schema.Union(BlockActions, ViewSubmission);
export type Interaction = typeof Interaction.Type;

const FormPayload = Schema.parseJson(Interaction);
export const decodeInteraction = (body: string) =>
  Option.fromNullable(new URLSearchParams(body).get("payload")).pipe(
    Option.flatMap(Schema.decodeUnknownOption(FormPayload))
  );

export class SlackInteractions extends Context.Tag(
  "@avazal/ledger/SlackInteractions"
)<
  SlackInteractions,
  {
    readonly handle: (
      route: InstallRoute,
      interaction: Interaction
    ) => Effect.Effect<void, StoreUnavailable>;
  }
>() {}

export const SlackInteractionsLive = Layer.effect(
  SlackInteractions,
  Effect.gen(function* () {
    const api = yield* SlackApi;
    const installs = yield* SlackInstalls;
    const store = yield* SlackTargetsStore;
    const targets = yield* SlackTargets;
    const actors = yield* SlackActors;

    const openModal = (
      route: InstallRoute,
      triggerId: string,
      userId: string
    ) =>
      Effect.gen(function* () {
        const token = yield* installs.token(route.org_id, route.source_id);
        const install = yield* installs.read(route.org_id, route.source_id);
        if (Option.isNone(token) || Option.isNone(install)) {
          return;
        }
        const actor = yield* actors.fromSlack(
          route.org_id,
          route.source_id,
          userId
        );
        const canChoose =
          Option.isSome(actor) &&
          mayChoose(install.value.members_may_choose, actor.value);
        const recorded = recordedOf(
          yield* store.list(route.org_id, route.source_id)
        ).map((row) => row.target);
        yield* viewsOpen(
          route.source_id,
          token.value,
          triggerId,
          canChoose ? chooseModal(recorded) : readOnlyModal
        ).pipe(Effect.provideService(SlackApi, api));
      });

    const submit = (
      route: InstallRoute,
      userId: string,
      selected: ReadonlySet<string>
    ) =>
      Effect.gen(function* () {
        const actor = yield* actors.fromSlack(
          route.org_id,
          route.source_id,
          userId
        );
        if (Option.isNone(actor)) {
          return;
        }
        const recorded = new Set(
          recordedOf(yield* store.list(route.org_id, route.source_id)).map(
            (row) => row.target
          )
        );
        yield* Effect.forEach(
          [...selected].filter((channel) => !recorded.has(channel)),
          (channel) =>
            targets.choose(route.org_id, route.source_id, actor.value, {
              channel,
              backfillDays: DEFAULT_BACKFILL_DAYS,
            })
        );
        yield* Effect.forEach(
          [...recorded].filter((channel) => !selected.has(channel)),
          (channel) =>
            targets.deselect(
              route.org_id,
              route.source_id,
              actor.value,
              channel
            )
        );
      });

    return SlackInteractions.of({
      handle: (route, interaction) =>
        Effect.gen(function* () {
          if (interaction.type === "block_actions") {
            const wanted = interaction.actions.some(
              (action) => action.action_id === CHOOSE_ACTION
            );
            return yield* wanted
              ? openModal(route, interaction.trigger_id, interaction.user.id)
              : Effect.void;
          }
          if (interaction.view.callback_id !== CHOOSE_CALLBACK) {
            return;
          }
          const chosen =
            interaction.view.state.values[CHOOSE_BLOCK]?.[CHOOSE_ELEMENT]
              ?.selected_conversations ?? [];
          yield* submit(route, interaction.user.id, new Set(chosen));
        }).pipe(
          Effect.catchTags({
            ChooseForbidden: () => Effect.void,
            NotChoosable: () => Effect.void,
            InstallMissing: () => Effect.void,
            SlackApiError: () => Effect.void,
            SlackUnreachable: () => Effect.void,
          }),
          Effect.annotateLogs({ sourceId: route.source_id }),
          Effect.withSpan("SlackInteractions.handle")
        ),
    });
  })
);
