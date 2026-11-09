import { Schema } from "effect";

const Notifications = Schema.Struct({
  channels: Schema.optionalWith(
    Schema.Record({
      key: Schema.String,
      value: Schema.Struct({ muted: Schema.optional(Schema.Boolean) }),
    }),
    { default: () => ({}) }
  ),
});

/* users.prefs.get returns these prefs as a JSON string; setNotifications returns an object. */
export const NotificationPrefs = Schema.Union(
  Schema.parseJson(Notifications),
  Notifications
);
export type NotificationPrefs = typeof Notifications.Type;

export const mutedIn = (prefs: NotificationPrefs): readonly string[] =>
  Object.entries(prefs.channels)
    .filter(([, channel]) => channel.muted === true)
    .map(([id]) => id);
