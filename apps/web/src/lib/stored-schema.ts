import { Option, Schema } from "effect";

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
