import {
  flagParam,
  jsonParam,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import { searchMessages } from "../messages/search";
import { presenceOf, type SlackUserJson } from "../workspace/workspace-state";
import { type MethodFamily, userMethod } from "./method";

const PROFILE_KEYS = [
  "real_name",
  "display_name",
  "title",
  "pronouns",
  "status_text",
  "status_emoji",
  "status_expiration",
] as const;

const profilePatch = (raw: unknown): Readonly<Record<string, unknown>> => {
  if (typeof raw !== "object" || raw === null) {
    throw new SlackError({ code: "invalid_profile" });
  }
  return Object.fromEntries(
    Object.entries(raw).filter(([key]) =>
      PROFILE_KEYS.some((allowed) => allowed === key)
    )
  );
};

const profileOf = (user: SlackUserJson): Readonly<Record<string, unknown>> => {
  const profile = user.profile;
  return typeof profile === "object" && profile !== null
    ? Object.fromEntries(Object.entries(profile))
    : {};
};

export const peopleMethods: MethodFamily = {
  "users.profile.set": userMethod(({ state, params }, caller) => {
    const user = state.workspace.users.get(caller.userId);
    if (user === undefined) {
      throw new SlackError({ code: "user_not_found" });
    }
    const patch = profilePatch(jsonParam(params, "profile"));
    const profile = { ...profileOf(user), ...patch };
    const realName =
      typeof patch.real_name === "string" ? patch.real_name : user.real_name;
    state.workspace.users.set(user.id, {
      ...user,
      real_name: realName,
      profile,
    });
    return { profile };
  }),
  "users.setPresence": userMethod(({ state, params }, caller) => {
    const presence = requiredParam(params, "presence");
    if (presence !== "auto" && presence !== "away") {
      throw new SlackError({ code: "invalid_presence" });
    }
    presenceOf(state.workspace, caller.userId).away = presence === "away";
    return {};
  }),
  "dnd.info": userMethod(({ state, now }, caller) => {
    const { schedule, snoozeUntil } = presenceOf(
      state.workspace,
      caller.userId
    );
    const seconds = Math.floor(now / 1000);
    const snoozing = snoozeUntil !== undefined && snoozeUntil > seconds;
    return {
      dnd_enabled: schedule !== undefined,
      ...(schedule === undefined
        ? {}
        : { next_dnd_start_ts: schedule.start, next_dnd_end_ts: schedule.end }),
      snooze_enabled: snoozing,
      ...(snoozing
        ? {
            snooze_endtime: snoozeUntil,
            snooze_remaining: snoozeUntil - seconds,
          }
        : {}),
    };
  }),
  "dnd.setSnooze": userMethod(({ state, params, now }, caller) => {
    const minutes = Number(requiredParam(params, "num_minutes"));
    const until = Math.floor(now / 1000) + minutes * 60;
    presenceOf(state.workspace, caller.userId).snoozeUntil = until;
    return { snooze_enabled: true, snooze_endtime: until };
  }),
  "dnd.endSnooze": userMethod(({ state, now }, caller) => {
    const presence = presenceOf(state.workspace, caller.userId);
    if (
      presence.snoozeUntil === undefined ||
      presence.snoozeUntil * 1000 <= now
    ) {
      throw new SlackError({ code: "snooze_end_failed" });
    }
    presence.snoozeUntil = undefined;
    return { dnd_enabled: true, snooze_enabled: false };
  }),
  "dnd.endDnd": userMethod(({ state, now }, caller) => {
    const presence = presenceOf(state.workspace, caller.userId);
    const seconds = Math.floor(now / 1000);
    const schedule = presence.schedule;
    if (
      schedule === undefined ||
      seconds < schedule.start ||
      seconds >= schedule.end
    ) {
      throw new SlackError({ code: "not_in_dnd" });
    }
    presence.schedule = undefined;
    return {};
  }),
  "usergroups.list": userMethod(({ state, params }) => ({
    usergroups: [...state.workspace.usergroups.values()].map((group) => ({
      id: group.id,
      team_id: state.workspace.team.id,
      handle: group.handle,
      name: group.name,
      description: group.description,
      date_delete: 0,
      ...(flagParam(params, "include_users") ? { users: group.users } : {}),
      user_count: group.users.length,
    })),
  })),
  "search.messages": userMethod(({ state, params }, caller) =>
    searchMessages(
      state.workspace,
      caller.userId,
      textParam(params, "query") ?? "",
      {
        count: textParam(params, "count"),
        page: textParam(params, "page"),
      }
    )
  ),
};
