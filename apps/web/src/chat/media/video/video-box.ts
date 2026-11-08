import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { type Box, fitBox } from "@/chat/media/file-kinds";

const MAX_BOX: Box = { width: 480, height: 360 };
const UNSIZED_BOX: Box = { width: 480, height: 270 };
const TOMBSTONE_BOX: Box = { width: 480, height: 160 };
const MIN_BOX: Box = { width: 200, height: 112 };

const atLeastMinBox = (box: Box): Box => {
  const scale = Math.min(
    Math.max(1, MIN_BOX.width / box.width),
    MAX_BOX.height / box.height
  );
  return {
    width: Math.max(MIN_BOX.width, Math.round(box.width * scale)),
    height: Math.max(MIN_BOX.height, Math.round(box.height * scale)),
  };
};

export const videoBox = (file: ChatFile): Box => {
  if (file.imageSize === null) {
    return file.deletedAt === null ? UNSIZED_BOX : TOMBSTONE_BOX;
  }
  return atLeastMinBox(fitBox(file.imageSize, MAX_BOX));
};
