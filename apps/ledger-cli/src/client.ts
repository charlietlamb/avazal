import { makeCliClient } from "@avazal/agent-api/cli-client";
import {
  LEDGER_API_URL,
  LEDGER_CLI_NAME,
  LEDGER_KEY_ENV,
  LEDGER_URL_ENV,
} from "@avazal/ledger/api/endpoints";

export const callOperation = makeCliClient({
  authHeaders: (key) => ({ authorization: `Bearer ${key}` }),
  bin: LEDGER_CLI_NAME,
  keyEnv: LEDGER_KEY_ENV,
  keyHint: "an avl_ API key from your Avazal settings",
  baseUrl: LEDGER_API_URL,
  urlEnv: LEDGER_URL_ENV,
});
