import type { Contact } from "@avazal/schema/mail";
import { isSelf } from "@/mail/thread";

const TONES = [
  "bg-avatar-gray text-avatar-gray-foreground",
  "bg-avatar-violet text-avatar-violet-foreground",
  "bg-avatar-green text-avatar-green-foreground",
  "bg-avatar-amber text-avatar-amber-foreground",
  "bg-avatar-blue text-avatar-blue-foreground",
] as const;

const TONE_SEED = 71_533;
const HASH_MODULUS = 2_147_483_647;

const hash = (text: string) =>
  [...text].reduce(
    (total, character) => (total * 31 + character.charCodeAt(0)) % HASH_MODULUS,
    TONE_SEED
  );

export const avatarTone = (contact: Contact, self: Contact) =>
  isSelf(self, contact) ? TONES[0] : TONES[hash(contact.email) % TONES.length];
