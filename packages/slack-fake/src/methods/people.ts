import {
  flagParam,
  jsonParam,
  requiredParam,
  SlackError,
  textParam,
} from "../params";
import {
  isPublic,
  presenceOf,
  type SlackMessageJson,
  type SlackUserJson,
} from "../workspace-state";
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
    throw new SlackError("invalid_profile");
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

const searchable = (message: SlackMessageJson, needle: string) =>
  message.subtype === undefined && message.text.toLowerCase().includes(needle);

export const peopleMethods: MethodFamily = {
  "users.profile.set": userMethod(({ state, params }, caller) => {
    const user = state.workspace.users.get(caller.userId);
    if (user === undefined) {
      throw new SlackError("user_not_found");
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
      throw new SlackError("invalid_presence");
    }
    presenceOf(state.workspace, caller.userId).away = presence === "away";
    return {};
  }),
  "dnd.setSnooze": userMethod(({ state, params, now }, caller) => {
    const minutes = Number(requiredParam(params, "num_minutes"));
    const until = Math.floor(now / 1000) + minutes * 60;
    presenceOf(state.workspace, caller.userId).snoozeUntil = until;
    return { snooze_enabled: true, snooze_endtime: until };
  }),
  "dnd.endSnooze": userMethod(({ state }, caller) => {
    const presence = presenceOf(state.workspace, caller.userId);
    if (presence.snoozeUntil === undefined) {
      throw new SlackError("snooze_not_active");
    }
    presence.snoozeUntil = undefined;
    return { dnd_enabled: true, snooze_enabled: false };
  }),
  "dnd.info": userMethod(({ state, params }, caller) => {
    const userId = textParam(params, "user") ?? caller.userId;
    const until = presenceOf(state.workspace, userId).snoozeUntil;
    return {
      dnd_enabled: true,
      snooze_enabled: until !== undefined,
      ...(until === undefined ? {} : { snooze_endtime: until }),
    };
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
  "search.messages": userMethod(({ state, params }, caller) => {
    const query = requiredParam(params, "query");
    const terms = query
      .split(" ")
      .filter((term) => term !== "" && !term.includes(":"));
    const needle = terms.join(" ").toLowerCase();
    const count = Number(textParam(params, "count") ?? 20);
    const matches = [...state.workspace.conversations.values()]
      .filter(
        (conversation) =>
          isPublic(conversation) || conversation.members.has(caller.userId)
      )
      .flatMap((conversation) =>
        [conversation.messages, ...conversation.replies.values()]
          .flat()
          .filter((message) => searchable(message, needle))
          .map((message) => ({
            type: "message",
            ts: message.ts,
            text: message.text,
            ...(message.user === undefined ? {} : { user: message.user }),
            channel: { id: conversation.id, name: conversation.name },
            permalink: `https://${state.workspace.team.domain}.slack.com/archives/${conversation.id}/p${message.ts.replace(".", "")}${
              message.thread_ts !== undefined &&
              message.thread_ts !== message.ts
                ? `?thread_ts=${message.thread_ts}&cid=${conversation.id}`
                : ""
            }`,
          }))
      )
      .toSorted((left, right) => right.ts.localeCompare(left.ts));
    return {
      query,
      messages: {
        total: matches.length,
        matches: matches.slice(0, count),
        paging: { count, total: matches.length, page: 1, pages: 1 },
      },
    };
  }),
};
