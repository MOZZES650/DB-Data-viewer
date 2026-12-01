import test from 'node:test';
import assert from 'node:assert/strict';
import { zstdCompressSync } from 'node:zlib';
import { createZstdTransformStream, streamParseReadable } from '../io';

function makeChunkedStream(text: string, chunkSize: number): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(text);
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.length) {
        controller.close();
        return;
      }
      controller.enqueue(bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize)));
      offset += chunkSize;
    },
  });
}

test('streamParseReadable handles chunk-split CSV, JSON array, NDJSON, and maxRows cap', async () => {
  const csv = 'id,company,amount\n1,"Acme ""North"", LLC",120.5\n2,Beta Corp,45\n3,Gamma,99\n';
  const csvRes = await streamParseReadable(makeChunkedStream(csv, 7), {
    name: 'Split CSV',
    maxRows: 2,
    totalBytes: csv.length,
  });
  assert.equal(csvRes.error, undefined);
  assert.ok(csvRes.dataset);
  assert.equal(csvRes.dataset.truncated, true);
  assert.equal(csvRes.dataset.rows.length, 2);
  assert.equal(csvRes.dataset.rows[0].company, 'Acme "North", LLC');
  assert.equal(csvRes.dataset.rows[0].amount, 120.5);

  const jsonArr =
    '[\n  {"id": 1, "meta": {"tier": "pro"}},\n  {"id": 2, "meta": {"tier": "free"}},\n  {"id": 3, "meta": {"tier": "ent"}}\n]';
  const jsonRes = await streamParseReadable(makeChunkedStream(jsonArr, 9), {
    name: 'Split JSON',
    maxRows: 2,
    totalBytes: jsonArr.length,
  });
  assert.equal(jsonRes.error, undefined);
  assert.ok(jsonRes.dataset);
  assert.equal(jsonRes.dataset.sourceFormat, 'json');
  assert.equal(jsonRes.dataset.rows.length, 2);
  assert.equal(jsonRes.dataset.truncated, true);

  const ndjson = '{"id":10,"ok":true}\n{"id":11,"ok":false}\n{"id":12,"ok":true}';
  const ndRes = await streamParseReadable(makeChunkedStream(ndjson, 5), {
    name: 'Split NDJSON',
    maxRows: 0,
    totalBytes: ndjson.length,
  });
  assert.equal(ndRes.error, undefined);
  assert.ok(ndRes.dataset);
  assert.equal(ndRes.dataset.sourceFormat, 'ndjson');
  assert.equal(ndRes.dataset.rows.length, 3);
  assert.equal(ndRes.dataset.rows[2].id, 12);
});

test('streamParseReadable parses gzipped NDJSON stream when piped through DecompressionStream', async () => {
  const payload = '{"id":1,"region":"NA"}\n{"id":2,"region":"EU"}\n{"id":3,"region":"APAC"}\n';
  const compressedStream = makeChunkedStream(payload, 11).pipeThrough(
    new CompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>
  );
  const decompressedStream = compressedStream.pipeThrough(
    new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>
  );

  const res = await streamParseReadable(decompressedStream, {
    name: 'events.ndjson',
    maxRows: 0,
    totalBytes: payload.length,
  });

  assert.equal(res.error, undefined);
  assert.ok(res.dataset);
  assert.equal(res.dataset.sourceFormat, 'ndjson');
  assert.equal(res.dataset.rows.length, 3);
  assert.equal(res.dataset.rows[1].region, 'EU');
});

test('streamParseReadable decodes chunked Zstandard (.zst) CSV stream via createZstdTransformStream', async () => {
  const csv = 'service,region,latency_ms,ok\napi,us-east,24,true\nauth,eu-west,81,false\nbilling,ap-south,45,true\n';
  const compressedBytes = zstdCompressSync(Buffer.from(csv, 'utf8'));

  let offset = 0;
  const chunkSize = 13;
  const zstStream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= compressedBytes.byteLength) {
        controller.close();
        return;
      }
      controller.enqueue(
        new Uint8Array(
          compressedBytes.subarray(offset, Math.min(compressedBytes.byteLength, offset + chunkSize))
        )
      );
      offset += chunkSize;
    },
  });

  const decompressed = zstStream.pipeThrough(createZstdTransformStream());
  const res = await streamParseReadable(decompressed, {
    name: 'Metrics Zstd',
    maxRows: 0,
    totalBytes: compressedBytes.byteLength,
    fileName: 'metrics.csv',
  });

  assert.equal(res.error, undefined);
  assert.ok(res.dataset);
  assert.equal(res.dataset.sourceFormat, 'csv');
  assert.equal(res.dataset.rows.length, 3);
  assert.equal(res.dataset.rows[1].service, 'auth');
  assert.equal(res.dataset.rows[1].latency_ms, 81);
  assert.equal(res.dataset.rows[1].ok, false);
});
