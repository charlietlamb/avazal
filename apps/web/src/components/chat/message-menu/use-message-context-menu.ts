import { type MouseEvent, useState } from "react";
import { useMessage } from "@/components/chat/message/message-context";
import {
  type PointAnchor,
  pointAnchor,
} from "@/components/chat/message-menu/point-anchor";

const NATIVE_MENU = 'input, textarea, [contenteditable="true"]';

const wantsNativeMenu = ({
  currentTarget,
  defaultPrevented,
  target,
}: MouseEvent<HTMLElement>) =>
  defaultPrevented ||
  !(target instanceof Element) ||
  !currentTarget.contains(target) ||
  target.closest(NATIVE_MENU) !== null;

export function useMessageContextMenu() {
  const { actions, state } = useMessage();
  const [anchor, setAnchor] = useState<PointAnchor | null>(null);
  const open = (event: MouseEvent<HTMLElement>) => {
    if (actions === null || state.editing || wantsNativeMenu(event)) {
      return;
    }
    event.preventDefault();
    setAnchor(pointAnchor(event.clientX, event.clientY));
    actions.setOverlay("context", true);
  };
  return {
    anchor: state.overlay === "context" ? anchor : null,
    open,
  };
}
