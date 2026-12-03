import { Effect } from "effect";
import { makeFetch } from "../../../src/app";
import { API_ORIGIN } from "../../worker/worker-harness";

export const openStream = (path: string, cookie: string, cursor?: string) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    const response = yield* Effect.promise(async () =>
      fetch(
        new Request(`${API_ORIGIN}${path}`, {
          headers: {
            cookie,
            ...(cursor === undefined ? {} : { "last-event-id": cursor }),
          },
        })
      )
    );
    const reader = response.body?.getReader();
    if (reader === undefined) {
      return yield* Effect.dieMessage("no stream body");
    }
    yield* Effect.addFinalizer(() =>
      Effect.promise(() => reader.cancel()).pipe(Effect.ignore)
    );
    const decoder = new TextDecoder();
    let buffer = "";
    const frame = async (): Promise<string> => {
      const end = buffer.indexOf("\n\n");
      if (end >= 0) {
        const found = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        return found === ": ping" ? frame() : found;
      }
      const chunk = await reader.read();
      if (chunk.value === undefined) {
        return "";
      }
      buffer += decoder.decode(chunk.value);
      return frame();
    };
    const next = Effect.promise(frame);
    return {
      status: response.status,
      contentType: response.headers.get("content-type"),
      next,
    };
  });
