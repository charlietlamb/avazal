import { describe, expect, it } from "bun:test";
import { destinationOf } from "@/components/shared/object-destination";

describe("destinationOf", () => {
  it("renders lists and items as shared pages", () => {
    expect(destinationOf("lst_F07QK2M9X1")).toEqual({
      _tag: "Shared",
      id: "lst_F07QK2M9X1",
    });
    expect(destinationOf("tsk_F09B4T7R2C.Rec0FIX")).toEqual({
      _tag: "Shared",
      id: "tsk_F09B4T7R2C.Rec0FIX",
    });
  });

  it("SP-14: sends runs and Linear issues to their own views, never to chat", () => {
    expect(destinationOf("arun_01JRUN")._tag).toBe("Run");
    expect(destinationOf("lin_ENG-412")._tag).toBe("Issue");
  });

  it("keeps the in-app redirects for mail, events, documents and conversations", () => {
    expect(destinationOf("mthr_1")._tag).toBe("Thread");
    expect(destinationOf("cevt_1")._tag).toBe("Event");
    expect(destinationOf("doc_1")._tag).toBe("Document");
    expect(destinationOf("chcv_1")._tag).toBe("Conversation");
  });

  it("sends anything that isn't an object id home", () => {
    expect(destinationOf("nope")).toEqual({ _tag: "Home" });
    expect(destinationOf("")).toEqual({ _tag: "Home" });
  });
});
