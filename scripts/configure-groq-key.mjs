import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Keep credentials out of command arguments, terminal echo and application bundles.
if (!process.stdin.isTTY) {
  process.stderr.write('Hãy chạy npm run configure:groq trong terminal tương tác.\n');
  process.exit(1);
}
process.stdout.write('Nhập Groq API key (ẩn ký tự, Enter để lưu, Ctrl+C để hủy): ');
process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
process.stdin.resume();
let secret = '';
const finish = (code) => { try { process.stdin.setRawMode(false); } catch { /* Some Windows PTYs restore the mode before cleanup. */ } process.stdin.pause(); process.stdin.unref?.(); process.stdout.write('\n'); process.exitCode = code; };
process.stdin.on('data', async (chunk) => {
  if (chunk.includes('\u0003')) { finish(0); return; }
  for (const char of chunk) {
    if (char === '\r' || char === '\n') {
      process.stdin.removeAllListeners('data');
      try {
        if (!/^gsk_[A-Za-z0-9]{20,160}$/.test(secret.trim())) throw Error('Key phải là chuỗi gsk_ của Groq, không thêm Bearer.');
        const target = resolve('.env.local');
        let previous = '';
        try { previous = await readFile(target, 'utf8'); } catch (cause) { if (cause.code !== 'ENOENT') throw cause; }
        const remaining = previous.split(/\r?\n/).filter((line) => !/^\s*GROQ_API_KEY\s*=/.test(line));
        remaining.push(`GROQ_API_KEY=${secret.trim()}`);
        if (!/^\s*GROQ_MODEL\s*=/m.test(previous)) remaining.push('GROQ_MODEL=openai/gpt-oss-20b');
        await writeFile(target, remaining.join('\n').replace(/^\n+/, '') + '\n', { mode: 0o600 });
        secret = ''; process.stdout.write('\nĐã lưu khóa vào .env.local, chỉ phía server đọc. Khởi động lại ứng dụng nếu cần.'); finish(0);
      } catch (cause) { secret = ''; process.stderr.write(`\nKhông lưu được: ${cause.message}`); finish(1); }
      return;
    }
    if (char === '\u007f' || char === '\b') secret = secret.slice(0, -1);
    else if (char >= ' ' && secret.length < 180) secret += char;
  }
});
