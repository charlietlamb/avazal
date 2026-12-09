export type Authorship = "owner" | "human" | "agent";

const OWNER_FIELDS = new Set([
  "ts",
  "threadTs",
  "channel",
  "teamId",
  "restricted",
  "author",
  "botId",
  "parent",
  "subtype",
  "replyCount",
  "replyUsersCount",
  "editedTs",
  "editor",
  "previousTs",
]);

const HUMAN_FIELDS = new Set([
  "channelName",
  "channelTopic",
  "name",
  "actorName",
  "actorImage",
]);

const authorshipOf = (
  field: string,
  authored: Exclude<Authorship, "owner">
): Authorship => {
  if (OWNER_FIELDS.has(field)) {
    return "owner";
  }
  return HUMAN_FIELDS.has(field) ? "human" : authored;
};

export const provenanceOf = (
  data: Readonly<Record<string, unknown>>,
  authored: Exclude<Authorship, "owner">,
  hasText: boolean
): Readonly<Record<string, Authorship>> =>
  Object.fromEntries([
    ...(hasText ? [["text", authored] as const] : []),
    ...Object.keys(data).map(
      (field) => [`data.${field}`, authorshipOf(field, authored)] as const
    ),
    ["occurredAt", "owner"] as const,
  ]);

export const compact = <A extends Record<string, unknown>>(fields: A) =>
  Object.fromEntries(
    Object.entries(fields).filter(
      ([, value]) =>
        value !== undefined && !(Array.isArray(value) && value.length === 0)
    )
  );
