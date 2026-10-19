import type { Address } from "./facts";

export const displayName = (address: Address) => address.name ?? address.email;
