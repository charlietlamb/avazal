import type { Address } from "./facts/facts";

export const displayName = (address: Address) => address.name ?? address.email;
