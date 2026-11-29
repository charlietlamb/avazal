export const AVATAR_ROOT =
  "skeleton:skeleton-block relative flex shrink-0 select-none rounded-full font-medium after:absolute after:inset-0 after:rounded-[inherit] after:avatar-edge after:mix-blend-normal dark:after:mix-blend-lighten";

export const AVATAR_SIZE = {
  16: { box: "size-4 text-4xs leading-3", letters: 1 },
  18: { box: "size-4.5 text-3xs leading-3", letters: 1 },
  20: { box: "size-5 text-3xs leading-3", letters: 1 },
  24: { box: "size-6 text-2xs leading-3.5", letters: 1 },
  28: { box: "size-7 text-2xs leading-3.5", letters: 2 },
  32: { box: "size-8 text-sm leading-5", letters: 1 },
  36: { box: "size-9 text-sm leading-5", letters: 1 },
  40: { box: "size-10 text-sm leading-5", letters: 2 },
  56: { box: "size-14 text-page leading-7", letters: 1 },
  72: { box: "size-18 text-jumbo leading-9", letters: 1 },
} as const satisfies Record<number, { box: string; letters: 1 | 2 }>;

export type AvatarSize = keyof typeof AVATAR_SIZE;

export const AVATAR_TONE = {
  rose: "bg-avatar-rose text-avatar-ink",
  cobalt: "bg-avatar-cobalt text-avatar-ink",
  leaf: "bg-avatar-leaf text-avatar-ink",
  gold: "bg-avatar-gold text-avatar-ink",
  pink: "bg-avatar-pink text-avatar-ink",
  teal: "bg-avatar-teal text-avatar-ink",
} as const;

export type AvatarTone = keyof typeof AVATAR_TONE;

const TONES = Object.keys(AVATAR_TONE) as AvatarTone[];

const TONE_SEED = 71_533;
const HASH_MODULUS = 2_147_483_647;

const hash = (text: string) =>
  [...text].reduce(
    (total, character) => (total * 31 + character.charCodeAt(0)) % HASH_MODULUS,
    TONE_SEED
  );

export const avatarToneFor = (seed: string): AvatarTone =>
  TONES[hash(seed) % TONES.length];

export const AVATAR_PRESENCE = {
  live: "bg-success",
  approximate: "bg-panel ring-1 ring-success ring-inset",
  away: "bg-panel ring-1 ring-ink-ghost ring-inset",
} as const;

export type AvatarPresenceStatus = keyof typeof AVATAR_PRESENCE;

export const AVATAR_STACK = {
  16: "*:size-4 *:rounded-tile *:ring-2 *:ring-panel *:not-first:-ml-0.75",
  20: "*:size-5 *:rounded-item *:ring-2 *:ring-panel *:not-first:-ml-1",
  56: "*:size-14 *:rounded-panel *:ring-3 *:ring-panel *:not-first:-ml-2.5",
} as const;

export type AvatarStackSize = keyof typeof AVATAR_STACK;
