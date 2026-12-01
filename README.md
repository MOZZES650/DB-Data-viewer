# GoFlow — Visual Data Pipeline & Export Workbench

**GoFlow** combines a visual drag-and-drop data transformation workbench in the browser—complete with a **Columnar Typed-Array Engine**, byte-range **Apache Parquet** support, and **Gzip/Zstandard** streaming—with an offline **Go CLI** (`go/`) for constant-memory batch execution on multi-GB local files.

---

## Table of Contents

1. [Features](#features)
2. [Quick Start on Your PC](#quick-start-on-your-pc)
3. [Running the Companion Go CLI](#running-the-companion-go-cli)
4. [Supported Formats & Pipeline Steps](#supported-formats--pipeline-steps)
5. [Columnar & Multi-GB Memory Architecture](#columnar--multi-gb-memory-architecture)
6. [Honest Comparison with Reference Repositories](#honest-comparison-with-reference-repositories)

---

## Features

- **7-Step Drag-and-Drop Pipeline Builder**:
  - `Filter`: multi-rule `AND` / `OR` filters (`equals`, `not_equals`, `contains`, `not_contains`, `gt`, `gte`, `lt`, `lte`, `regex`, `is_empty`, `not_empty`).
  - `Select / Rename`: reorder, include/exclude, and alias columns.
  - `Compute`: safe AST-parsed formula columns (`ROUND`, `IF`, `CONCAT`, `COALESCE`, `UPPER`, `LOWER`, `TRIM`, `LEN`, `ABS`, `SUBSTR`, arithmetic, comparisons).
  - `Aggregate`: `groupBy` with `count`, `sum`, `avg`, `min`, `max`, and `count_distinct`.
  - `Sort`: multi-column numeric-aware ascending/descending sort.
  - `Dedupe`: composite key deduplication preserving order.
  - `Limit`: offset + row cap pagination.
- **Byte-Range Apache Parquet Read & Binary Export**:
  - Opens `.parquet` / `.pq` files (Uncompressed, Snappy, Gzip, Brotli, Zstd, LZ4) using lazy byte-range reads (`file.slice(start, end)`)—reading only the Parquet footer and needed Row Groups.
  - Exports filtered/transformed data as **binary Snappy-compressed `.parquet`** files via `hyparquet-writer`.
- **Streaming `.gz` and `.zst` Decompression**:
  - Decompresses `.csv.gz`, `.ndjson.gz`, `.csv.zst`, `.tsv.zst`, `.json.zst`, and `.ndjson.zst` incrementally in streams without copying the full file into memory.
- **Step-by-Step Time-Travel Inspector**: Click any pipeline stage to inspect exact input/output row counts, duration (`ms`), and data at that stage.
- **Interactive Row & Column Selection + Creation**:
  - Pick exact rows or columns directly in the data grid or inside the Export dialog.
  - Add new typed rows (`+ New Row`) or new value/expression columns (`+ New Column`) inline.
- **9 Export Formats**: `CSV`, `TSV`, `JSON`, `NDJSON`, `Parquet`, `SQL` (DDL + `INSERT`), `Markdown`, standalone `Go CLI (.go)`, and `Pipeline Spec (.spec.json)`.

---

## Quick Start on Your PC

### Prerequisites

- **Node.js** `20+` and **npm** (required for the browser workbench)
- **Go** `1.22+` (optional — only needed if compiling/running the local CLI in `go/`)

### 1. Run the Visual Workbench

```bash
# Install dependencies
npm install

# Start the development server (runs at http://localhost:3000)
npm run dev
```

### 2. Production Build & Tests

```bash
# Typecheck and lint
npm run lint

# Run unit tests (Parquet round-trip, Zstd/Gzip streams, columnar engine parity, escaping)
npx tsx --test src/engine/__tests__/*.test.ts

# Build static production bundle into dist/
npm run build
```

---

## Running the Companion Go CLI

Export a **`Pipeline Spec` (`.spec.json`)** from GoFlow and run the zero-dependency Go CLI locally in the `go/` directory:

```bash
cd go

# Run directly in constant-memory streaming mode on CSV, TSV, JSON, NDJSON, or .gz files
go run . -in ../path/to/huge.ndjson.gz -spec ../path/to/export.spec.json -out result.csv -format csv

# Or compile a standalone binary once
go build -o goflow .
./goflow -in events.csv -spec my-pipeline.spec.json -out summary.json -format json
```

### CLI Flags

| Flag | Default | Description |
| :--- | :--- | :--- |
| `-in` | *(required)* | Input file path (`.csv`, `.tsv`, `.json`, `.ndjson`, `.jsonl`, or `.gz` compressed) |
| `-spec` | `""` | Optional `.spec.json` pipeline exported from GoFlow |
| `-out` | `output.csv` | Destination output file path |
| `-format` | `csv` | Output format: `csv`, `tsv`, `json`, `ndjson`, or `markdown` |

---

## Supported Formats & Pipeline Steps

- **Browser Inputs**: `CSV`, `TSV`, `JSON`, `NDJSON` / `JSONL`, `Apache Parquet (.parquet/.pq)`, plus `.gz` and `.zst` compressed text streams.
- **Browser Exports**: `CSV`, `TSV`, `JSON`, `NDJSON`, `Parquet`, `SQL`, `Markdown`, standalone `pipeline.go`, and `Pipeline Spec (.spec.json)`.
- **Security**: All data stays local in the browser—no remote uploads, no temp copies, and zero `eval`/`Function` usage. JSON/NDJSON outputs escape `U+2028` and `U+2029` line/paragraph separators cleanly.

---

## Columnar & Multi-GB Memory Architecture

1. **Lazy Parquet Row-Group Reads**: `hyparquet` reads only the Parquet footer + requested row range (`rowStart..rowEnd`) via `Blob.slice()`, so a 1 GB+ `.parquet` file loads a 50k-row preview slice in milliseconds without reading the rest of the file.
2. **Columnar Typed-Array Engine (`src/engine/columnar/`)**: For datasets of `2,000+` rows, GoFlow projects active columns into compact typed arrays (`Float64Array` + null mask, `Uint8Array` booleans, dictionary-encoded `Int32Array` for strings). Filter rules evaluate once per unique dictionary string instead of repeating regex/string allocations per row, and aggregations accumulate directly over typed arrays.
3. **Chunked File & Blob Streaming (`src/engine/io/`)**: Text files (`CSV`/`TSV`/`JSON`/`NDJSON`/`.gz`/`.zst`) stream chunk-by-chunk and stop reading as soon as the configured row cap is reached; exports chunk `Blob` assembly every 2,000 rows (`src/engine/export/`).
4. **Go CLI `O(chunk)` / `O(groups)` Streaming (`go/pipeline/`)**:
   - Pure streaming pipelines (`filter`, `select`, `compute`, `limit`) process 4,096-row batches directly to `bufio.Writer` (~5 MB RAM even on multi-GB `.csv`/`.ndjson`/`.gz` files) and exit early once `limit` is satisfied (`streaming.go`).
   - Streaming `aggregate` pipelines accumulate `count`, `sum`, `avg`, `min`, `max`, and `count_distinct` incrementally per group in `O(groups)` memory without retaining raw rows (`aggregate.go`).

---

## Project Structure

```text
├── go/                             # Offline constant-memory Go CLI
│   ├── main.go                     # CLI entrypoint & flags
│   └── pipeline/                   # Modular Go execution & AST engine
│       ├── types.go                # Spec, step config, column & row types
│       ├── reader.go               # CSV/TSV/JSON/NDJSON/.gz readers
│       ├── executor.go             # Batch step executor
│       ├── aggregate.go            # Incremental O(groups) aggregation
│       ├── streaming.go            # 4,096-row constant-memory streaming runner
│       ├── writer.go               # CSV/TSV/JSON/NDJSON/Markdown writers
│       ├── expr_parser.go          # Recursive-descent formula AST parser
│       └── expr_eval.go            # Safe AST formula evaluator
└── src/                            # React + TypeScript browser workbench
    ├── App.tsx                     # Top-level workbench shell
    ├── hooks/useWorkbenchState.ts  # Pipeline, dataset, selection & custom row/col state
    ├── types/pipeline.ts           # Shared domain contracts
    ├── data/                       # Built-in sample datasets & workflow templates
    ├── engine/                     # Zero-UI execution, I/O & export modules
    │   ├── columnar/               # Typed-array projection, filter, aggregate & Parquet codecs
    │   ├── io/                     # Sync parser, Zstd/Gzip streams, lazy Parquet & chunk readers
    │   ├── execution/              # Pipeline runner, AST evaluator, profiler & step factory
    │   ├── export/                 # Format serializers, chunked Blob builder & Go codegen
    │   ├── selection/              # Row keys, custom columns & scoped subsetting
    │   └── __tests__/              # Unit tests (node:test via tsx)
    └── components/                 # Feature-grouped UI components
        ├── layout/                 # Header & Sidebar
        ├── pipeline/               # Drag-and-drop canvas, nodes & per-step config editors/
        ├── preview/                # Virtualized grid, profiler, bar chart & Go code viewer
        └── modals/                 # Import, Templates, inline New Row/Column & modular Export/
```

---

## Honest Comparison with Reference Repositories

| Dimension | GoFlow (Upgraded Web + Go CLI) | `claudiofsr/polars-view` | `dbgate/dbgate` | `rpbouman/huey` |
| :--- | :--- | :--- | :--- | :--- |
| **Core Engine** | TypeScript **Columnar Typed-Array** + `hyparquet`/`fzstd` + streaming Go stdlib CLI | Native Rust **Polars** (`v0.55.1`) lazy columnar engine + `egui` desktop UI | Node/Electron + SQL database drivers | Browser **DuckDB-WASM** vectorized SQL/OLAP engine |
| **Parquet & Multi-GB Files** | **Competitive & fast for inspect/prep.** Browser reads Parquet via byte-range slices and exports binary Snappy `.parquet`; Go CLI streams CSV/TSV/NDJSON/.gz in `O(chunk)`/`O(groups)` RAM. *(Limitation: browser tab still caps full-file JS transforms around ~200k rows; Parquet in Go CLI itself still requires Python/Rust/Go Parquet tools.)* | **Still fastest for full multi-GB native desktop compute.** Rust native SIMD/multithreaded Parquet/NDJSON/CSV scans beat single-threaded JS on un-sampled multi-GB joins/sorts. | Streams SQL cursors from external DBs; large ad-hoc queries can hit 30s timeouts (`#1629`). | **Fastest in-browser SQL OLAP.** DuckDB-WASM handles full analytical SQL queries natively in WASM memory. |
| **Compression (`.gz`, `.zst`)** | **Wins on `.zst` + `.gz` right in the browser** (`fzstd` streaming + `DecompressionStream('gzip')`, closing the gap noted in `huey #883`). | Native Rust compression codecs. | Standard DB/file compression. | `.zst` loading is still an open request (`#883`). |
| **Visual Pipeline & Editing** | **Best step-by-step ETL UX.** Drag-and-drop 7-step builder with time-travel stage traces, inline **New Row** / **New Column** + fine-grained row/column pickers across 9 exports. | Single-view table + Polars SQL/filter bar (`v0.43.0`). Minimal pipeline staging. | Full DB IDE (overkill for standalone file prep; `92+` export issues). | Drag-and-drop **pivot** BI builder (`#875`/`#876`), not row-level step-by-step ETL. |
