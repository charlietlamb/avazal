import { parseSearchQuery } from "@avazal/contracts/search/query";
import { Effect } from "effect";
import { indexTerms, queryHashes } from "../src/blind/blind-index";
import { Keyring } from "../src/keys/keyring";
import { CryptoMemoryLive } from "../src/layers";
import { chatScope } from "../src/scopes/scope";
import { openBytes, sealBytes } from "../src/scopes/scope-keys";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const MESSAGE =
  "Hey team, the quarterly roadmap review moved to Friday at 3pm. Please read the release notes before then and flag anything blocking the deploy: https://acme.io/notes/q3 thanks!";
const AAD = "chat_messages:content:chcv_bench/1700000000.000100";

const time = (label: string, iterations: number, body: () => void) => {
  const started = performance.now();
  for (let index = 0; index < iterations; index += 1) {
    body();
  }
  const elapsed = performance.now() - started;
  const micros = (elapsed * 1000) / iterations;
  console.log(
    `${label.padEnd(34)} ${micros.toFixed(2).padStart(8)} µs/op ${Math.round(
      iterations / (elapsed / 1000)
    )
      .toLocaleString()
      .padStart(12)} ops/s`
  );
};

const program = Effect.gen(function* () {
  const keys = yield* (yield* Keyring).forScope(chatScope("chws_bench"));
  const sealed = sealBytes(keys, AAD, encoder.encode(MESSAGE));
  const query = parseSearchQuery('roadmap "release notes" depl*');
  const terms = indexTerms(keys, [MESSAGE], ["has:link"]);
  console.log(`message ${MESSAGE.length} chars, ${terms.length} index terms`);
  time("seal (180 chars)", 200_000, () =>
    sealBytes(keys, AAD, encoder.encode(MESSAGE))
  );
  time("open (180 chars)", 200_000, () =>
    decoder.decode(openBytes(keys, AAD, sealed))
  );
  time("seal (8 KiB)", 20_000, () =>
    sealBytes(keys, AAD, encoder.encode(MESSAGE.repeat(45)))
  );
  let round = 0;
  time("index terms, cold (every HMAC)", 20_000, () => {
    round += 1;
    indexTerms(
      keys,
      [`${MESSAGE} ${round}`.replace(/[a-z]+/g, (word) => `${word}${round}`)],
      ["has:link"]
    );
  });
  time("index terms, warm term cache", 50_000, () =>
    indexTerms(keys, [MESSAGE], ["has:link"])
  );
  time("query hashes", 200_000, () => queryHashes(keys.current, query));
});

Effect.runPromise(Effect.provide(program, CryptoMemoryLive));
