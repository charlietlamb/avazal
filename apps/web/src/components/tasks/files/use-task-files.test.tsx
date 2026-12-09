import { expect, mock, spyOn, test } from "bun:test";
import {
  ChatWorkspaceId,
  SlackFileId,
  SlackListItemId,
} from "@avazal/schema/chat/ids";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import { act } from "react";
import { createOutbox } from "@/chat/composer/outbox/outbox";
import {
  ChatWriteContext,
  type ComposerBackend,
} from "@/chat/composer/sending/chat-write";
import { useTaskFiles } from "@/components/tasks/files/use-task-files";
import {
  TasksContext,
  type TasksContextValue,
} from "@/components/tasks/tasks-context";
import { renderHook, withDom } from "@/testing/render-hook";

const task: Task = {
  id: SlackListItemId.make("Rec123"),
  values: {},
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
};
const fields: readonly TaskField[] = [
  {
    id: TaskFieldId.make("files"),
    name: "Files",
    type: { _tag: "Text" },
    role: null,
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
];
const mount = (attachFiles: TasksContextValue["attachFiles"]) => {
  const upload: ComposerBackend["upload"] = (_workspace, file, name) =>
    Promise.resolve({
      fileId: SlackFileId.make(name === "second.txt" ? "F002" : "F001"),
      mimeType: file.type,
      name,
      size: file.size,
    });
  const write = {
    backend: { upload } as ComposerBackend,
    outbox: createOutbox(),
    seed: null,
  };
  const value = {
    attachFiles,
    conversation: { workspaceId: ChatWorkspaceId.make("chws_tasks") },
    source: { fields },
  } as TasksContextValue;
  return renderHook(
    () => useTaskFiles(task),
    (children) => (
      <ChatWriteContext value={write}>
        <TasksContext value={value}>{children}</TasksContext>
      </ChatWriteContext>
    )
  );
};

const update = (run: () => void) =>
  act(() => {
    run();
    return Promise.resolve();
  });

test.each([
  { name: "attached after probing", outcome: "attached", late: false },
  { name: "attached before probing", outcome: "attached", late: true },
  { name: "unmounted after probing", outcome: "unmounted", late: false },
  { name: "unmounted before probing", outcome: "unmounted", late: true },
])("revokes the video poster when $name", ({ outcome, late }) =>
  withDom(async (window) => {
    const result = Promise.withResolvers<Task>();
    const attach = mock(() => result.promise);
    const create = spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:video-source")
      .mockReturnValueOnce("blob:video-poster");
    const revoke = spyOn(URL, "revokeObjectURL");
    const element = spyOn(window.document, "createElement");
    const encode = spyOn(
      window.HTMLCanvasElement.prototype,
      "toBlob"
    ).mockImplementation((callback) => callback(new window.Blob(["poster"])));
    const view = await mount(attach);
    try {
      await update(() => {
        view
          .current()
          .add([new File(["video"], "clip.mp4", { type: "video/mp4" })]);
      });
      expect(attach).toHaveBeenCalledTimes(1);
      const video = element.mock.results
        .map(({ value }) => value)
        .find((value) => value instanceof window.HTMLVideoElement);
      if (!(video instanceof window.HTMLVideoElement)) {
        throw new Error("Video probe was not started");
      }
      const probe = () =>
        update(() => {
          video.dispatchEvent(new window.Event("loadeddata"));
        });
      if (!late) {
        await probe();
        expect(view.current().pending[0]?.preview._tag).toBe("Video");
      }
      if (outcome === "unmounted") {
        await view.unmount();
      } else {
        await update(() => result.resolve(task));
        expect(view.current().pending).toEqual([]);
      }
      if (late) {
        await probe();
      }
      expect(create).toHaveBeenCalledTimes(2);
      const poster = create.mock.results[1]?.value;
      expect(revoke.mock.calls.filter(([url]) => url === poster)).toHaveLength(
        1
      );
    } finally {
      await view.unmount();
      encode.mockRestore();
      element.mockRestore();
      revoke.mockRestore();
      create.mockRestore();
    }
  }));

test.each([
  "succeeds",
  "fails",
] as const)("attaches waiting files after the previous batch %s", (outcome) =>
  withDom(async () => {
    const first = Promise.withResolvers<Task>();
    const attach = mock<TasksContextValue["attachFiles"]>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(task);
    const view = await mount(attach);
    try {
      await update(() => {
        view.current().add([new File(["a"], "first.txt")]);
      });
      expect(attach).toHaveBeenCalledTimes(1);
      await update(() => {
        view.current().add([new File(["b"], "second.txt")]);
      });
      expect(view.current().pending.map(({ state }) => state._tag)).toEqual([
        "Uploaded",
        "Uploaded",
      ]);
      expect(attach).toHaveBeenCalledTimes(1);

      Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
        value: false,
      });
      try {
        if (outcome === "succeeds") {
          first.resolve(task);
        } else {
          first.reject(new Error("Could not attach first file"));
        }
        await new Promise<void>((resolve) => setImmediate(resolve));
      } finally {
        Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
          value: true,
        });
      }

      expect(attach).toHaveBeenCalledTimes(2);
      expect(attach.mock.calls[1]?.[0].fileIds).toEqual([
        SlackFileId.make("F002"),
      ]);
      expect(view.current().pending.map(({ state }) => state._tag)).toEqual(
        outcome === "fails" ? ["Failed"] : []
      );
    } finally {
      await view.unmount();
    }
  }));
