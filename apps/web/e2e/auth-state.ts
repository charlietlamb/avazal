import { fileURLToPath } from "node:url";

export const AUTH_STATE = fileURLToPath(
  new URL(".auth/state.json", import.meta.url)
);
