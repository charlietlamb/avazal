import { afterAll, expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";

const { restore, window } = installDom();
Object.assign(globalThis, { sessionStorage: window.sessionStorage });

afterAll(restore);

const connectSource = mock(() => Promise.resolve({ url: "/sources" }));

mock.module("@/ledger/queries/source-queries", () => ({ connectSource }));

const { followGmail, startGmail } = await import(
  "@/ledger/features/sources/gmail-return"
);

test("a Gmail return the member didn't start never links or binds a mailbox", async () => {
  const link = mock(() => Promise.resolve());
  await followGmail("link", link);
  await followGmail("linked", link);
  expect(link).not.toHaveBeenCalled();
  expect(connectSource).not.toHaveBeenCalled();
});

test("a Gmail connect the member started links, then binds once", async () => {
  const link = mock(() => Promise.resolve());
  startGmail();
  await followGmail("link", link);
  expect(link).toHaveBeenCalledWith(
    "/sources?gmail=linked",
    "/sources?gmail=failed"
  );
  await followGmail("linked", link);
  await followGmail("linked", link);
  expect(connectSource).toHaveBeenCalledTimes(1);
});
