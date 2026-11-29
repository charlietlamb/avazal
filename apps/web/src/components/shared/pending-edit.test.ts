import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Option } from "effect";
import {
  heldEdit,
  holdEdit,
  MAX_SEND_ATTEMPTS,
  type PendingEdit,
  replayHeldEdit,
} from "@/components/shared/pending-edit";

const FILE = ExternalId.make("F07QK2M9X1");
const OTHER = ExternalId.make("F09B4T7R2C");
const ITEM = ExternalId.make("Rec0FIX");

const TICK: PendingEdit = {
  _tag: "Update",
  fileId: FILE,
  itemId: ITEM,
  update: { fieldId: "done", value: { _tag: "Checkbox", checked: true } },
};

const memoryStorage = (): Storage => {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
};

const saved = () =>
  Response.json({
    id: ITEM,
    values: {},
    createdAt: null,
    createdBy: null,
    updatedAt: null,
    comments: null,
    position: null,
    viewPositions: {},
  });

const busy = (reason: string, retryAfterSeconds?: number) =>
  Response.json(
    { _tag: "ChatRejected", reason, retryAfterSeconds },
    { status: 422 }
  );

const recordWaits = () => {
  const waits: number[] = [];
  const wait = (ms: number) => {
    waits.push(ms);
    return Promise.resolve();
  };
  return { wait, waits };
};

const fetchSpy = spyOn(globalThis, "fetch");

afterEach(() => fetchSpy.mockReset());

describe("held edits", () => {
  it("keeps a held edit for its own list only", () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    expect(heldEdit(storage, OTHER)).toEqual(Option.none());
    expect(heldEdit(storage, FILE)).toEqual(Option.some(TICK));
    expect(heldEdit(storage, FILE)).toEqual(Option.some(TICK));
  });

  it("ignores anything in storage that isn't an edit", () => {
    const storage = memoryStorage();
    storage.setItem("avazal:shared-pending-edit", '{"_tag":"Update"}');
    expect(heldEdit(storage, FILE)).toEqual(Option.none());
  });

  it("SP-16: after consent the held edit is sent once to the shared list", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    fetchSpy.mockResolvedValue(saved());
    expect(await replayHeldEdit(storage, FILE)).toBe(true);
    expect(await replayHeldEdit(storage, FILE)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [path, init] = fetchSpy.mock.calls[0] ?? [];
    expect(String(path)).toEndWith(`/v1/shared/lists/${FILE}/items/${ITEM}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual(TICK.update);
    expect(heldEdit(storage, FILE)).toEqual(Option.none());
  });

  it("SP-16: a rate-limited replay waits Slack's retry time, then lands", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    fetchSpy
      .mockResolvedValueOnce(busy("Slack is busy. Try again in 13s", 13))
      .mockResolvedValueOnce(saved());
    const { wait, waits } = recordWaits();
    expect(await replayHeldEdit(storage, FILE, wait)).toBe(true);
    expect(waits).toEqual([13_000]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(heldEdit(storage, FILE)).toEqual(Option.none());
  });

  it("reads the wait from the reason when the rejection has no retry time", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    fetchSpy
      .mockResolvedValueOnce(busy("Slack is busy. Try again in 4s"))
      .mockResolvedValueOnce(saved());
    const { wait, waits } = recordWaits();
    expect(await replayHeldEdit(storage, FILE, wait)).toBe(true);
    expect(waits).toEqual([4000]);
  });

  it("keeps the edit when Slack stays busy past the last attempt", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    for (let attempt = 0; attempt < MAX_SEND_ATTEMPTS; attempt++) {
      fetchSpy.mockResolvedValueOnce(busy("Slack is busy. Try again in 1s", 1));
    }
    const { wait } = recordWaits();
    await expect(replayHeldEdit(storage, FILE, wait)).rejects.toBeDefined();
    expect(fetchSpy).toHaveBeenCalledTimes(MAX_SEND_ATTEMPTS);
    expect(heldEdit(storage, FILE)).toEqual(Option.some(TICK));
  });

  it("does not resend a rejection that waiting can't fix, and keeps the edit", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    fetchSpy.mockResolvedValue(busy("Slack can no longer see this"));
    const { wait, waits } = recordWaits();
    await expect(replayHeldEdit(storage, FILE, wait)).rejects.toBeDefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
    expect(heldEdit(storage, FILE)).toEqual(Option.some(TICK));
  });

  it("leaves another list's held edit alone", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    expect(await replayHeldEdit(storage, OTHER)).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(heldEdit(storage, FILE)).toEqual(Option.some(TICK));
  });
});
