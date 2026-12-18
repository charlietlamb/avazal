import { expect, test } from "bun:test";
import { rpcPath } from "@avazal/schema/public/rpc";
import { withRecordLinks } from "../../src/public/mcp/record-links";

test("only rebases Workspace record URL fields", async () => {
  const original = {
    items: [
      { url: "https://www.avazal.com/w/workspace/v/aart_123" },
      { url: "https://www.avazal.com/w/agents?run=arun_123" },
      { url: "https://www.avazal.com/w/settings/triggers/trg_123" },
      { url: "https://files.example.test/o/doc_123" },
      { url: "https://www.avazal.com/share/abcdefghijklmnopqrstuvwxyz012345" },
      { url: "https://www.avazal.com/o/doc_123?token=sample" },
      { url: "https://www.avazal.com.other.test/o/doc_123" },
    ],
    markdown: "[A link](https://www.avazal.com/o/doc_123)",
  };
  const rpc = withRecordLinks(
    async () => Response.json(original),
    "https://workspace.example.test"
  );
  expect(await (await rpc("/test", {})).json()).toEqual({
    ...original,
    items: [
      { url: "https://workspace.example.test/w/workspace/v/aart_123" },
      { url: "https://workspace.example.test/w/agents?run=arun_123" },
      { url: "https://workspace.example.test/w/settings/triggers/trg_123" },
      ...original.items.slice(3),
    ],
  });
});

test("rebases public share links only in share responses", async () => {
  const path = "/share/abcdefghijklmnopqrstuvwxyz012345";
  const rpc = withRecordLinks(
    async () => Response.json({ url: `https://www.avazal.com${path}` }),
    "https://workspace.example.test"
  );
  for (const action of ["get", "update"]) {
    expect(await (await rpc(rpcPath("shares", action), {})).json()).toEqual({
      url: `https://workspace.example.test${path}`,
    });
  }
});
