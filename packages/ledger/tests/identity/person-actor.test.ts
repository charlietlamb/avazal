import { expect, test } from "bun:test";
import { accountName } from "../../src/identity/person-actor";

test.each([
  ["github:user:og2701", "og2701"],
  ["github:bot:vercel[bot]", "vercel[bot]"],
  ["email:user:owen@example.com", "owen@example.com"],
  ["slack:user:T07NPTDCU69:U0AV9PNNMS7", "Unknown"],
  ["linear:user:31294a88-2831-4f8c-b4f1-1f6d9bd03745", "Unknown"],
  ["avazal:user:ChYEkyj4GgZhC52GTxVWauvwRiiWcupR", "Unknown"],
])("an unnamed %s reads as %s, never as an opaque id", (actor, name) => {
  expect(accountName(actor)).toBe(name);
});
