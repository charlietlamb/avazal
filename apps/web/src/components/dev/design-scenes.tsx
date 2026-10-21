import type { Dispatch } from "react";
import { useEffect } from "react";
import type { CommandId } from "@/mail/keymap";
import type { MailUiAction } from "@/mail/mail-ui-state";
import { useMailUiDispatch } from "@/mail/use-mail-ui";
import { useRunCommand } from "@/mail/use-run-command";

const DESIGN_SCENES = [
  "row-focus",
  "move-menu",
  "gap-filled",
  "reply-typing",
  "done-toast",
] as const;
export type DesignScene = (typeof DESIGN_SCENES)[number];

export const isDesignScene = (value: unknown): value is DesignScene =>
  DESIGN_SCENES.some((scene) => scene === value);

interface SceneTools {
  readonly dispatch: Dispatch<MailUiAction>;
  readonly run: (command: CommandId) => void;
}

const SCENES: Record<DesignScene, (tools: SceneTools) => void> = {
  "row-focus": ({ dispatch }) =>
    dispatch({ type: "cursor", id: "thr_design_maya" }),
  "move-menu": () => undefined,
  "gap-filled": () => undefined,
  "reply-typing": () => undefined,
  "done-toast": () => undefined,
};

export function DesignSceneRunner({ scene }: { readonly scene: DesignScene }) {
  const dispatch = useMailUiDispatch();
  const run = useRunCommand();
  useEffect(() => {
    SCENES[scene]({ dispatch, run });
  }, [dispatch, run, scene]);
  return null;
}
