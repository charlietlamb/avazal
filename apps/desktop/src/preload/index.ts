import {
  DESKTOP_BRIDGE,
  type DesktopBridge,
  desktopChannel,
  desktopReadChannel,
} from "@avazal/schema/desktop-bridge";
import { contextBridge, ipcRenderer } from "electron";

const bridge: DesktopBridge = {
  invoke: (channel, input) =>
    ipcRenderer.invoke(desktopChannel(channel), input),
  read: (channel) => ipcRenderer.invoke(desktopReadChannel(channel)),
  on: (channel, listener) => {
    const forward = (
      _event: Electron.IpcRendererEvent,
      payload: Parameters<typeof listener>[0]
    ) => listener(payload);
    ipcRenderer.on(desktopChannel(channel), forward);
    return () => {
      ipcRenderer.off(desktopChannel(channel), forward);
    };
  },
};

contextBridge.exposeInMainWorld(DESKTOP_BRIDGE, bridge);
