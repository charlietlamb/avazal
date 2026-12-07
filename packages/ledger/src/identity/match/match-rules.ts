export const MATCH_RULES = {
  linkAt: 0.9,
  suggestAt: 0.6,
  weights: {
    email: 0.95,
    photo: 0.9,
    nearphoto: 0.6,
    fullname: 0.6,
    handle: 0.6,
    firstname: 0.4,
    nameprefix: 0.3,
    initials: 0.15,
    unique: 0.83,
  },
  photo: [
    { signal: "photo", within: 6 },
    { signal: "nearphoto", within: 10 },
  ],
  strong: ["email", "photo", "nearphoto"],
  minToken: 3,
  refreshDays: 30,
  retryDays: 1,
} as const;

export type MatchSignal = keyof typeof MATCH_RULES.weights;

export type NameSignal = Exclude<
  MatchSignal,
  (typeof MATCH_RULES.strong)[number] | "unique"
>;

export const autoLinks = (confidence: number) =>
  confidence >= Math.fround(MATCH_RULES.linkAt);
