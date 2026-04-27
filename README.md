# algo-web-gossip

A browser-only demo that taps the Algorand mainnet **gossip network directly
from a web page** — no backend, no proxy, no algod, no indexer. The SPA opens a
secure WebSocket to a public Algorand relay, speaks the relay's native wire
protocol, and renders unconfirmed transactions as they propagate across the
network.

**Live demo:** https://algorand-web-gossip.vercel.app/

## What this demonstrates

- **Browser ↔ relay, end to end.** A static Next.js SPA opens a `wss://`
  connection straight to an Algorand relay and joins gossip as a read-only
  peer. There is no server-side component in this repository — the page is
  exported to plain HTML/JS and served by nginx.
- **The Algorand wire protocol, in TypeScript.** [web/src/lib/protocol.ts](web/src/lib/protocol.ts)
  implements the 2-byte ASCII tag framing, `MessageOfInterest` topic encoding
  (uvarint key/value pairs, *not* msgpack), and the `TX` payload format
  (a concatenated stream of msgpack-encoded `SignedTxn`s — not a msgpack
  array). [web/src/lib/stream.ts](web/src/lib/stream.ts) drives the socket:
  send `MI` on open, decode every `TX` frame, reconnect with backoff.
- **Live mempool view.** [web/src/components/TxStream.tsx](web/src/components/TxStream.tsx)
  shows a rolling list of recent txns, a 5-second sliding TPS rate, and
  Top-K tables for apps, ASAs, and senders observed on the gossip feed.

## Why a public WSS relay matters

Algorand relays normally accept gossip connections over plaintext WebSocket on
port 4160. Browsers cannot open `ws://` from an `https://` origin (mixed
content), and the public relay set does not terminate TLS — so the gossip
network has historically been unreachable from a web page without running your
own TLS-terminating proxy.

**`mainnet-gw.4160.nodely.dev` is the only permissionless Algorand relay that
accepts secure WebSocket (`wss://`) connections from web browsers.** It is
sponsored and operated by [Nodely](https://nodely.io) and makes demos like
this one possible without each developer hosting their own gateway.

The default endpoint used by the SPA:

```
wss://mainnet-gw.4160.nodely.dev/v1/mainnet-v1.0/gossip
```

Override via `NEXT_PUBLIC_RELAY_WS` (see [.env.example](.env.example)) or by
typing a different URL into the input at the top of the page.

## Running it

```sh
# local dev (Bun + Next.js dev server)
make dev

# or, containerised
cp .env.example .env
make up        # builds the static export and serves it on $WEB_PORT (default 3000)
```

Open http://localhost:3000 — within a couple of seconds you should see live
mainnet transactions scrolling in.

## Layout

- [web/src/lib/protocol.ts](web/src/lib/protocol.ts) — tag framing,
  `MessageOfInterest` encoder, `TX` payload decoder.
- [web/src/lib/stream.ts](web/src/lib/stream.ts) — WebSocket lifecycle and
  reconnection.
- [web/src/lib/algo.ts](web/src/lib/algo.ts), [sanitize.ts](web/src/lib/sanitize.ts),
  [topk.ts](web/src/lib/topk.ts), [types.ts](web/src/lib/types.ts) — address
  helpers, BigInt-safe sanitisation for rendering, streaming Top-K, and the
  `SignedTxn` types we care about.
- [web/src/components/TxStream.tsx](web/src/components/TxStream.tsx) — UI.
