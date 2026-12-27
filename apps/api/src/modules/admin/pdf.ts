// Writer PDF tabel minimal (A4 Landscape) tanpa dependensi eksternal.

function pdfEscape(text: string): string {
  return text
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fit(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1))}~`;
}

export function toPdfTable(
  title: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
  colChars: number[],
): Buffer {
  const pageWidth = 842; // A4 landscape
  const pageHeight = 595;
  const marginX = 28;
  const lineHeight = 14;
  const rowsPerPage = 33;

  const formatLine = (cells: (string | number | null | undefined)[]) =>
    cells
      .map((val, idx) => fit(val == null ? '' : String(val), colChars[idx] ?? 12).padEnd(colChars[idx] ?? 12))
      .join(' | ');

  const headerLine = formatLine(headers);
  const separatorLine = '-'.repeat(Math.min(headerLine.length, 150));

  const chunks: (string | number | null | undefined)[][][] = [];
  for (let i = 0; i < Math.max(1, rows.length); i += rowsPerPage) {
    chunks.push(rows.slice(i, i + rowsPerPage));
  }

  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const fontObj = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  const boldFontObj = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>');
  const pagesObj = addObj(''); // placeholder
  const pageIds: number[] = [];

  chunks.forEach((chunk, pageIndex) => {
    const lines: string[] = [];
    let y = pageHeight - 34;
    lines.push(`BT /F2 12 Tf ${marginX} ${y} Td (${pdfEscape(title)}) Tj ET`);
    y -= 16;
    lines.push(
      `BT /F1 8 Tf ${marginX} ${y} Td (${pdfEscape(`Halaman ${pageIndex + 1} / ${chunks.length} | Total baris: ${rows.length}`)}) Tj ET`,
    );
    y -= 18;
    lines.push(`BT /F2 7.5 Tf ${marginX} ${y} Td (${pdfEscape(headerLine)}) Tj ET`);
    y -= 10;
    lines.push(`BT /F1 7.5 Tf ${marginX} ${y} Td (${pdfEscape(separatorLine)}) Tj ET`);
    y -= lineHeight;

    for (const row of chunk) {
      lines.push(`BT /F1 7.5 Tf ${marginX} ${y} Td (${pdfEscape(formatLine(row))}) Tj ET`);
      y -= lineHeight;
    }

    const stream = lines.join('\n');
    const contentObj = addObj(
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    );
    const pageObj = addObj(
      `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontObj} 0 R /F2 ${boldFontObj} 0 R >> >> /Contents ${contentObj} 0 R >>`,
    );
    pageIds.push(pageObj);
  });

  objects[pagesObj - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const catalogObj = addObj(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogObj} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
}
