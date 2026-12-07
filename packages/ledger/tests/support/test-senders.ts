import { BrandLookup } from "@avazal/brand/brand-lookup";
import { Effect, Layer, Option } from "effect";
import { SenderNamesBase } from "../../src/sources/generic/sender/sender-names";

const brandTitle = (domain: string) =>
  domain.charAt(0).toUpperCase() + domain.slice(1, domain.indexOf("."));

export const brandLogo = (domain: string) => `https://logos.test/${domain}.png`;

const BrandLookupTest = Layer.succeed(
  BrandLookup,
  BrandLookup.of({
    lookup: (domain) =>
      Effect.succeed(
        Option.some({
          title: brandTitle(domain),
          logo: brandLogo(domain),
          darkLogo: null,
          monochrome: null,
        })
      ),
  })
);

export const SenderNamesTest = SenderNamesBase.pipe(
  Layer.provide(BrandLookupTest)
);
