// Convert msgpack-decoded values into the JSON-friendly shape the rest of
// the UI expects: BigInt -> string, Uint8Array -> { _b64 }, recurse for
// arrays/objects, leave primitives alone.

export function sanitize(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === "bigint") return (value as bigint).toString();
  if (t === "number" || t === "string" || t === "boolean") return value;
  if (value instanceof Uint8Array) return { _b64: bytesToBase64(value) };
  if (Array.isArray(value)) return value.map(sanitize);
  if (t === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitize(v);
    }
    return out;
  }
  return String(value);
}

function bytesToBase64(b: Uint8Array): string {
  // btoa wants a binary string; chunk to avoid stack issues on big inputs.
  let s = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < b.length; i += CHUNK) {
    s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + CHUNK)));
  }
  return btoa(s);
}
