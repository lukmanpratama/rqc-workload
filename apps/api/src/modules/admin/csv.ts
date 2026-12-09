/** CSV dengan pemisah ; dan BOM agar langsung terbaca benar di Excel Indonesia. */
export function toCsv(headers: string[], rows: (string | number | null)[][]): Buffer {
  const cell = (value: string | number | null) => {
    const text = value === null ? '' : String(value);
    return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [headers, ...rows].map((row) => row.map(cell).join(';'));
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf-8');
}
