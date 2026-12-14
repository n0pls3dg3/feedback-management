import { analyzeFeedback } from '../server/groqAnalysis.mjs';

try {
  const result = await analyzeFeedback({ text: 'Cà phê ngon nhưng chờ 30 phút, toilet bẩn.' }, { apiKey: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL });
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  if (!['Vận hành', 'Cơ sở vật chất'].every((department) => result.issues.some((issue) => issue.department === department))) {
    process.stderr.write('Mẫu cần kiểm tra: chưa giữ được đủ hai góp ý theo kịch bản.\n'); process.exitCode = 1;
  }
} catch (cause) { process.stderr.write(`Kiểm tra Groq chưa đạt: ${cause.code || 'error'} · ${cause.message}\n`); process.exitCode = 1; }
