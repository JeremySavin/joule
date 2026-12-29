// Read the Health export in place. Only the directory and the selected entry
// are inspected. No archive paths are written to a filesystem.
// PKWARE APPNOTE 4.3 (records), 4.5.3 (ZIP64 extra values).
(() => {
  'use strict';
  const MiB = 1024 * 1024,
    maxXML = 8192 * MiB;
  const corrupt =
    'This Health ZIP is incomplete or damaged. Export it again, or select export.xml in Files.';
  const unsupported = 'Unzip the archive in Files, then choose the Apple Health export.xml.';
  const check = (ok, message = corrupt) => {
    if (!ok) throw Error(message);
  };
  const u16 = (v, i) => v.getUint16(i, true);
  const u32 = (v, i) => v.getUint32(i, true);
  function u64(v, i) {
    const n = u32(v, i) + u32(v, i + 4) * 0x100000000;
    check(Number.isSafeInteger(n));
    return n;
  }
  async function range(file, start, length) {
    check(start >= 0 && length >= 0 && start <= file.size - length);
    const bytes = await file.slice(start, start + length).arrayBuffer();
    check(bytes.byteLength === length);
    return new DataView(bytes);
  }
  async function directory(file) {
    check(Number.isSafeInteger(file.size) && file.size >= 22);
    // The archive comment can take the full unsigned 16-bit range.
    const n = Math.min(file.size, 65535 + 22 + 20),
      tail = await range(file, file.size - n, n);
    let end = n - 22;
    while (end >= 0 && (u32(tail, end) !== 0x06054b50 || end + 22 + u16(tail, end + 20) !== n))
      end--;
    check(end >= 0);
    let limit = file.size - n + end,
      count = u16(tail, end + 10),
      length = u32(tail, end + 12),
      start = u32(tail, end + 16);
    if (end >= 20 && u32(tail, end - 20) === 0x07064b50) {
      check(u32(tail, end - 16) === 0 && u32(tail, end - 4) === 1, unsupported);
      const at = u64(tail, end - 12),
        record = await range(file, at, 56);
      check(
        u32(record, 0) === 0x06064b50 &&
          u64(record, 4) >= 44 &&
          u64(record, 4) === limit - 20 - at - 12,
      );
      check(
        u32(record, 16) === 0 && u32(record, 20) === 0 && u64(record, 24) === u64(record, 32),
        unsupported,
      );
      start = u64(record, 48);
      length = u64(record, 40);
      count = u64(record, 32);
      limit = at;
    } else
      check(
        u16(tail, end + 4) === 0 && u16(tail, end + 6) === 0 && u16(tail, end + 8) === count,
        unsupported,
      );
    check(length <= 16 * MiB && count <= 200000, unsupported);
    check(length >= 46 * count && start <= limit - length);
    return { table: await range(file, start, length), count, start };
  }
  function locate(table, i, extra, extraLength) {
    const flags = u16(table, i + 8),
      method = u16(table, i + 10),
      checksum = u32(table, i + 16);
    let size = u32(table, i + 24),
      packed = u32(table, i + 20),
      at = u32(table, i + 42),
      disk = u16(table, i + 34);
    const large = 0xffffffff;
    if (size === large || packed === large || at === large || disk === 65535) {
      let found = false;
      const end = extra + extraLength;
      while (extra + 4 <= end) {
        const type = u16(table, extra),
          blockEnd = extra + 4 + u16(table, extra + 2);
        check(blockEnd <= end);
        if (type === 1) {
          let pos = extra + 4;
          const take = () => {
            check(pos + 8 <= blockEnd);
            pos += 8;
            return u64(table, pos - 8);
          };
          if (size === large) size = take();
          if (packed === large) packed = take();
          if (at === large) at = take();
          if (disk === 65535) {
            check(pos + 4 <= blockEnd);
            disk = u32(table, pos);
          }
          found = true;
          break;
        }
        extra = blockEnd;
      }
      check(found);
    }
    check(disk === 0 && !(flags & 0x2061) && (method === 0 || method === 8), unsupported);
    check(size > 0 && packed > 0 && (method !== 0 || packed === size));
    return { flags, method, checksum, size, packed, at };
  }

  async function find(file) {
    const { table, count, start } = await directory(file);
    const decode = new TextDecoder(),
      bytes = new Uint8Array(table.buffer);
    let selected,
      i = 0;
    for (let e = 0; e < count; e++) {
      check(i + 46 <= bytes.length && u32(table, i) === 0x02014b50);
      const nameLen = u16(table, i + 28),
        extraLen = u16(table, i + 30);
      const extra = i + 46 + nameLen,
        next = extra + extraLen + u16(table, i + 32);
      check(next <= bytes.length);
      const name = bytes.subarray(i + 46, extra);
      const path = decode.decode(name).split('/');
      if (
        path.at(-1).toLowerCase() === 'export.xml' &&
        path.every((p) => p && p !== '.' && p !== '..' && p !== '__MACOSX' && !/[\\:\0]/.test(p))
      ) {
        check(!selected, 'Multiple export.xml files found. Choose a single Health export.');
        selected = { ...locate(table, i, extra, extraLen), name };
      }
      i = next;
    }
    check(selected, 'No export.xml found. Choose the ZIP exported by Apple Health.');
    const { at, flags, method, name, size, packed } = selected;
    check(
      size <= maxXML && packed <= maxXML && (size <= 64 * MiB || size <= packed * 250),
      'This Health export is too large to unzip here. Select export.xml in Files.',
    );
    const header = await range(file, at, 30);
    check(
      u32(header, 0) === 0x04034b50 &&
        u16(header, 6) === flags &&
        u16(header, 8) === method &&
        u16(header, 26) === name.length,
    );
    const local = await range(file, at + 30, name.length);
    check(name.every((v, j) => v === local.getUint8(j)));
    if (!(flags & 8)) check(u32(header, 14) === selected.checksum);
    const offset = at + 30 + name.length + u16(header, 28);
    check(offset <= start - packed);
    return { offset, method, size, packed, checksum: selected.checksum };
  }

  // ZIP stores raw DEFLATE, so verify its external CRC as well as output size.
  const table = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let bit = 0; bit < 8; bit++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
    return i;
  });
  function read(file, { offset, method, size, packed, checksum }) {
    let raw;
    if (method === 8) {
      try {
        raw = new DecompressionStream('deflate-raw');
      } catch {
        throw Error(unsupported);
      }
    }
    let cursor = offset,
      end = offset + packed,
      emitted = 0,
      crc = -1;
    // Limit the input size of each decompression step. Each stream is read
    // on demand and cancellation propagates all the way to the Blob.
    const source = new ReadableStream({
      async pull(controller) {
        const length = Math.min(method === 8 ? 8192 : 65536, end - cursor);
        const chunk = await range(file, cursor, length);
        cursor += length;
        controller.enqueue(new Uint8Array(chunk.buffer));
        if (cursor === end) controller.close();
      },
    });
    const bytes = raw ? source.pipeThrough(raw) : source;
    return bytes.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          emitted += chunk.byteLength;
          check(emitted <= size);
          for (let i = 0; i < chunk.length; i++) crc = (crc >>> 8) ^ table[(crc ^ chunk[i]) & 255];
          for (let i = 0; i < chunk.length; i += 65536)
            controller.enqueue(chunk.subarray(i, i + 65536));
        },
        flush() {
          check(emitted === size && ~crc >>> 0 === checksum);
        },
      }),
    );
  }
  async function open(file) {
    const entry = await find(file);
    return { name: 'export.xml', size: entry.size, stream: () => read(file, entry) };
  }
  globalThis.HealthZip = Object.freeze({ open });
})();
