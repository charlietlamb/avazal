import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Option } from "effect";
import {
  holdEdit,
  type PendingEdit,
  retryHeldEdit,
  takeEdit,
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

const fetchSpy = spyOn(globalThis, "fetch");

afterEach(() => fetchSpy.mockReset());

describe("held edits", () => {
  it("returns a held edit once, for its own list only", () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    expect(takeEdit(storage, OTHER)).toEqual(Option.none());
    expect(takeEdit(storage, FILE)).toEqual(Option.some(TICK));
    expect(takeEdit(storage, FILE)).toEqual(Option.none());
  });

  it("ignores anything in storage that isn't an edit", () => {
    const storage = memoryStorage();
    storage.setItem("avazal:shared-pending-edit", '{"_tag":"Update"}');
    expect(takeEdit(storage, FILE)).toEqual(Option.none());
  });

  it("SP-16: after consent the held edit is sent once to the shared list", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    fetchSpy.mockResolvedValue(Response.json({}, { status: 200 }));
    await retryHeldEdit(storage, `lst_${FILE}`);
    await retryHeldEdit(storage, `lst_${FILE}`);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [path, init] = fetchSpy.mock.calls[0] ?? [];
    expect(String(path)).toEndWith(`/v1/shared/lists/${FILE}/items/${ITEM}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual(TICK.update);
  });

  it("leaves another list's held edit alone", async () => {
    const storage = memoryStorage();
    holdEdit(storage, TICK);
    await retryHeldEdit(storage, `tsk_${OTHER}.${ITEM}`);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(takeEdit(storage, FILE)).toEqual(Option.some(TICK));
  });
});
