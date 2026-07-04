import { createReadStream, createWriteStream, mkdirSync } from 'node:fs';
import { once } from 'node:events';
import { join } from 'node:path';
import { formatShardName, planShards, type ShardPlan } from './plan.ts';

export interface ShardResult {
  path: string;
  bytes: number;
  lines: number;
}

const CHUNK_SIZE = 64 * 1024;
const NEWLINE = 0x0a;

export async function* readLines(filePath: string): AsyncGenerator<Buffer> {
  const stream = createReadStream(filePath, { highWaterMark: CHUNK_SIZE });
  let carry = Buffer.alloc(0);
  for await (const chunk of stream) {
    const buffer = chunk as Buffer;
    let start = 0;
    for (let i = 0; i < buffer.length; i += 1) {
      if (buffer[i] !== NEWLINE) continue;
      const piece = buffer.subarray(start, i + 1);
      yield carry.length === 0 ? Buffer.from(piece) : Buffer.concat([carry, piece]);
      carry = Buffer.alloc(0);
      start = i + 1;
    }
    if (start < buffer.length) {
      const rest = Buffer.from(buffer.subarray(start));
      carry = carry.length === 0 ? rest : Buffer.concat([carry, rest]);
    }
  }
  if (carry.length > 0) yield carry;
}

export async function scanLineBytes(filePath: string): Promise<number[]> {
  const sizes: number[] = [];
  for await (const line of readLines(filePath)) {
    sizes.push(line.length);
  }
  return sizes;
}

export async function writeShards(
  filePath: string,
  plan: ShardPlan,
  outDir: string,
): Promise<ShardResult[]> {
  mkdirSync(outDir, { recursive: true });
  const results: ShardResult[] = plan.bytesPerShard.map((_, index) => ({
    path: join(outDir, formatShardName(index)),
    bytes: 0,
    lines: 0,
  }));
  const streams = results.map((entry) => createWriteStream(entry.path));
  let lineIndex = 0;
  for await (const line of readLines(filePath)) {
    const target = plan.assignments[lineIndex];
    if (target === undefined) {
      throw new Error(`input has more lines than planned (line ${lineIndex + 1})`);
    }
    const stream = streams[target];
    if (!stream.write(line)) {
      await once(stream, 'drain');
    }
    results[target].bytes += line.length;
    results[target].lines += 1;
    lineIndex += 1;
  }
  if (lineIndex !== plan.assignments.length) {
    throw new Error(`input has ${lineIndex} lines but plan expects ${plan.assignments.length}`);
  }
  await Promise.all(
    streams.map(
      (stream) =>
        new Promise<void>((resolve, reject) => {
          stream.once('error', reject);
          stream.end(() => resolve());
        }),
    ),
  );
  return results;
}

export async function splitFile(
  filePath: string,
  shardCount: number,
  outDir: string,
): Promise<ShardResult[]> {
  const lineBytes = await scanLineBytes(filePath);
  const plan = planShards(lineBytes, shardCount);
  return writeShards(filePath, plan, outDir);
}
