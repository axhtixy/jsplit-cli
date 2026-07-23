import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatShardName, parseShardCount, planShards } from '../src/plan.ts';
import { scanLineBytes, splitFile } from '../src/split.ts';
import { main } from '../src/cli.ts';

function tempDir(run: (dir: string) => Promise<void>): () => Promise<void> {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jsplit-'));
    try {
      await run(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

test('planShards spreads equal lines evenly', () => {
  const plan = planShards(new Array(100).fill(10), 4);
  assert.equal(plan.shardCount, 4);
  assert.deepEqual(plan.bytesPerShard, [250, 250, 250, 250]);
  assert.deepEqual([...new Set(plan.assignments)], [0, 1, 2, 3]);
});

test('planShards clamps the shard count to the line count', () => {
  const plan = planShards([4, 4, 4], 8);
  assert.equal(plan.shardCount, 3);
});

test('planShards rejects zero shards', () => {
  assert.throws(() => planShards([4], 0), RangeError);
});

test('formatShardName pads the index', () => {
  assert.equal(formatShardName(0), 'part-00001.jsonl');
  assert.equal(formatShardName(41), 'part-00042.jsonl');
});

test('parseShardCount rejects non-positive input', () => {
  assert.equal(parseShardCount('6'), 6);
  assert.throws(() => parseShardCount('0'), RangeError);
  assert.throws(() => parseShardCount('four'), RangeError);
});

test('scanLineBytes keeps a final line without newline', tempDir(async (dir) => {
  const input = join(dir, 'input.jsonl');
  writeFileSync(input, 'one\ntwo\nthree');
  assert.deepEqual(await scanLineBytes(input), [4, 4, 5]);
}));

test('splitFile rebuilds the input from its shards', tempDir(async (dir) => {
  const input = join(dir, 'archive.jsonl');
  const body = Array.from({ length: 40 }, (_, i) => JSON.stringify({ id: i, tag: 'log-archive' }));
  writeFileSync(input, `${body.join('\n')}\n`);
  const results = await splitFile(input, 4, join(dir, 'parts'));
  assert.equal(results.length, 4);
  const rebuilt = results.map((result) => readFileSync(result.path, 'utf8')).join('');
  assert.equal(rebuilt, `${body.join('\n')}\n`);
  assert.ok(results.every((result) => result.lines > 0));
}));

test('main reports usage errors with exit code 2', async () => {
  assert.equal(await main([]), 2);
  assert.equal(await main(['archive.jsonl', '--shards', '0']), 2);
});
