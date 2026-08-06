# jsplit-cli

`jsplit-cli` splits large JSONL files into balanced shards by byte size.
It scans the input once to measure line lengths, then streams every line to its
assigned shard, so memory use stays flat even for multi-gigabyte archives.

## Quick start

```sh
node --experimental-strip-types src/cli.ts big.jsonl --shards 4 --out parts/
```

The command prints one row per shard:

```
parts/part-00001.jsonl  24118 lines  1048576 bytes
parts/part-00002.jsonl  24096 lines  1048571 bytes
parts/part-00003.jsonl  24140 lines  1048590 bytes
parts/part-00004.jsonl  24088 lines  1048543 bytes
```

Concatenating the shards in filename order reproduces the input byte for byte.

## Options

| Flag | Default | Description |
| --- | --- | --- |
| `-n, --shards <count>` | `4` | Target shard count. Clamped to the number of lines in the file. |
| `-o, --out <dir>` | `parts` | Output directory, created when missing. |
| `-h, --help` | | Print usage text and exit. |

Shard files are named `part-00001.jsonl`, `part-00002.jsonl`, and so on.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | All shards written. |
| `1` | Input could not be read or a shard could not be written. |
| `2` | Invalid arguments, such as `--shards 0` or a missing input path. |

## How the split works

1. The scanner walks the file in 64 KiB chunks and records the byte length of
   every line, including its trailing newline.
2. `planShards` walks those lengths and advances to the next shard once the
   current shard reaches `totalBytes / shards`.
3. A second streaming pass copies each line into its shard. Lines are never
   decoded, so multibyte content and lone `\r` bytes pass through untouched.

A file with fewer lines than the requested shard count produces one shard per
line; empty files produce a single empty shard.

## Development

```sh
npm test
```

The suite uses `node:test` and covers planning edge cases, streaming scans and
an end-to-end split of a temporary file.
