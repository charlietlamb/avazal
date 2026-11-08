import { createSocket } from "node:dgram";
import { getServers } from "node:dns";
import { isIPv6, Socket } from "node:net";
import { Config, Effect, Layer, Random } from "effect";
import type { DnsRecordType } from "../../domain/dns/dns";
import {
  decodeAnswer,
  encodeQuery,
  type WireType,
} from "../../domain/dns/dns-wire";
import { DnsLookupFailed } from "../../domain/errors";
import { DnsResolver } from "../../ports/dns-resolver";

const DNS_PORT = 53;
const MAX_ID = 65_536;

const WIRE_TYPES: Record<DnsRecordType, readonly WireType[]> = {
  txt: ["txt"],
  mx: ["mx"],
  a: ["a", "aaaa"],
};

const failure = (host: string, reason: string) =>
  new DnsLookupFailed({ host, reason });

const udpExchange = (server: string, query: Buffer, host: string) =>
  Effect.acquireUseRelease(
    Effect.sync(() => createSocket(isIPv6(server) ? "udp6" : "udp4")),
    (socket) =>
      Effect.async<Buffer, DnsLookupFailed>((resume) => {
        socket.once("message", (message) => resume(Effect.succeed(message)));
        socket.once("error", (error) =>
          resume(Effect.fail(failure(host, error.message)))
        );
        socket.send(query, DNS_PORT, server);
      }),
    (socket) => Effect.sync(() => socket.close())
  );

const framedLength = (received: Buffer) =>
  received.length >= 2
    ? 2 + received.readUInt16BE(0)
    : Number.POSITIVE_INFINITY;

const tcpExchange = (server: string, query: Buffer, host: string) =>
  Effect.acquireUseRelease(
    Effect.sync(() => new Socket()),
    (socket) =>
      Effect.async<Buffer, DnsLookupFailed>((resume) => {
        const chunks: Buffer[] = [];
        const framed = Buffer.alloc(2 + query.length);
        framed.writeUInt16BE(query.length, 0);
        query.copy(framed, 2);
        socket.on("data", (chunk) => {
          chunks.push(Buffer.from(chunk));
          const received = Buffer.concat(chunks);
          if (received.length >= framedLength(received)) {
            resume(
              Effect.succeed(received.subarray(2, framedLength(received)))
            );
          }
        });
        socket.once("error", (error) =>
          resume(Effect.fail(failure(host, error.message)))
        );
        socket.connect(DNS_PORT, server, () => socket.write(framed));
      }),
    (socket) => Effect.sync(() => socket.destroy())
  );

export const SystemDnsResolverLive = Layer.effect(
  DnsResolver,
  Effect.gen(function* () {
    const timeout = yield* Config.integer("DNS_RESOLVER_TIMEOUT_MS").pipe(
      Config.withDefault(3000)
    );
    const servers = getServers();

    const ask = (server: string, host: string, type: WireType) =>
      Effect.gen(function* () {
        const id = yield* Random.nextIntBetween(0, MAX_ID);
        const query = encodeQuery(id, host, type);
        const first = decodeAnswer(
          yield* udpExchange(server, query, host),
          id,
          type
        );
        const answer =
          first._tag === "Truncated"
            ? decodeAnswer(yield* tcpExchange(server, query, host), id, type)
            : first;
        if (answer._tag === "Records") {
          return answer.values;
        }
        return yield* failure(
          host,
          answer._tag === "Failed" ? `rcode ${answer.rcode}` : "truncated"
        );
      }).pipe(
        Effect.timeoutFail({
          duration: timeout,
          onTimeout: () => failure(host, "ETIMEOUT"),
        })
      );

    const query = (host: string, type: WireType) =>
      Effect.firstSuccessOf(
        servers.length === 0
          ? [Effect.fail(failure(host, "no DNS servers configured"))]
          : servers.map((server) => ask(server, host, type))
      );

    return DnsResolver.of({
      resolve: (type, host) =>
        Effect.forEach(WIRE_TYPES[type], (wire) => query(host, wire)).pipe(
          Effect.map((answers) => answers.flat()),
          Effect.withSpan("DnsResolver.resolve"),
          Effect.annotateLogs({ host, type })
        ),
    });
  })
);
