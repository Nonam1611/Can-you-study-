import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './src/server/app.ts';
import { serverConfig } from './src/server/config.ts';
import { openDatabase } from './src/server/db/database.ts';

async function bootstrap() {
  const db = openDatabase(serverConfig.dbPath);
  const app = createApiApp({ db });
  const httpServer = http.createServer(app);

  if (serverConfig.nodeEnv !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post',
              transform(code, id) {
                const cleanId = id.split('?')[0].replace(/\\/g, '/');
                if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
                  return {
                    code: code
                      .replace(
                        'transport.connect(createHMRHandler(handleMessage));',
                        '/* HMR WebSocket disabled via DISABLE_HMR=true */',
                      )
                      .replace(
                        'setupForwardConsoleHandler(transport, forwardConsole);',
                        '/* Console forwarding disabled with HMR */',
                      )
                      .replace(
                        'ws.send(JSON.stringify(data));',
                        'ws?.send(JSON.stringify(data));',
                      ),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(serverConfig.port, '0.0.0.0', () => {
    console.log(`EduQuest P1 server listening on http://0.0.0.0:${serverConfig.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start EduQuest server:', err);
  process.exit(1);
});
