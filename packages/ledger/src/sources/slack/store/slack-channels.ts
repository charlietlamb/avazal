import { Clock, Context, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { StoreUnavailable } from "../../../schema/errors";
import {
  type ChannelRow,
  readChannel,
  renameChannel,
  stampChecked,
  type Transition,
  transitionChannel,
} from "./channel-repository";

export interface ChannelState {
  readonly generation: number;
  readonly id: string;
  readonly name: string;
  readonly pauseReason: string | undefined;
  readonly state: string;
  readonly teamId: string;
  readonly topic: string;
}

export class SlackChannels extends Context.Tag("@avazal/ledger/SlackChannels")<
  SlackChannels,
  {
    readonly read: (
      orgId: string,
      sourceId: string,
      channelId: string
    ) => Effect.Effect<Option.Option<ChannelState>, StoreUnavailable>;
    readonly rename: (
      orgId: string,
      sourceId: string,
      channelId: string,
      name: string
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly transition: (
      orgId: string,
      sourceId: string,
      channelId: string,
      transition: Transition
    ) => Effect.Effect<boolean, StoreUnavailable>;
    readonly stamp: (
      orgId: string,
      sourceId: string,
      channelId: string
    ) => Effect.Effect<void, StoreUnavailable>;
  }
>() {}

const stateOf = (row: ChannelRow): ChannelState => ({
  id: row.id,
  state: row.state,
  generation: row.generation,
  teamId: row.team_id ?? "",
  name: row.name ?? "",
  topic: row.topic ?? "",
  pauseReason: row.pause_reason ?? undefined,
});

export const SlackChannelsLive = Layer.effect(
  SlackChannels,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    return SlackChannels.of({
      read: (orgId, sourceId, channelId) =>
        readChannel(db, orgId, sourceId, channelId).pipe(
          Effect.map(Option.map(stateOf)),
          Effect.withSpan("SlackChannels.read")
        ),
      rename: (orgId, sourceId, channelId, name) =>
        renameChannel(db, orgId, sourceId, channelId, name).pipe(
          Effect.asVoid,
          Effect.withSpan("SlackChannels.rename")
        ),
      transition: (orgId, sourceId, channelId, transition) =>
        transitionChannel(db, orgId, sourceId, channelId, transition).pipe(
          Effect.withSpan("SlackChannels.transition")
        ),
      stamp: (orgId, sourceId, channelId) =>
        Effect.flatMap(Clock.currentTimeMillis, (millis) =>
          stampChecked(db, orgId, sourceId, channelId, new Date(millis))
        ).pipe(Effect.asVoid, Effect.withSpan("SlackChannels.stamp")),
    });
  })
);
