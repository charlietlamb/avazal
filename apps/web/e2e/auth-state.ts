import { fileURLToPath } from "node:url";

const STATE_DIR = process.env.E2E_STATE_DIR ?? ".auth";

export const authStatePath = (name: string) =>
  fileURLToPath(new URL(`${STATE_DIR}/${name}`, import.meta.url));

export const AUTH_STATE = authStatePath("state.json");
