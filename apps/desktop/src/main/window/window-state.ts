import { readFileSync } from "node:fs";
import { WindowTheme } from "@avazal/schema/desktop/desktop";
import { Either, Option, Schema } from "effect";

const WindowState = Schema.Struct({
  bounds: Schema.optional(
    Schema.Struct({
      x: Schema.Number,
      y: Schema.Number,
      width: Schema.Number,
      height: Schema.Number,
    })
  ),
  maximized: Schema.optional(Schema.Boolean),
  zoomLevel: Schema.optional(Schema.Number),
});

export type WindowState = typeof WindowState.Type;

const decodeState = Schema.decodeUnknownOption(Schema.parseJson(WindowState));

export const readWindowState = (file: string): WindowState =>
  Either.getRight(Either.try(() => readFileSync(file, "utf8"))).pipe(
    Option.flatMap(decodeState),
    Option.getOrElse((): WindowState => ({}))
  );

const decodeTheme = Schema.decodeUnknownOption(Schema.parseJson(WindowTheme));

export const readWindowTheme = (file: string): WindowTheme | null =>
  Either.getRight(Either.try(() => readFileSync(file, "utf8"))).pipe(
    Option.flatMap(decodeTheme),
    Option.getOrNull
  );
