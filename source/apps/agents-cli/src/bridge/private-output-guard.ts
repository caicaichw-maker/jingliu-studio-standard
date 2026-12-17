import { BridgeRequestError } from './contracts.js';

type State = { next: Map<string, number>; fail: number; depth: number; blocked: boolean };
const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' });
const canonical = (value: string) => [...segmenter.segment(value)].map(part => part.segment.normalize('NFKC').toLowerCase().replace(/\s+/g, '')).join('');

/** Hold only text that can still complete a protected passage; inspect before emitting. */
export class PrivateOutputGuard {
  private pending = '';
  private readonly states: State[] = [{ next: new Map(), fail: 0, depth: 0, blocked: false }];
  constructor(prompt: string) {
    for (const line of prompt.split('\n')) {
      const pattern = canonical(line);
      if (pattern.length < 80) continue;
      let node = 0;
      for (const ch of pattern) {
        let next = this.states[node].next.get(ch);
        if (next === undefined) {
          next = this.states.length;
          this.states.push({ next: new Map(), fail: 0, depth: this.states[node].depth + ch.length, blocked: false });
          this.states[node].next.set(ch, next);
        }
        node = next;
      }
      this.states[node].blocked = true;
    }
    const queue = [...this.states[0].next.values()];
    for (let index = 0; index < queue.length; index++) {
      const node = queue[index];
      for (const [ch, child] of this.states[node].next) {
        let failure = this.states[node].fail;
        while (failure && !this.states[failure].next.has(ch)) failure = this.states[failure].fail;
        this.states[child].fail = this.states[failure].next.get(ch) ?? 0;
        this.states[child].blocked ||= this.states[this.states[child].fail].blocked;
        queue.push(child);
      }
    }
  }
  push(delta: string, final = false): string {
    this.pending += delta;
    if (this.pending.length > 1_000_000) throw new BridgeRequestError('输出检查缓冲过大', 'output_withheld', 502);
    const segments = [...segmenter.segment(this.pending)];
    // One complete grapheme stays buffered so NFKC cannot change across transport chunks.
    const count = final ? segments.length : Math.max(0, segments.length - 1);
    let state = 0, processed = 0;
    const offsets: number[] = [];
    for (let i = 0; i < count; i++) {
      const part = segments[i], normalized = canonical(part.segment);
      for (const ch of normalized) {
        while (state && !this.states[state].next.has(ch)) state = this.states[state].fail;
        state = this.states[state].next.get(ch) ?? 0;
        for (let n = 0; n < ch.length; n++) offsets.push(part.index);
        if (this.states[state].blocked) throw new BridgeRequestError('输出包含受保护指令', 'output_withheld', 502);
      }
      processed = part.index + part.segment.length;
    }
    const held = this.states[state].depth;
    const boundary = !final && held ? offsets[offsets.length - held] ?? 0 : processed;
    const safe = this.pending.slice(0, boundary);
    this.pending = this.pending.slice(boundary);
    return safe;
  }
}
