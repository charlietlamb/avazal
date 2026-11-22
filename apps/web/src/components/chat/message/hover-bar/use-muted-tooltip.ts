import { useState } from "react";

export const useMutedTooltip = (popupOpen: boolean) => {
  const [muted, setMuted] = useState(false);
  if (popupOpen && !muted) {
    setMuted(true);
  }
  const unmute = () => {
    if (!popupOpen) {
      setMuted(false);
    }
  };
  return {
    muted,
    triggerProps: { onPointerEnter: unmute, onPointerLeave: unmute },
  };
};
