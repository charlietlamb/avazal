const OWNER_TONE = "bg-avatar-amber text-avatar-amber-foreground";

const TONES = [
  "bg-avatar-rose text-avatar-ink",
  "bg-avatar-cobalt text-avatar-ink",
  "bg-avatar-leaf text-avatar-ink",
  "bg-avatar-gold text-avatar-ink",
  "bg-avatar-pink text-avatar-ink",
  "bg-avatar-teal text-avatar-ink",
] as const;

const TONE_SEED = 71_533;
const HASH_MODULUS = 2_147_483_647;

const hash = (text: string) =>
  [...text].reduce(
    (total, character) => (total * 31 + character.charCodeAt(0)) % HASH_MODULUS,
    TONE_SEED
  );

export const avatarTone = (email: string, owner: boolean) =>
  owner ? OWNER_TONE : TONES[hash(email.toLowerCase()) % TONES.length];
