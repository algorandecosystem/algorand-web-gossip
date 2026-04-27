// Space-Saving streaming top-K (Metwally et al., 2005).
//
// Maintains at most `capacity` (key, count) pairs. On a hit we increment;
// on a miss with full capacity we evict the current min, keep its count,
// and assign it to the new key (count+1). For capacity >> k the top-k
// returned is exact for any item whose true frequency exceeds N/capacity.

export interface TopKEntry {
  key: string;
  count: number;
}

export class TopK {
  private counters = new Map<string, number>();
  constructor(private capacity: number) {}

  add(key: string): void {
    const cur = this.counters.get(key);
    if (cur !== undefined) {
      this.counters.set(key, cur + 1);
      return;
    }
    if (this.counters.size < this.capacity) {
      this.counters.set(key, 1);
      return;
    }
    let minKey = "";
    let minCount = Infinity;
    for (const [k, v] of this.counters) {
      if (v < minCount) { minCount = v; minKey = k; }
    }
    this.counters.delete(minKey);
    this.counters.set(key, minCount + 1);
  }

  top(k: number): TopKEntry[] {
    const arr: TopKEntry[] = Array.from(
      this.counters,
      ([key, count]) => ({ key, count }),
    );
    arr.sort((a, b) => b.count - a.count);
    if (arr.length > k) arr.length = k;
    return arr;
  }

  clear(): void {
    this.counters.clear();
  }
}
