"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { startStream } from "@/lib/stream";
import { addrFromB64, shortAddr, summarizeTxn, txTypeLabel } from "@/lib/algo";
import { TopK, type TopKEntry } from "@/lib/topk";
import type { DecodedTxnMessage, RelayMessage, RelayStatusMessage, SignedTxn, Txn } from "@/lib/types";

interface Row {
  id: number;
  receivedAt: number;
  txn: SignedTxn;
}

const DEFAULT_URL =
  process.env.NEXT_PUBLIC_RELAY_WS ??
  "wss://mainnet-gw.4160.nodely.dev/v1/mainnet-v1.0/gossip";
const MAX_ROWS = 10;
const TOPK_CAPACITY = 256;
const TOPK_DISPLAY = 10;

function appKey(t: Txn): string | null {
  if (t.type !== "appl") return null;
  const id = t.apid;
  if (id === undefined || id === 0 || id === "0") return null;
  return String(id);
}

function assetKey(t: Txn): string | null {
  let id: unknown;
  switch (t.type) {
    case "axfer": id = t.xaid; break;
    case "acfg":  id = (t as Record<string, unknown>).caid; break;
    case "afrz":  id = (t as Record<string, unknown>).faid; break;
    default: return null;
  }
  if (id === undefined || id === 0 || id === "0") return null;
  return String(id);
}

export default function TxStream() {
  const [url, setUrl] = useState(DEFAULT_URL);
  const [running, setRunning] = useState(true);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState<RelayStatusMessage>({
    type: "status",
    state: "connecting",
  });
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState(0);
  const [rate, setRate] = useState(0);
  const [topApps, setTopApps] = useState<TopKEntry[]>([]);
  const [topAssets, setTopAssets] = useState<TopKEntry[]>([]);
  const [topSenders, setTopSenders] = useState<TopKEntry[]>([]);
  const idRef = useRef(0);
  const recentRef = useRef<number[]>([]);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const appsRef = useRef(new TopK(TOPK_CAPACITY));
  const assetsRef = useRef(new TopK(TOPK_CAPACITY));
  const sendersRef = useRef(new TopK(TOPK_CAPACITY));

  useEffect(() => {
    if (!running) return;
    const stop = startStream({
      url,
      onMessage: (msg: RelayMessage) => {
        if (msg.type === "status") {
          setStatus(msg);
          return;
        }
        const txMsg = msg as DecodedTxnMessage;
        const now = Date.now();
        recentRef.current.push(now);
        const cutoff = now - 5_000;
        while (recentRef.current.length && recentRef.current[0]! < cutoff) {
          recentRef.current.shift();
        }
        setRate(recentRef.current.length / 5);
        setCount((c) => c + txMsg.txns.length);
        for (const s of txMsg.txns) {
          const t = s.txn;
          if (!t) continue;
          const a = appKey(t);    if (a) appsRef.current.add(a);
          const x = assetKey(t);  if (x) assetsRef.current.add(x);
          const addr = addrFromB64(t.snd);
          if (addr) sendersRef.current.add(addr);
        }
        setTopApps(appsRef.current.top(TOPK_DISPLAY));
        setTopAssets(assetsRef.current.top(TOPK_DISPLAY));
        setTopSenders(sendersRef.current.top(TOPK_DISPLAY));
        if (pausedRef.current) return;
        setRows((prev) => {
          const next = prev.slice();
          for (const t of txMsg.txns) {
            next.unshift({ id: idRef.current++, receivedAt: txMsg.receivedAt, txn: t });
          }
          if (next.length > MAX_ROWS) next.length = MAX_ROWS;
          return next;
        });
      },
    });
    return stop;
  }, [url, running]);

  const filtered = useMemo(() => {
    if (!filter) return rows;
    const f = filter.toLowerCase();
    return rows.filter((r) => {
      const t = r.txn.txn?.type ?? "";
      if (t.toLowerCase().includes(f)) return true;
      const summary = summarizeTxn(r.txn).toLowerCase();
      return summary.includes(f);
    });
  }, [rows, filter]);

  return (
    <>
      <header>
        <h1>Algorand gossip stream</h1>
        <span className={statusClass(status.state)}>
          ● {status.state}{status.detail ? ` — ${status.detail}` : ""}
        </span>
      </header>

      <div className="controls">
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          spellCheck={false}
        />
        <button onClick={() => setRunning((r) => !r)}>
          {running ? "Disconnect" : "Connect"}
        </button>
        <button onClick={() => setPaused((p) => !p)}>
          {paused ? "Resume" : "Pause"}
        </button>
        <button onClick={() => {
          setRows([]);
          appsRef.current.clear();
          assetsRef.current.clear();
          sendersRef.current.clear();
          setTopApps([]);
          setTopAssets([]);
          setTopSenders([]);
        }}>Clear</button>
        <input
          type="text"
          placeholder="filter (pay, axfer, address fragment…)"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <div className="metrics">
          <span><b>{count}</b> txns</span>
          <span><b>{rate.toFixed(1)}</b>/s</span>
          <span><b>{rows.length}</b> shown</span>
        </div>
      </div>

      <div className="topk-grid">
        <TopKTable title="Top apps"    rows={topApps}    fmt={(k) => `app#${k}`} />
        <TopKTable title="Top assets"  rows={topAssets}  fmt={(k) => `asa#${k}`} />
        <TopKTable title="Top senders" rows={topSenders} fmt={shortAddr} />
      </div>

      <div role="list">
        {filtered.map((r) => (
          <TxRow key={r.id} row={r} />
        ))}
        {filtered.length === 0 && (
          <div style={{ color: "var(--muted)", padding: 16 }}>
            Waiting for transactions…
          </div>
        )}
      </div>
    </>
  );
}

function TxRow({ row }: { row: Row }) {
  const t = row.txn.txn;
  const type = txTypeLabel(t?.type);
  const ts = new Date(row.receivedAt).toLocaleTimeString();
  const summary = useMemo(() => summarizeTxn(row.txn), [row.txn]);
  const sizeApprox = JSON.stringify(row.txn).length;
  return (
    <div className="tx-row" role="listitem">
      <span className="ts">{ts}</span>
      <span className="type">{type}</span>
      <span className="summary" title={summary}>{summary}</span>
      <span className="size">{sizeApprox}b</span>
      <details className="raw">
        <summary>raw</summary>
        <pre>{JSON.stringify(row.txn, null, 2)}</pre>
      </details>
    </div>
  );
}

function TopKTable({
  title,
  rows,
  fmt,
}: {
  title: string;
  rows: TopKEntry[];
  fmt: (key: string) => string;
}) {
  return (
    <div className="topk">
      <div className="topk-title">{title}</div>
      {rows.length === 0 ? (
        <div className="topk-empty">—</div>
      ) : (
        <ol className="topk-list">
          {rows.map((r) => (
            <li key={r.key}>
              <span className="topk-key" title={r.key}>{fmt(r.key)}</span>
              <span className="topk-count">{r.count}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function statusClass(state: RelayStatusMessage["state"]): string {
  switch (state) {
    case "open": return "status ok";
    case "connecting": return "status warn";
    case "closed":
    case "error":
    default: return "status err";
  }
}
