import { BlockList, isIP } from "node:net";
import { Option, Schema } from "effect";

export class ImageUnavailable extends Schema.TaggedError<ImageUnavailable>()(
  "ImageUnavailable",
  { reason: Schema.String }
) {}

export interface RemoteImage {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

const IMAGE_TYPES = new Set([
  "image/avif",
  "image/bmp",
  "image/gif",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/vnd.microsoft.icon",
  "image/webp",
  "image/x-icon",
]);

const PRIVATE_V4 = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const;

const PRIVATE_V6 = [
  ["::", 128],
  ["::1", 128],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const;

const blocked = new BlockList();
for (const [network, prefix] of PRIVATE_V4) {
  blocked.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of PRIVATE_V6) {
  blocked.addSubnet(network, prefix, "ipv6");
}

const embedsV4 = new BlockList();
embedsV4.addSubnet("::ffff:0:0", 96, "ipv6");
embedsV4.addSubnet("64:ff9b::", 96, "ipv6");

const DOTTED_TAIL = /:(\d+\.\d+\.\d+\.\d+)$/;

const lastHextets = (address: string) =>
  address
    .split("::")
    .at(-1)
    ?.split(":")
    .filter(Boolean)
    .slice(-2)
    .map((group) => Number.parseInt(group, 16))
    .reverse() ?? [];

const embeddedV4 = (address: string) => {
  const dotted = DOTTED_TAIL.exec(address)?.[1];
  if (dotted) {
    return dotted;
  }
  const [low = 0, high = 0] = lastHextets(address);
  return [high, low]
    .flatMap((hextet) => [Math.floor(hextet / 256), hextet % 256])
    .join(".");
};

export const isPublicAddress = (address: string): boolean => {
  const family = isIP(address);
  if (family === 6 && embedsV4.check(address, "ipv6")) {
    return isPublicAddress(embeddedV4(address));
  }
  if (family === 0) {
    return false;
  }
  return !blocked.check(address, family === 4 ? "ipv4" : "ipv6");
};

export const imageUrl = (raw: string, base?: URL): Option.Option<URL> =>
  Option.liftThrowable(() => new URL(raw.trim(), base))().pipe(
    Option.filter(
      (url) =>
        (url.protocol === "https:" || url.protocol === "http:") &&
        url.username === "" &&
        url.password === ""
    )
  );

export const imageType = (header: string | null): Option.Option<string> =>
  Option.fromNullable(header?.split(";")[0]?.trim().toLowerCase()).pipe(
    Option.filter((type) => IMAGE_TYPES.has(type))
  );
