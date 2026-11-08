import { Option, Schema } from "effect";
import {
  createListeners,
  type ExternalStore,
} from "@/lib/storage/external-store";

export const storedSchema = <A, I>(
  key: string,
  schema: Schema.Schema<A, I>,
  fallback: A
) => {
  const decode = Schema.decodeUnknownOption(Schema.parseJson(schema));
  const encode = Schema.encodeSync(Schema.parseJson(schema));
  return {
    read: (): A => {
      try {
        const stored = localStorage.getItem(key);
        return stored === null
          ? fallback
          : Option.getOrElse(decode(stored), () => fallback);
      } catch {
        return fallback;
      }
    },
    write: (value: A) => {
      try {
        localStorage.setItem(key, encode(value));
      } catch {
        return;
      }
    },
  };
};

export const storedStore = <A, I>(
  key: string,
  schema: Schema.Schema<A, I>,
  fallback: A
): ExternalStore<A> => {
  const stored = storedSchema(key, schema, fallback);
  const { notify, subscribe } = createListeners();
  let loaded = false;
  let value = fallback;
  const get = () => {
    if (!loaded) {
      value = stored.read();
      loaded = true;
    }
    return value;
  };
  return {
    get,
    serverValue: fallback,
    set: (next) => {
      if (Object.is(next, get())) {
        return;
      }
      value = next;
      stored.write(next);
      notify();
    },
    subscribe,
  };
};
