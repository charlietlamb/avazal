# Log empty states

See [Log · empty states in Paper](https://app.paper.design/file/01M8Z6DZS7FB74MRE855AEDH5M/p-1-0?node=BYX-2).

The Log keeps its header, live indicator and toolbar in place. An empty response from `events.search` replaces only the event list. In order:

- With a search term or Source/Person filters: **No events match these filters.** Clear those filters without changing the date range or closing an open event.
- With an unfiltered Log and a successful, empty `sources.list`: **No sources connected yet.** Open the existing Sources picker, which owns connection and authorization.
- Otherwise: **No events in this date range.** Offer **Show this month** if the Log is not already showing its widest range. This state makes no assumptions about the workspace's event history, even if source discovery is unavailable.

The source socket, flat trace and filter lens are decorative line art made from the Ledger's neutral theme tokens. Event loading, errors and live updates continue to use the existing Log paths.
