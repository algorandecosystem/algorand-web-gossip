// Direct browser <-> gateway <-> Algorand relay stream.
// We speak the relay's wire protocol ourselves: send MessageOfInterest on
// open, then split tag/payload on each binary frame and msgpack-decode TX.

import { Tag, decodeTxPayload, encodeMessageOfInterest, splitTag } from "./protocol";
import { sanitize } from "./sanitize";
import type { DecodedTxnMessage, RelayMessage, RelayStatusMessage, SignedTxn } from "./types";

export interface StreamOptions {
  url: string;                       // wss://mainnet-gw.4160.nodely.dev/v1/<genesis>/gossip
  tags?: readonly string[];          // tags to subscribe to (default: TX)
  onMessage: (msg: RelayMessage) => void;
}

const DEFAULT_TAGS = [Tag.Txn] as const;

export function startStream({ url, tags = DEFAULT_TAGS, onMessage }: StreamOptions): () => void {
  let ws: WebSocket | null = null;
  let stopped = false;
  let backoff = 500;

  const status = (state: RelayStatusMessage["state"], detail?: string) =>
    onMessage({ type: "status", state, detail });

  const connect = () => {
    if (stopped) return;
    status("connecting", url);

    let sock: WebSocket;
    try {
      sock = new WebSocket(url);
    } catch (err) {
      status("error", (err as Error).message);
      schedule();
      return;
    }
    sock.binaryType = "arraybuffer";
    ws = sock;

    sock.onopen = () => {
      backoff = 500;
      status("open");
      try {
        sock.send(encodeMessageOfInterest(tags));
      } catch (err) {
        status("error", `send MI: ${(err as Error).message}`);
      }
    };

    sock.onmessage = (ev) => {
      // Algorand relay frames are always binary.
      if (typeof ev.data === "string") return;
      const buf = new Uint8Array(ev.data as ArrayBuffer);
      const { tag, payload } = splitTag(buf);
      if (tag !== Tag.Txn) return;
      try {
        const decoded = decodeTxPayload(payload);
        const msg: DecodedTxnMessage = {
          type: "txn",
          receivedAt: Date.now(),
          txns: decoded.map(sanitize) as SignedTxn[],
        };
        onMessage(msg);
      } catch (err) {
        status("error", `decode: ${(err as Error).message}`);
      }
    };

    sock.onerror = () => status("error", "ws error");

    sock.onclose = (ev) => {
      status("closed", `code=${ev.code}${ev.reason ? ` ${ev.reason}` : ""}`);
      schedule();
    };
  };

  const schedule = () => {
    if (stopped) return;
    const delay = backoff;
    backoff = Math.min(backoff * 2, 15_000);
    setTimeout(connect, delay);
  };

  connect();

  return () => {
    stopped = true;
    ws?.close();
  };
}
