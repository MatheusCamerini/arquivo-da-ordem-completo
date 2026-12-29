import { once } from 'node:events';
import type { Writable } from 'node:stream';
import { crc32, inflateRawSync } from 'node:zlib';

/**
 * ZIP sem compressão, escrito aos poucos: um arquivo de cada vez na memória,
 * para caber no plano gratuito. Nomes em UTF-8. Limite do formato: 4 GB.
 */
export function zipWriter(out: Writable) {
  const central: Buffer[] = [];
  let offset = 0;
  const now = new Date();
  const time = (now.getUTCHours() << 11) | (now.getUTCMinutes() << 5) | (now.getUTCSeconds() >> 1);
  const date = ((now.getUTCFullYear() - 1980) << 9) | ((now.getUTCMonth() + 1) << 5) | now.getUTCDate();
  const write = async (chunk: Buffer) => {
    offset += chunk.length;
    if (!out.write(chunk)) await once(out, 'drain', { signal: AbortSignal.timeout(60_000) });
  };
  return {
    async add(name: string, content: Buffer | string) {
      const data = Buffer.from(content);
      const file = Buffer.from(name);
      const info = Buffer.alloc(26);
      info.writeUInt16LE(20, 0); // versão necessária
      info.writeUInt16LE(0x0800, 2); // nomes em UTF-8
      info.writeUInt16LE(0, 4); // sem compressão
      info.writeUInt16LE(time, 6);
      info.writeUInt16LE(date, 8);
      info.writeUInt32LE(crc32(data), 10);
      info.writeUInt32LE(data.length, 14);
      info.writeUInt32LE(data.length, 18);
      info.writeUInt16LE(file.length, 22);
      const entry = Buffer.alloc(46);
      entry.writeUInt32LE(0x02014b50, 0);
      entry.writeUInt16LE(20, 4);
      info.copy(entry, 6);
      entry.writeUInt32LE(offset, 42);
      central.push(entry, file);
      await write(Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), info, file]));
      await write(data);
    },
    async end() {
      const start = offset;
      const directory = Buffer.concat(central);
      const tail = Buffer.alloc(22);
      tail.writeUInt32LE(0x06054b50, 0);
      tail.writeUInt16LE(central.length / 2, 8);
      tail.writeUInt16LE(central.length / 2, 10);
      tail.writeUInt32LE(directory.length, 12);
      tail.writeUInt32LE(start, 16);
      await write(Buffer.concat([directory, tail]));
      out.end();
    },
  };
}

/** Lê um ZIP (sem compressão ou deflate), com teto para o total descompactado. */
export function readZip(zip: Buffer, limit: number): Map<string, Buffer> {
  const bad = () => new Error('zip');
  const tail = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (tail < 0) throw bad();
  const count = zip.readUInt16LE(tail + 10);
  let at = zip.readUInt32LE(tail + 16);
  let total = 0;
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw bad();
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + size);
    if (raw.length !== size || (method !== 0 && method !== 8)) throw bad();
    const data = method === 0 ? raw : inflateRawSync(raw, { maxOutputLength: Math.max(1, limit - total) });
    total += data.length;
    if (total > limit) throw bad();
    files.set(name, data);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}
