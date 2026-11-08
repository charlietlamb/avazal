import { afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import { saveBlob } from "@/lib/storage/save-blob";

const original = globalThis.document;

afterEach(() => {
  globalThis.document = original;
});

test("saveBlob revokes the object URL only after the click has run", async () => {
  const events: string[] = [];
  const page = new Window().document;
  globalThis.document = page as unknown as Document;
  const anchor = page.createElement("a");
  anchor.click = () => events.push(`click ${anchor.download}`);
  spyOn(page, "createElement").mockReturnValue(anchor);
  const create = spyOn(URL, "createObjectURL").mockReturnValue("blob:saved");
  const revoke = spyOn(URL, "revokeObjectURL").mockImplementation((url) => {
    events.push(`revoke ${url}`);
  });
  saveBlob(new Blob(["# Notes"]), "Notes.md");
  expect(events).toEqual(["click Notes.md"]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(events).toEqual(["click Notes.md", "revoke blob:saved"]);
  create.mockRestore();
  revoke.mockRestore();
});
