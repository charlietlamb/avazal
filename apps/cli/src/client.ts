import { makeCliClient } from "@avazal/agent-api/cli-client";
import {
  API_KEY_ENV,
  API_ORIGIN,
  API_URL_ENV,
} from "@avazal/schema/public/endpoints";

export const callOperation = makeCliClient({
  authHeaders: (key) => ({ authorization: `Bearer ${key}` }),
  bin: "avazal",
  keyEnv: API_KEY_ENV,
  keyHint: "a key from Settings → API keys in Avazal",
  baseUrl: API_ORIGIN,
  urlEnv: API_URL_ENV,
});
