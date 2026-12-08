import { Encoding } from "effect";
import { PersonId } from "./ids";

const MEMBER_ACTOR = "avazal:user:";

export const personOf = (userId: string) =>
  PersonId.make(`per_${Encoding.encodeHex(userId)}`);

export const memberActor = (userId: string) => `${MEMBER_ACTOR}${userId}`;

export const memberPersonOf = (actor: string | undefined) =>
  actor?.startsWith(MEMBER_ACTOR)
    ? personOf(actor.slice(MEMBER_ACTOR.length))
    : undefined;
