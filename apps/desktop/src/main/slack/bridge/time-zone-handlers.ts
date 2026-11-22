import { sameOffset } from "@avazal/schema/time/zoned-time";
import { Clock, Effect, Schema } from "effect";
import { SlackWeb } from "../transport/web-api";
import { callSlack } from "./call-slack";
import { Acknowledged, confirmed } from "./confirm";
import type { SlackHandlers } from "./slack-handler";

const UserZone = Schema.Struct({ user: Schema.Struct({ tz: Schema.String }) });
const ZonePrefs = Schema.Struct({
  prefs: Schema.Struct({
    set_tz_automatically: Schema.optionalWith(Schema.Boolean, {
      default: () => false,
    }),
  }),
});

const readTimeZone = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const { user_id } = yield* web.identity(teamId);
    const [{ user }, { prefs }] = yield* Effect.all([
      web.call(teamId, "users.info", { user: user_id }, UserZone),
      web.call(
        teamId,
        "users.prefs.get",
        { prefs: "set_tz_automatically" },
        ZonePrefs
      ),
    ]);
    return { automatic: prefs.set_tz_automatically, timeZone: user.tz };
  });

const setPref = (teamId: string, name: string, value: string) =>
  callSlack(teamId, "users.prefs.set", { name, value }, Acknowledged);

export const timeZoneHandlers: SlackHandlers<"ReadTimeZone" | "SetTimeZone"> = {
  ReadTimeZone: {
    resync: false,
    run: (teamId) => readTimeZone(teamId),
  },
  SetTimeZone: {
    resync: true,
    run: (teamId, { automatic, timeZone }) =>
      Effect.gen(function* () {
        yield* setPref(teamId, "set_tz_automatically", String(automatic));
        yield* setPref(teamId, "tz", timeZone);
        const saved = yield* readTimeZone(teamId);
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* confirmed(
          saved.automatic === automatic &&
            sameOffset(saved.timeZone, timeZone, now)
        );
        return saved;
      }),
  },
};
