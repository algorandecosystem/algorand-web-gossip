// Algorand wire protocol — browser side.
//
// Frame layout: [2-byte ASCII tag][payload bytes]
// Most payloads are msgpack; tags are documented in
// github.com/algorand/go-algorand/protocol/tags.go

import { decodeMulti as msgpackDecodeMulti } from "@msgpack/msgpack";

export const Tag = {
  AgreementVote: "AV",
  MsgOfInterest: "MI",
  MsgDigestSkip: "MS",
  NetPrioResponse: "NP",
  Ping: "pi",
  PingReply: "pj",
  ProposalPayload: "PP",
  StateProofSig: "SP",
  TopicMsgResp: "TS",
  Txn: "TX",
  UniCatchupReq: "UC",
  UniEnsBlockReq: "UE",
  VoteBundle: "VB",
} as const;

export function splitTag(buf: Uint8Array): { tag: string; payload: Uint8Array } {
  if (buf.length < 2) return { tag: "", payload: buf };
  const tag = String.fromCharCode(buf[0]!, buf[1]!);
  return { tag, payload: buf.subarray(2) };
}

export function withTag(tag: string, payload: Uint8Array): Uint8Array {
  if (tag.length !== 2) throw new Error(`tag must be 2 bytes, got "${tag}"`);
  const out = new Uint8Array(2 + payload.length);
  out[0] = tag.charCodeAt(0);
  out[1] = tag.charCodeAt(1);
  out.set(payload, 2);
  return out;
}

// MessageOfInterest tells the relay which tags we want it to forward.
// Wire format is the relay's "Topics" binary encoding (NOT msgpack):
//   uvarint(topicCount)
//     uvarint(keyLen) keyBytes
//     uvarint(dataLen) dataBytes
// One topic: key="tags", data="TX,AV,..." (comma-joined tag list).
// See go-algorand/network/topics.go and msgOfInterest.go.
export function encodeMessageOfInterest(tags: readonly string[]): Uint8Array {
  const enc = new TextEncoder();
  const key = enc.encode("tags");
  const data = enc.encode(tags.join(","));
  const out: number[] = [];
  putUvarint(out, 1);
  putUvarint(out, key.length);
  for (const b of key) out.push(b);
  putUvarint(out, data.length);
  for (const b of data) out.push(b);
  return withTag(Tag.MsgOfInterest, Uint8Array.from(out));
}

function putUvarint(out: number[], n: number): void {
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n & 0x7f);
}

// A TX frame is a stream of concatenated msgpack-encoded SignedTxns (1..N),
// not a msgpack array — see go-algorand/data/txHandler.go decodeMsg().
export function decodeTxPayload(payload: Uint8Array): unknown[] {
  return Array.from(msgpackDecodeMulti(payload, { useBigInt64: true }));
}
