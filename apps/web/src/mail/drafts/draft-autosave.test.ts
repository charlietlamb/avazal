import { describe, expect, test } from "bun:test";
import { makeAutosave } from "@/mail/drafts/draft-autosave";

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

  test("a pending edit uses the updated save and error handlers", async () => {
    const original = deferredSaves();
    const errors: unknown[] = [];
    const failure = new Error("offline");
    const autosave = makeAutosave({ initial: "Hi", save: original.save });
    autosave.schedule("Hi there");
    autosave.setHandlers({
      save: () => Promise.reject(failure),
      onError: (error) => errors.push(error),
    });
    await autosave.flush();

    expect(original.saved).toEqual([]);
    expect(errors).toEqual([failure]);
    expect(autosave.unsaved()).toBe(true);
  });

  test("drop forgets the pending edit", async () => {
    const saves = deferredSaves();
    const autosave = makeAutosave({ initial: "Hi", save: saves.save });
    autosave.schedule("Never saved");
    autosave.drop();
    await autosave.flush();

    expect(saves.saved).toEqual([]);
  });

  test("a failed save stays unsaved and the next flush retries it", async () => {
    const attempts: string[] = [];
    const errors: unknown[] = [];
    let failing = true;
    const autosave = makeAutosave({
      initial: "Hi",
      onError: (error) => errors.push(error),
      save: (body) => {
        attempts.push(body);
        return failing
          ? Promise.reject(new Error("offline"))
          : Promise.resolve();
      },
    });
    autosave.schedule("Hi there");
    await autosave.flush();
    const afterFailure = autosave.unsaved();
    failing = false;
    await autosave.flush();

    expect(attempts).toEqual(["Hi there", "Hi there"]);
    expect(errors).toHaveLength(1);
    expect([afterFailure, autosave.unsaved()]).toEqual([true, false]);
  });

  test("an edit is unsaved until its save settles", async () => {
    const saves = deferredSaves();
    const autosave = makeAutosave({ initial: "Hi", save: saves.save });
    const before = autosave.unsaved();
    autosave.schedule("Hi there");
    const scheduled = autosave.unsaved();
    const flushed = autosave.flush();
    await Bun.sleep(1);
    const saving = autosave.unsaved();
    saves.settle();
    await flushed;

    expect([before, scheduled, saving, autosave.unsaved()]).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});
