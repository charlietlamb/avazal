import type { ChatChange } from "@avazal/chat/domain/changes";
import type {
  MemberFields,
  MemberKind,
  MemberStatus,
} from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { SlackUser } from "../schemas/user";
import { nonEmpty, toId } from "./ids";
import { avatarImages, avatarUrl } from "./messages/avatar";
import { epochSecondsToDate } from "./ts";

const SYSTEM_MEMBERS: ReadonlySet<string> = new Set(["USLACKBOT", "USLACK"]);

const KIND_RULES: readonly [(user: SlackUser) => boolean, MemberKind][] = [
  [(user) => SYSTEM_MEMBERS.has(user.id), "system"],
  [(user) => user.is_bot === true, "bot"],
  [(user) => user.is_app_user === true, "app"],
];

const memberKind = (user: SlackUser): MemberKind =>
  KIND_RULES.find(([matches]) => matches(user))?.[1] ?? "person";

type Profile = SlackUser["profile"];

const status = (profile: Profile): MemberStatus | null => {
  const emoji = nonEmpty(profile.status_emoji);
  const text = profile.status_text ?? "";
  if (emoji === null && text === "") {
    return null;
  }
  const expiration = profile.status_expiration ?? 0;
  return {
    emoji,
    text,
    expiresAt: expiration > 0 ? epochSecondsToDate(expiration) : null,
  };
};

const fields = (profile: Profile): MemberFields["fields"] =>
  Object.values(profile.fields ?? {}).flatMap((field) => {
    const value = nonEmpty(field.alt) ?? nonEmpty(field.value);
    const label = nonEmpty(field.label);
    return value === null || label === null ? [] : [{ label, value }];
  });

const appIdOf = (profile: Profile) => {
  const appId = toId(profile.api_app_id);
  return appId === null ? {} : { appId };
};

const memberFields = (
  externalId: ExternalId,
  user: SlackUser
): MemberFields => {
  const profile = user.profile;
  return {
    externalId,
    orgExternalId: toId(user.team_id ?? profile.team),
    kind: memberKind(user),
    ...appIdOf(profile),
    name:
      nonEmpty(user.real_name) ??
      nonEmpty(profile.real_name) ??
      nonEmpty(user.name) ??
      externalId,
    displayName: nonEmpty(profile.display_name),
    title: nonEmpty(profile.title),
    email: nonEmpty(profile.email),
    avatarUrl: avatarUrl(profile),
    avatarImages: avatarImages(profile),
    timeZone: nonEmpty(user.tz),
    pronouns: nonEmpty(profile.pronouns),
    fields: fields(profile),
    status: status(profile),
    deleted: user.deleted ?? false,
    guest: user.is_restricted === true || user.is_ultra_restricted === true,
    admin: user.is_admin === true || user.is_owner === true,
  };
};

export const memberChanges = (user: SlackUser): readonly ChatChange[] => {
  const externalId = toId(user.id);
  return externalId === null
    ? []
    : [{ _tag: "MemberUpserted", member: memberFields(externalId, user) }];
};

const SLACK_SYSTEM: MemberFields = {
  externalId: ExternalId.make("USLACK"),
  orgExternalId: null,
  kind: "system",
  name: "Slack",
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
};

export const systemMemberChanges: readonly ChatChange[] = [
  { _tag: "MemberUpserted", member: SLACK_SYSTEM },
];

const FORMER_MEMBER_NAME = "Former member";

export const formerMemberChanges = (
  externalId: ExternalId
): readonly ChatChange[] => [
  {
    _tag: "MemberUpserted",
    member: {
      ...SLACK_SYSTEM,
      externalId,
      kind: "person",
      name: FORMER_MEMBER_NAME,
      deleted: true,
    },
  },
];
