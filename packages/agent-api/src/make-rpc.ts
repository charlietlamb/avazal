import type { Rpc } from "./rpc";
import type { WebHandler } from "./web-handler";

export const makeRpc =
  (api: WebHandler, origin: string, headers: Headers): Rpc =>
  (path, body) =>
    api(
      new Request(`${origin}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      })
    );
