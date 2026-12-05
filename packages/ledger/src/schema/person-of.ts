import { Encoding } from "effect";
import { PersonId } from "./ids";

export const personOf = (userId: string) =>
  PersonId.make(`per_${Encoding.encodeHex(userId)}`);
