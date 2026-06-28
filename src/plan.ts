export interface ShardPlan {
  shardCount: number;
  assignments: number[];
  bytesPerShard: number[];
}

export const DEFAULT_SHARDS = 4;

export function formatShardName(index: number): string {
  return `part-${String(index + 1).padStart(5, '0')}.jsonl`;
}

export function parseShardCount(raw: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`shard count must be a positive integer, got "${raw}"`);
  }
  return value;
}

export function planShards(lineBytes: number[], requested: number): ShardPlan {
  if (!Number.isInteger(requested) || requested < 1) {
    throw new RangeError('shard count must be a positive integer');
  }
  for (const size of lineBytes) {
    if (!Number.isInteger(size) || size < 0) {
      throw new RangeError(`line sizes must be non-negative integers, got ${size}`);
    }
  }
  const total = lineBytes.reduce((sum, size) => sum + size, 0);
  const shardCount = Math.max(1, Math.min(requested, lineBytes.length));
  const target = total / shardCount;
  const assignments: number[] = [];
  const bytesPerShard = new Array<number>(shardCount).fill(0);
  let current = 0;
  for (let i = 0; i < lineBytes.length; i += 1) {
    const size = lineBytes[i];
    assignments.push(current);
    bytesPerShard[current] += size;
    const linesLeft = lineBytes.length - i - 1;
    const shardsLeft = shardCount - current - 1;
    if (shardsLeft > 0 && bytesPerShard[current] >= target && linesLeft > shardsLeft) {
      current += 1;
    }
  }
  return { shardCount, assignments, bytesPerShard };
}
