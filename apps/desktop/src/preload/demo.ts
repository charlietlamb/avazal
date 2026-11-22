import { contextBridge, ipcRenderer } from "electron";
import {
  DEMO_ACTION_CHANNEL,
  DEMO_STATE_CHANNEL,
  type LoadingState,
} from "../main/demo/demo-state";

contextBridge.exposeInMainWorld("avazalDemo", {
  run: (action: string) => ipcRenderer.send(DEMO_ACTION_CHANNEL, action),
  onState: (listener: (state: LoadingState) => void) =>
    ipcRenderer.on(DEMO_STATE_CHANNEL, (_event, state: LoadingState) =>
      listener(state)
    ),
});
