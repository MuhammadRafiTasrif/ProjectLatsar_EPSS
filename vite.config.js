import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Menyajikan fungsi di folder api/ saat `npm run dev`, meniru perilaku Vercel,
// supaya fitur yang bergantung pada server bisa dicoba tanpa `vercel dev`.
function apiLokal() {
  return {
    name: 'api-lokal',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const cocok = req.url && req.url.match(/^\/api\/([\w-]+)(?:\?|$)/);
        if (!cocok) return next();
        // Helper yang disediakan runtime Node Vercel dan dipakai fungsi api/ lama.
        req.query = Object.fromEntries(new URL(req.url, 'http://localhost').searchParams);
        res.status = (kode) => { res.statusCode = kode; return res; };
        res.json = (isi) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(isi)); return res; };
        res.send = (isi) => { res.end(typeof isi === 'object' && !Buffer.isBuffer(isi) ? JSON.stringify(isi) : isi); return res; };
        try {
          const modul = await server.ssrLoadModule(`/api/${cocok[1]}.js`);
          await modul.default(req, res);
        } catch (e) {
          if (e?.code === 'ERR_LOAD_URL' || /Failed to load url/.test(e?.message)) return next();
          console.error(e);
          res.statusCode = 500;
          res.end(JSON.stringify({ pesan: 'Galat server lokal.' }));
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  // Variabel tanpa prefiks VITE_ (mis. SUPABASE_SERVICE_ROLE_KEY) hanya untuk fungsi api/,
  // tidak pernah dibundel ke browser.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [react(), apiLokal()],
    server: {
      port: 3000,
      open: true
    }
  };
});
