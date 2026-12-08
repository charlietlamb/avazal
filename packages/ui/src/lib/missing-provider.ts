export class MissingProvider extends Error {
  readonly _tag = "MissingProvider";
  readonly provider: string;

  constructor({ message, provider }: { message: string; provider: string }) {
    super(message);
    this.name = this._tag;
    this.provider = provider;
  }
}
