import { Jev } from "@avazal/jev/jev";
import { makeJev } from "@avazal/jev/jev-live";
import { JevMeter, meteredAsk } from "@avazal/jev/jev-meter";
import { FetchHttpClient } from "@effect/platform";
import { Clock, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { LedgerJevConfig } from "../../links/judge/link-judge-live";
import { NoteUnread } from "../../schema/errors";
import type { PersonId } from "../../schema/ids";
import type { StoredInboxSettings } from "../../schema/inbox-settings";
import { canDm } from "../../sources/slack/store/connection-repository";
import { makeStoreMethods } from "../../store/store-methods";
import { InboxSettingsStore } from "../inbox-settings";
import { NOTE_QUESTIONS, picksOf } from "../note-picks";
import type { NotePicks } from "../sensitivity";
import {
  DEFAULT_SETTINGS,
  readSettings,
  writeSettings,
} from "./settings-repository";

const unread = (hint: string) => new NoteUnread({ hint });

export const InboxSettingsStoreLive = Layer.effect(
  InboxSettingsStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const meter = yield* JevMeter;
    const jev = yield* Effect.serviceOption(Jev);
    const { asViewer } = yield* makeStoreMethods("InboxSettingsStore");

    const read = (orgId: string, note: string) =>
      Option.match(jev, {
        onNone: () =>
          Effect.fail(unread("The judge is off, so notes can't be read")),
        onSome: (found) =>
          meteredAsk(found, meter)(
            { account: orgId, meter: "asks" },
            NOTE_QUESTIONS,
            { note }
          ).pipe(
            Effect.map(({ answers }) => picksOf(answers)),
            Effect.mapError(() => unread("Couldn't read the note, try again"))
          ),
      });

    const picksFor = (
      orgId: string,
      note: string,
      saved: StoredInboxSettings
    ) => {
      if (note === saved.note) {
        return Effect.succeed(saved.picks);
      }
      return note === "" ? Effect.succeed<NotePicks>({}) : read(orgId, note);
    };

    const withSlack = (
      orgId: string,
      person: PersonId,
      settings: StoredInboxSettings
    ) =>
      Effect.map(canDm(db, orgId, person), (slackConnected) => ({
        ...settings,
        slackConnected,
      }));

    const nobody = { ...DEFAULT_SETTINGS, slackConnected: false };

    return InboxSettingsStore.of({
      get: asViewer("get", ({ orgId, person }) =>
        person === undefined
          ? Effect.succeed(nobody)
          : Effect.flatMap(readSettings(db, orgId, person), (settings) =>
              withSlack(orgId, person, settings)
            )
      ),
      set: ({ slackDms, ...input }) =>
        asViewer("set", ({ orgId, person }) =>
          Effect.gen(function* () {
            if (person === undefined) {
              return { ...nobody, ...input };
            }
            const saved = yield* readSettings(db, orgId, person);
            const settings = {
              ...input,
              picks: yield* picksFor(orgId, input.note, saved),
              slackDms: slackDms ?? saved.slackDms,
            };
            const now = new Date(yield* Clock.currentTimeMillis);
            yield* writeSettings(db, orgId, person, settings, now);
            return yield* withSlack(orgId, person, settings);
          })
        ),
    });
  })
);

const ConfiguredJev = Layer.unwrapEffect(
  Effect.map(
    LedgerJevConfig,
    Option.match({
      onNone: () => Layer.empty,
      onSome: (config) =>
        Layer.effect(Jev, makeJev(config)).pipe(
          Layer.provide(FetchHttpClient.layer)
        ),
    })
  )
);

export const InboxSettingsLive = InboxSettingsStoreLive.pipe(
  Layer.provide(ConfiguredJev)
);
