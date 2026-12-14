// RFC 4180 fields, including escaped quotes and newlines inside quoted review text.
export function parseCsvRows(input) {
  const text = input.replace(/^\uFEFF/, '');
  const rows = []; let row = [], field = '', quoted = false, closed = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) { if (char === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; closed = true; } } else field += char; }
    else if (char === '"' && !field && !closed) quoted = true;
    else if (char === ',') { row.push(field); field = ''; closed = false; }
    else if (char === '\r' || char === '\n') { if (char === '\r' && text[i + 1] === '\n') i++; row.push(field); if (row.some((cell) => cell.trim())) rows.push(row); row = []; field = ''; closed = false; }
    else { if (closed || char === '"') throw new Error('CSV có dấu ngoặc kép không hợp lệ.'); field += char; }
  }
  if (quoted) throw new Error('CSV có trường chưa đóng dấu ngoặc kép.');
  row.push(field); if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}
