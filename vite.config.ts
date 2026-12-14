/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        // import.meta.dirname — стандарт ESM, рекомендован Vite 6+
        '@': import.meta.dirname,
      },
    },
    test: {
      globals: true,
      environment: 'node',
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
    },
    build: {
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          // Code splitting: выделяем тяжёлые вендоры и модули данных в отдельные chunk'и
          // Это снижает время первой загрузки и улучшает кэширование
          manualChunks(id) {
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'lucide-vendor';
            }
            if (id.includes('node_modules/@tanstack')) {
              return 'tanstack-vendor';
            }
            if (id.includes('src/data/seedData')) {
              return 'seed-data';
            }
            if (id.includes('src/data/rosgidrometStations') || id.includes('src/components/UserGuideBookletView') || id.includes('src/components/wiki/') || id.includes('src/data/wiki/')) {
              return 'reference-guide-module';
            }
            if (id.includes('WeldingJournalsView') || id.includes('src/utils/journals') || id.includes('src/components/journals/')) {
              return 'journals-module';
            }
            if (id.includes('JointPassportModal') || id.includes('src/components/passport/')) {
              return 'passport-module';
            }
            if (id.includes('src/components/incomingControl/') || id.includes('src/utils/incomingControl')) {
              return 'incoming-control-module';
            }
            if (id.includes('src/components/laboratory/') || id.includes('LaboratoryView') || id.includes('src/utils/laboratory/')) {
              return 'laboratory-module';
            }
            if (id.includes('src/components/tech/') || id.includes('WeldingTechView') || id.includes('src/utils/naks') || id.includes('src/utils/welder') || id.includes('src/utils/admissionSheet')) {
              return 'welding-tech-module';
            }
            if (id.includes('src/components/analytics/') || id.includes('ReadinessReportView') || id.includes('src/utils/readiness') || id.includes('src/utils/analyticsCharts')) {
              return 'analytics-module';
            }
            if (id.includes('src/components/linelist/') || id.includes('src/components/lrv/') || id.includes('src/components/svok/') || id.includes('src/components/materials/') || id.includes('ProjectLineListView') || id.includes('LrvCatalogView')) {
              return 'linelist-lrv-module';
            }
          },
        },
      },
    },
    server: {
      allowedHosts: true,
      // Proxy API & SSE requests to external FastAPI backend (default to local 127.0.0.1:8000)
      proxy: {
        '/api': {
          target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8000',
          changeOrigin: true,
          // Бэкенд проверяет Origin/Referer для cookie-запросов (CSRF).
          // changeOrigin переписывает Host на 127.0.0.1:8000, поэтому пробрасываем
          // исходный Host в X-Forwarded-Host — иначе запросы с http://<LAN-IP>:3000
          // получают 403 «недоверенный источник Origin».
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq, req) => {
              const originalHost = req.headers.host;
              if (originalHost) {
                proxyReq.setHeader('X-Forwarded-Host', originalHost);
              }
            });
          },
        },
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
