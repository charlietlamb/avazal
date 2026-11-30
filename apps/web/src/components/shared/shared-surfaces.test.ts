import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type ConsentAsk,
  sharedSurfaces,
} from "@/components/shared/shared-surfaces";

const CONVERSATION = ConversationId.make("chcv_support");
const FILE = ExternalId.make("F07QK2M9X1");
const ITEM = ExternalId.make("Rec0FIX");
const TICK = {
  fieldId: "done",
  value: { _tag: "Checkbox", checked: true },
} as const;

const CONSENT = {
  _tag: "ChatRejected",
  reason: "Let Avazal edit Slack lists as you to change this list.",
  reconnect: true,
  recovery: "reconnectSlack",
};

const fetchSpy = spyOn(globalThis, "fetch");

afterEach(() => fetchSpy.mockReset());

const asking = () => {
  const asks: ConsentAsk[] = [];
  return { asks, surfaces: sharedSurfaces((ask) => asks.push(ask)) };
};

describe("shared surfaces", () => {
  it("reads the list through the shared route", async () => {
    fetchSpy.mockResolvedValue(Response.json({}, { status: 500 }));
    const { surfaces } = asking();
    await surfaces.fetchTasks(CONVERSATION, FILE).catch(() => undefined);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toEndWith(
      `/v1/shared/lists/${FILE}/tasks`
    );
  });

  it("SP-16: an edit without a Slack token asks once and rejects when declined", async () => {
    fetchSpy.mockResolvedValue(Response.json(CONSENT, { status: 422 }));
    const { asks, surfaces } = asking();
    const edit = surfaces.updateTask(CONVERSATION, FILE, ITEM, TICK);
    await Bun.sleep(0);
    expect(asks).toHaveLength(1);
    expect(asks[0]?.edit).toEqual({
      _tag: "Update",
      fileId: FILE,
      itemId: ITEM,
      update: TICK,
    });
    asks[0]?.decline();
    await expect(edit).rejects.toMatchObject({ status: 422 });
  });

  it("a new item without a Slack token is held as a create", async () => {
    fetchSpy.mockResolvedValue(Response.json(CONSENT, { status: 422 }));
    const { asks, surfaces } = asking();
    const created = surfaces.createTask(CONVERSATION, FILE, { values: {} });
    await Bun.sleep(0);
    expect(asks[0]?.edit).toEqual({
      _tag: "Create",
      fileId: FILE,
      create: { values: {} },
    });
    asks[0]?.decline();
    await expect(created).rejects.toMatchObject({ status: 422 });
  });

  it("any other failure rejects without asking", async () => {
    fetchSpy.mockResolvedValue(Response.json({}, { status: 500 }));
    const { asks, surfaces } = asking();
    await expect(
      surfaces.updateTask(CONVERSATION, FILE, ITEM, TICK)
    ).rejects.toMatchObject({ status: 500 });
    expect(asks).toHaveLength(0);
  });
});
