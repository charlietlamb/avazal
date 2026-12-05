import { makeCliClient } from "@avazal/agent-api/cli-client";
import {
  LEDGER_API_ORIGIN,
  LEDGER_KEY_ENV,
  LEDGER_URL_ENV,
} from "@avazal/ledger/api/endpoints";

export const callOperation = makeCliClient({
  authHeaders: (key) => ({ authorization: `Bearer ${key}` }),
  bin: "avazal-ledger",
  keyEnv: LEDGER_KEY_ENV,
  keyHint: "an avl_ API key from your Ledger settings",
  origin: LEDGER_API_ORIGIN,
  urlEnv: LEDGER_URL_ENV,
});
