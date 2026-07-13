import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_SHARDS, parseShardCount } from './plan.ts';
import { splitFile } from './split.ts';

const HELP = `usage: jsplit <file.jsonl> [options]

Split a JSONL file into byte-balanced shards.

options:
  -n, --shards <count>  target shard count (default: ${DEFAULT_SHARDS})
  -o, --out <dir>       output directory (default: parts)
  -h, --help            show this message

exit codes:
  0  all shards written
  1  read or write failure
  2  invalid arguments`;

function parseCli(argv: string[]) {
  return parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      shards: { type: 'string', short: 'n', default: String(DEFAULT_SHARDS) },
      out: { type: 'string', short: 'o', default: 'parts' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
}

export async function main(argv: string[]): Promise<number> {
  let parsed: ReturnType<typeof parseCli>;
  try {
    parsed = parseCli(argv);
  } catch (error) {
    console.error(`jsplit: ${(error as Error).message}`);
    console.error('try: jsplit --help');
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  const input = positionals[0];
  if (input === undefined) {
    console.error('jsplit: missing input file');
    console.error(HELP);
    return 2;
  }
  if (positionals.length > 1) {
    console.error('jsplit: expected exactly one input file');
    return 2;
  }
  let shardCount: number;
  try {
    shardCount = parseShardCount(values.shards);
  } catch (error) {
    console.error(`jsplit: ${(error as Error).message}`);
    return 2;
  }
  try {
    const results = await splitFile(resolve(input), shardCount, resolve(values.out));
    for (const result of results) {
      console.log(`${result.path}\t${result.lines} lines\t${result.bytes} bytes`);
    }
    return 0;
  } catch (error) {
    console.error(`jsplit: ${(error as Error).message}`);
    return 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
