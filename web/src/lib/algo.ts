// Browser-side Algorand helpers: address encoding and tx-type summaries.
//
// An Algorand address is base32(pubkey || checksum) where checksum =
// last 4 bytes of SHA-512/256(pubkey). Length: 58 chars, no padding.

import type { B64, SignedTxn, Txn } from "./types";

const B32_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function isB64(v: unknown): v is B64 {
  return !!v && typeof v === "object" && "_b64" in (v as object) &&
    typeof (v as B64)._b64 === "string";
}

export function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0, value = 0, out = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i]!;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHA[(value >>> (bits - 5)) & 0x1f];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHA[(value << (5 - bits)) & 0x1f];
  return out;
}

import { sha512_256 } from "js-sha512";

export function pubkeyToAddress(pubkey: Uint8Array): string {
  if (pubkey.length !== 32) return "";
  const digest = new Uint8Array(sha512_256.arrayBuffer(pubkey));
  const checksum = digest.slice(28, 32);
  const concat = new Uint8Array(36);
  concat.set(pubkey, 0);
  concat.set(checksum, 32);
  return base32Encode(concat).slice(0, 58);
}

export function addrFromB64(v: unknown): string {
  if (!isB64(v)) return "";
  return pubkeyToAddress(b64ToBytes(v._b64));
}

export function shortAddr(addr: string): string {
  if (!addr) return "";
  return addr.length > 16 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

const TYPE_LABEL: Record<string, string> = {
  pay: "PAY",
  axfer: "ASA",
  appl: "APP",
  acfg: "ACFG",
  afrz: "AFRZ",
  keyreg: "KEY",
  stpf: "STPF",
};

export function txTypeLabel(t?: string): string {
  return (t && TYPE_LABEL[t]) ?? (t ? t.toUpperCase() : "?");
}

export function txnInner(s: SignedTxn): Txn | undefined {
  return s.txn;
}

export function summarizeTxn(s: SignedTxn): string {
  const t = s.txn;
  if (!t) return "(no inner txn)";
  switch (t.type) {
    case "pay": {
      const from = shortAddr(addrFromB64(t.snd));
      const to = shortAddr(addrFromB64(t.rcv));
      return `${from} → ${to}  ${microToAlgo(t.amt ?? 0)} A`;
    }
    case "axfer": {
      const from = shortAddr(addrFromB64(t.snd));
      const to = shortAddr(addrFromB64(t.arcv));
      return `${from} → ${to}  asa#${t.xaid ?? "?"}  ${(t.aamt ?? 0).toString()}`;
    }
    case "appl": {
      const from = shortAddr(addrFromB64(t.snd));
      return `${from}  app#${t.apid ?? "(create)"}`;
    }
    case "acfg": {
      const from = shortAddr(addrFromB64(t.snd));
      return `${from}  asset cfg`;
    }
    case "keyreg": {
      const from = shortAddr(addrFromB64(t.snd));
      return `${from}  key reg`;
    }
    default:
      return JSON.stringify(t).slice(0, 120);
  }
}

function microToAlgo(micro: string | number): string {
  const n = typeof micro === "number" ? micro : Number(micro);
  if (!Number.isFinite(n)) return String(micro);
  return (n / 1_000_000).toFixed(6);
}
