import { expect } from "bun:test";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatPreferencesStore } from "../src/repositories/chat-preferences";
import { ChatTestLive } from "./chat-fixtures";

it.layer(ChatTestLive)("ChatPreferencesStore", (it) => {
  it.effect("keeps both of two concurrent patches to different fields", () =>
    Effect.gen(function* () {
      const store = yield* ChatPreferencesStore;
      const owner = yield* seedOrganization("preferences_race");

      yield* Effect.all(
        [
          store.set(owner, { density: "compact" }),
          store.set(owner, { hideMuted: true }),
          store.set(owner, { keywords: ["launch"] }),
          store.set(owner, { sort: "recent" }),
        ],
        { concurrency: "unbounded" }
      );

      const stored = yield* store.get(owner);
      expect({
        density: stored.density,
        hideMuted: stored.hideMuted,
        keywords: stored.keywords,
        sort: stored.sort,
      }).toEqual({
        density: "compact",
        hideMuted: true,
        keywords: ["launch"],
        sort: "recent",
      });
    })
  );
});
