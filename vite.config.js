import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleRequest } from './server/appApi.mjs';
import { readTrainingSource } from './server/trainingSource.mjs';
import { aiApiPlugin, localRequest } from './server/aiMiddleware.mjs';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const key of Object.keys({ ...env, ...process.env })) if (/^VITE_.*(?:SECRET|PASSWORD|TOKEN|API_KEY|DATABASE_URL)/i.test(key)) throw Error(`Server credentials must not use the VITE_ prefix: ${key}`);
  for (const [key, value] of Object.entries(env)) if (!key.startsWith('VITE_') && !Object.hasOwn(process.env, key)) process.env[key] = value;
  const shared = (server) => server.middlewares.use((request, response, next) => request.url?.startsWith('/api/') ? handleRequest(request, response) : next());
  return { plugins: [react(), { name: 'shared-mvp-api', configureServer(server) {
      if ((process.env.VITE_DATA_MODE || env.VITE_DATA_MODE) === 'shared') return shared(server);
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split('?')[0] !== '/api/training/source') return next();
        response.setHeader('Content-Type', 'application/json; charset=utf-8'); response.setHeader('Cache-Control', 'no-store');
        if (!localRequest(request)) { response.statusCode = 403; return response.end(JSON.stringify({ message: 'Chỉ phục vụ dữ liệu nguồn trên máy cục bộ.' })); }
        if (request.method !== 'GET') { response.statusCode = 405; return response.end(JSON.stringify({ message: 'Chỉ hỗ trợ GET.' })); }
        try { response.end(JSON.stringify(await readTrainingSource())); } catch { response.statusCode = 503; response.end(JSON.stringify({ message: 'Không tải được dữ liệu nguồn.' })); }
      });
    }, configurePreviewServer: shared }, aiApiPlugin(env)], server: { host: '0.0.0.0', port: 5173, strictPort: true } };
});
