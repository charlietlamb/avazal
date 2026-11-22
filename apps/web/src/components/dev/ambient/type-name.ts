import type { MessageType } from "@avazal/schema/ambient/classification";

export const typeName = (type: MessageType) => type.replace("_", " ");
