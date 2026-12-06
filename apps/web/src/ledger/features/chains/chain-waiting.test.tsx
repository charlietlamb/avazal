import { afterAll, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { ChainWaitingRow } from "@/ledger/api/contract/chain";

const { restore, window } = installDom();

afterAll(restore);

const maya = { id: "per_maya", name: "Maya Chen" };
const charlie = { id: "per_charlie", name: "Charlie Lamb" };
const dan = { id: "per_dan6", name: "Dan Okafor" };
const ines = { id: "slack:user:T01:Ines", name: "Ines" };

const ROWS: readonly ChainWaitingRow[] = [
  { id: "ask_a", asker: maya, addressee: charlie, shownAs: "reply" },
  { id: "ask_b", asker: ines, addressee: dan, shownAs: "decide" },
  { id: "ask_c", asker: dan, addressee: maya, shownAs: "tell" },
  { id: "ask_d", asker: maya, addressee: charlie },
];

const render = async (rows: readonly ChainWaitingRow[]) => {
  const { ChainWaiting } = await import(
    "@/ledger/features/chains/chain-waiting"
  );
  const container = window.document.createElement("div");
  await act(() =>
    createRoot(container as never).render(<ChainWaiting rows={rows} />)
  );
  return container;
};

test("lists who asked whom with each stage, in the server's order", async () => {
  const container = await render(ROWS);
  expect(container.querySelector("h3")?.textContent).toBe("Waiting4");
  const rows = [...container.querySelectorAll("section > div")].map(
    (row) => row.textContent
  );
  expect(rows).toEqual([
    "MMaya asked CharlieNeeds reply",
    "IInes asked DanNeeds review",
    "DDan asked MayaNeeds telling",
    "MMaya asked CharlieAnswered",
  ]);
});

test("draws nothing when nobody is waiting", async () => {
  const container = await render([]);
  expect(container.innerHTML).toBe("");
});
