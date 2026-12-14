import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createMd5 } from "../src/hash/index.ts";
import { downloadChunks, uploadChunks, DRIVE_CHUNK_BYTES, type DriveTransport } from "../src/drive/index.ts";

const token = async () => "token";
const data = new Uint8Array(DRIVE_CHUNK_BYTES + 17).fill(241);
const source = { size: data.length, md5: createHash("md5").update(data).digest("hex") };
const file = { ...source, name: "a.zip", parent: "root", mimeType: "application/zip" };
const read = async (start: number, size: number) => data.subarray(start, start + size);
test("MD5 accepts arbitrary boundaries and 2-block padding", () => {
  for (const size of [0, 1, 55, 56, 63, 64, 65, 128, 190, 513]) {
    const hash = createMd5();
    for (let i = 0; i < size; i += 17) hash.update(data.subarray(i, Math.min(size, i + 17)));
    assert.equal(hash.digest(), createHash("md5").update(data.subarray(0, size)).digest("hex"));
  }
});

test("download verifies ranges, lengths and final MD5", async () => {
  const consume = async (transport: DriveTransport, md5 = source.md5) => {
    let count = 0;
    for await (const bytes of downloadChunks(transport, token, "id", { ...source, md5 })) count += bytes.length;
    return count;
  };
  const transport: DriveTransport = async ({headers}) => {
    const [start, end] = headers.Range.slice(6).split("-").map(Number);
    return new Response(data.slice(start, end + 1), { status: 206, headers: { "Content-Range": `bytes ${start}-${end}/${source.size}` } });
  };
  assert.equal(await consume(transport), data.length);
  await assert.rejects(consume(async () => new Response(data)), /range/);
  await assert.rejects(consume(async () => new Response("x", {status: 206, headers: { "Content-Range": `bytes 0-${DRIVE_CHUNK_BYTES - 1}/${source.size}` }})), /Incomplete/);
  await assert.rejects(consume(transport, "0".repeat(32)), /changed/);
});

test("resumable upload confirms each range and refuses to commit changed bytes", async () => {
  const calls: string[] = [];
  const transport: DriveTransport = async ({method, headers}) => {
    calls.push(headers["Content-Range"] ?? method);
    if (method !== "PUT") return new Response(null, {headers: {Location: "https://www.googleapis.com/upload/session"}});
    if (headers["Content-Range"].startsWith("bytes 0-")) return new Response(null, {status: 308, headers: {Range: "bytes=0-4194303"}});
    return Response.json({id: "id", md5Checksum: source.md5, size: String(data.length)});
  };
  assert.equal((await uploadChunks(transport, token, file, read)).id, "id");
  assert.deepEqual(calls, ["POST", "bytes 0-4194303/4194321", "bytes 4194304-4194320/4194321"]);
  calls.length = 0;
  await assert.rejects(uploadChunks(transport, token, {...file, id: "id", md5: "0".repeat(32)}, read), /changed/);
  assert.deepEqual(calls, ["PATCH", "bytes 0-4194303/4194321"]);
});
