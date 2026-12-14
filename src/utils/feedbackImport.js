import { parseCsvRows } from './csv.js';
import { createFeedback } from './feedbackSystem.js';

export const FEEDBACK_CSV_TEMPLATE = '\uFEFFfb,src\r\n"Đồ uống ngon, nhân viên thân thiện",Google Maps\r\n"Giao hàng hơi chậm",Facebook\r\n';

function sourceChannel(source) {
  const value = source.toLocaleLowerCase('vi');
  if (/facebook|instagram|tiktok|zalo|mạng xã hội/.test(value)) return 'Mạng xã hội';
  if (/email|e-mail/.test(value)) return 'Email';
  if (/hotline|điện thoại/.test(value)) return 'Hotline';
  if (/website|qr/.test(value)) return 'Website / QR';
  if (value === 'trực tiếp') return 'Trực tiếp';
  return 'Nền tảng đánh giá';
}

// Validate the entire file before creating any records or saving data.
export function parseFeedbackCsv(input) {
  const rows = parseCsvRows(input);
  const header = rows.shift()?.map((cell) => cell.trim().toLowerCase());
  if (!header || !['fb', 'src'].every((key) => header.includes(key))) throw Error('CSV cần có hai cột fb (nội dung) và src (nguồn).');
  if (new Set(header).size !== header.length) throw Error('CSV có tên cột trùng lặp.');
  if (!rows.length) throw Error('CSV chưa có dòng feedback nào.');
  if (rows.length > 5000) throw Error('Mỗi lần nhập tối đa 5.000 feedback.');
  return rows.map((cells, index) => {
    const line = index + 1;
    if (cells.length !== header.length) throw Error(`Dòng dữ liệu ${line}: thiếu hoặc thừa cột. Nội dung chứa dấu phẩy cần đặt trong dấu ngoặc kép.`);
    const message = cells[header.indexOf('fb')].trim();
    const source = cells[header.indexOf('src')].trim();
    if (!message || message.length > 16000) throw Error(`Dòng dữ liệu ${line}: fb cần có nội dung, tối đa 16.000 ký tự.`);
    if (!source || source.length > 200) throw Error(`Dòng dữ liệu ${line}: src cần có nguồn, tối đa 200 ký tự.`);
    return { message, source, channel: sourceChannel(source) };
  });
}

export function createImportedFeedbacks(rows) {
  return rows.map(({ message, source, channel }) => ({ ...createFeedback({ message, channel }), source }));
}
