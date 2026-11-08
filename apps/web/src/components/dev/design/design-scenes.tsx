import type { Dispatch, RefObject } from "react";
import { useEffect, useEffectEvent } from "react";
import { DESIGN_MANY_TABS } from "@/components/dev/design/design-side-data";
import type { CommandId } from "@/mail/commands/keymap";
import { useRunCommand } from "@/mail/commands/use-run-command";
import type { MailUiAction } from "@/mail/state/mail-ui-state";
import {
  type DraftHandle,
  useDraftEditor,
  useMailUiDispatch,
} from "@/mail/state/use-mail-ui";
import { setTabMenuOpen } from "@/tabs/bar/tab-menu";
import { previewTabs } from "@/tabs/store/tab-store";

const DESIGN_SCENES = [
  "row-focus",
  "move-menu",
  "gap-filled",
  "reply-typing",
  "done-toast",
  "done-burst",
  "tab-overflow",
  "many-tabs",
  "account-menu",
] as const;

const BURST_STEP_MS = 120;
const BURST_SIZE = 3;
export type DesignScene = (typeof DESIGN_SCENES)[number];

export const isDesignScene = (value: unknown): value is DesignScene =>
  DESIGN_SCENES.some((scene) => scene === value);

interface SceneTools {
  readonly dispatch: Dispatch<MailUiAction>;
  readonly editor: RefObject<DraftHandle | null>;
  readonly run: (command: CommandId) => void;
}

const SCENES: Record<DesignScene, (tools: SceneTools) => void> = {
  "row-focus": ({ dispatch }) =>
    dispatch({ type: "cursor", id: "thr_design_maya" }),
  "move-menu": ({ dispatch }) => dispatch({ type: "overlay", overlay: "move" }),
  "gap-filled": ({ editor }) => editor.current?.fillGap("$2,400"),
  "reply-typing": ({ editor, run }) => {
    run("draft.focus");
    editor.current?.write(
      "Wednesday at 2 works for me. I'll send over an invite."
    );
  },
  "done-toast": ({ dispatch, run }) => {
    dispatch({ type: "cursor", id: "thr_design_maya" });
    run("thread.done");
  },
  "done-burst": ({ dispatch, run }) => {
    dispatch({ type: "cursor", id: "thr_design_maya" });
    for (let step = 0; step < BURST_SIZE; step++) {
      setTimeout(() => run("thread.done"), step * BURST_STEP_MS);
    }
  },
  "tab-overflow": () => {
    previewTabs(DESIGN_MANY_TABS);
    setTabMenuOpen(true);
  },
  "many-tabs": () => previewTabs(DESIGN_MANY_TABS),
  "account-menu": ({ dispatch }) =>
    dispatch({ type: "overlay", overlay: "accounts" }),
};

export function DesignSceneRunner({ scene }: { readonly scene: DesignScene }) {
  const dispatch = useMailUiDispatch();
  const editor = useDraftEditor();
  const run = useRunCommand();
  const play = useEffectEvent((current: DesignScene) =>
    SCENES[current]({ dispatch, editor, run })
  );
  useEffect(() => {
    play(scene);
  }, [scene]);
  return null;
}
