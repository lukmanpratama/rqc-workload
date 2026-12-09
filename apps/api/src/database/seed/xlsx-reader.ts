// Pembaca .xlsx minimal (sheet pertama, nilai sel saja) untuk import data user.
import { inflateRawSync } from 'node:zlib';

function unzip(buffer: Buffer): Map<string, Buffer> {
  // End of central directory berada di akhir file.
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('File bukan .xlsx yang valid');

  const files = new Map<string, Buffer>();
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);

  for (let i = 0; i < count; i += 1) {
    const method = buffer.readUInt16LE(offset + 10);
    const size = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const local = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(data) : data);

    offset += 46 + nameLength + extraLength + commentLength;
  }

  return files;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|\w+);/gi, (match, entity: string) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(parseInt(entity.slice(2), 16));
    if (entity.startsWith('#')) return String.fromCodePoint(Number(entity.slice(1)));
    return ENTITIES[entity] ?? match;
  });
}

function textOf(xml: string): string {
  return [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)]
    .map((match) => decode(match[1] ?? ''))
    .join('');
}

/** Mengembalikan baris sheet pertama; tiap baris dipetakan huruf kolom ke nilai. */
export function readFirstSheet(file: Buffer): Record<string, string>[] {
  const files = unzip(file);
  const sheet = files.get('xl/worksheets/sheet1.xml')?.toString('utf8');
  if (!sheet) throw new Error('Sheet pertama tidak ditemukan');

  const sharedXml = files.get('xl/sharedStrings.xml')?.toString('utf8') ?? '';
  const shared = [...sharedXml.matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((match) =>
    textOf(match[1] ?? ''),
  );

  const rows: Record<string, string>[] = [];

  for (const row of sheet.matchAll(/<(?:\w+:)?row[\s>][\s\S]*?<\/(?:\w+:)?row>/g)) {
    const cells: Record<string, string> = {};

    for (const cell of row[0].matchAll(
      /<(?:\w+:)?c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g,
    )) {
      const [, attributes = '', body = ''] = cell;
      const column = /\br="([A-Z]+)\d+"/.exec(attributes)?.[1];
      if (!column) continue;

      const type = /\bt="(\w+)"/.exec(attributes)?.[1];
      const raw = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1];

      if (type === 'inlineStr') cells[column] = textOf(body);
      else if (type === 's' && raw !== undefined) cells[column] = shared[Number(raw)] ?? '';
      else if (raw !== undefined) cells[column] = decode(raw);
    }

    rows.push(cells);
  }

  return rows;
}
