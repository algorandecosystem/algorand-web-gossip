// Mirror of proxy/src/relay.ts message shapes (kept narrow on the client).

export interface DecodedTxnMessage {
  type: "txn";
  receivedAt: number;
  txns: SignedTxn[];
}

export interface RelayStatusMessage {
  type: "status";
  state: "connecting" | "open" | "closed" | "error";
  detail?: string;
}

export type RelayMessage = DecodedTxnMessage | RelayStatusMessage;

// Sanitized SignedTxn shape: BigInts -> string, Uint8Array -> { _b64 }.
// Algorand SignedTxn msgpack uses short keys: `txn` for the inner Txn,
// `sig` / `msig` / `lsig` for auth, `sgnr` for rekeyed signer.
export interface SignedTxn {
  txn?: Txn;
  sig?: B64;
  msig?: unknown;
  lsig?: unknown;
  sgnr?: B64;
  [key: string]: unknown;
}

export interface Txn {
  type?: string;          // "pay" | "axfer" | "appl" | "acfg" | "afrz" | "keyreg" | "stpf"
  snd?: B64;              // sender address (32-byte pubkey, base64)
  fee?: string | number;  // microalgos
  fv?: string | number;   // first valid round
  lv?: string | number;   // last valid round
  gh?: B64;               // genesis hash
  gen?: string;           // genesis id
  grp?: B64;              // group hash
  note?: B64;
  // pay
  rcv?: B64;
  amt?: string | number;
  close?: B64;
  // axfer
  xaid?: string | number;
  arcv?: B64;
  aamt?: string | number;
  asnd?: B64;
  aclose?: B64;
  // appl
  apid?: string | number;
  apan?: number;
  apaa?: B64[];
  apat?: B64[];
  apfa?: (string | number)[];
  apas?: (string | number)[];
  // generic catch-all
  [key: string]: unknown;
}

export interface B64 { _b64: string; }
