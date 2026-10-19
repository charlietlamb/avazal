import { describe, expect, test } from "bun:test";
import { makeAutosave } from "@/mail/draft-autosave";

const deferredSaves = () => {
  const saved: string[] = [];
  const pending: (() => void)[] = [];
  const save = (body: string) =>
    new Promise<void>((resolve) => {
      pending.push(() => {
        saved.push(body);
        resolve();
      });
    });
  const settle = () => {
    for (const resolve of pending.splice(0)) {
      resolve();
    }
  };
  return { save, saved, settle };
};

describe("makeAutosave", () => {
  test("flush saves the pending edit and resolves only once it is stored", async () => {
    const saves = deferredSaves();
    const autosave = makeAutosave({ initial: "Hi", save: saves.save });
    autosave.schedule("Hi there");
    const order: string[] = [];

    const flushed = autosave.flush().then(() => order.push("flushed"));
    await Bun.sleep(1);
    order.push("before settle");
    saves.settle();
    await flushed;

    expect(saves.saved).toEqual(["Hi there"]);
    expect(order).toEqual(["before settle", "flushed"]);
  });

  test("flush waits for a debounced save that is already in flight", async () => {
    const saves = deferredSaves();
    const autosave = makeAutosave({
      initial: "Hi",
      save: saves.save,
      delayMs: 1,
    });
    autosave.schedule("Hi again");
    await Bun.sleep(10);
    let flushed = false;

    const waiting = autosave.flush().then(() => {
      flushed = true;
    });
    await Bun.sleep(5);
    const beforeSettle = flushed;
    saves.settle();
    await waiting;

    expect([beforeSettle, flushed]).toEqual([false, true]);
    expect(saves.saved).toEqual(["Hi again"]);
  });

  test("drop forgets the pending edit", async () => {
    const saves = deferredSaves();
    const autosave = makeAutosave({ initial: "Hi", save: saves.save });
    autosave.schedule("Never saved");
    autosave.drop();
    await autosave.flush();

    expect(saves.saved).toEqual([]);
  });
});
