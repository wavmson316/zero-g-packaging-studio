import '../../check.mjs'
import {registerInteropApi} from './interop-api.mjs';
import {registerReviewApi} from './review.mjs';
import {registerBlenderApi} from './blender-api.mjs';
import http from 'node:http';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import {acquireDirectoryLock} from './directory-lock.mjs';
import { fileURLToPath } from 'node:url';
import connect from 'connect';
import sirv from 'sirv';
import { registerProjectApi } from './project-api.mjs';
import { registerAssetApi } from './asset-api.mjs';
import { registerAgentDiscovery } from './agent-discovery.mjs';
import { registerCreativeApi } from './creative/api.mjs';
import { registerExportApi } from './export-api.mjs';
import { registerShowroom } from './agent/showroom.mjs';
import { registerMaterialRenderApi } from './materials/render-api.mjs';
import { registerMaterialsApi } from './materials/api.mjs';
import { timingSafeEqual } from 'node:crypto';

import { DATA_DIR, prepareLibrary } from './paths.mjs';
await prepareLibrary();
const app = connect();
const httpServer = http.createServer(app);
const server = { middlewares: app, httpServer };
const webPassword = process.env.ZERO_G_WEB_PASSWORD || '';
const unauthorized = res => {
  res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="ZeroG Studio"', 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('需要登录 ZeroG Web / ZeroG Web login required');
};
// 业务 API 由同一个本机服务拥有，开发与生产使用相同路径和同源规则。
app.use((req, res, next) => {
  if (process.env.ZERO_G_WEB === '1' && webPassword) {
    const token = String(req.headers.authorization || '');
    const encoded = token.startsWith('Basic ') ? token.slice(6) : '';
    let supplied = '';
    try { supplied = Buffer.from(encoded, 'base64').toString('utf8').split(':').slice(1).join(':'); } catch {}
    const a = Buffer.from(supplied), b = Buffer.from(webPassword);
    if (!a.length || a.length !== b.length || !timingSafeEqual(a, b)) return unauthorized(res);
  }
  let host;
  try { host = new URL(`http://${req.headers.host}`); } catch { res.writeHead(400); return res.end(); }
  const allowedHosts = process.env.ZERO_G_WEB === '1'
    ? new Set(['127.0.0.1', 'localhost', 'zero-g.local', ...(process.env.ZERO_G_ALLOWED_HOSTS || '').split(',').map(v => v.trim()).filter(Boolean)])
    : new Set(['127.0.0.1', 'localhost']);
  if (!allowedHosts.has(host.hostname)) { res.writeHead(403); return res.end(); }
  const origin = host.origin;
  if (req.url.startsWith('/api/') && req.headers.origin && req.headers.origin !== origin) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: false, error: '本机接口不接受跨站请求。' }));
  }
  next();
});
const agentDiscovery = registerAgentDiscovery(server, DATA_DIR);
registerCreativeApi(server, { registry: agentDiscovery.registry });
registerMaterialRenderApi(server, { registry: agentDiscovery.registry });
registerShowroom(server,DATA_DIR);
for (const register of [registerReviewApi, registerInteropApi, registerProjectApi, registerAssetApi, registerBlenderApi, registerExportApi, registerMaterialsApi]) register(server);
app.use('/api', (req, res) => {
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: '接口不存在。' }));
});

app.use('/examples', sirv(fileURLToPath(new URL('../../examples', import.meta.url)), {dev:true}));

const port = Number(process.env.OPENBOX3D_PORT || 0);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('OPENBOX3D_PORT 必须是 0–65535 的整数。');
const listenHost=process.env.ZERO_G_WEB === '1' ? (process.env.ZERO_G_HOST || '0.0.0.0') : '127.0.0.1';
let stopping = false;
const stopped = new Promise(resolve => {
  const stop = () => { stopping = true; resolve(); };
  // 终端和 npm 可能先后转发同一信号。清理完成前不能让第二次信号中断解锁。
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
});
const lock = await acquireDirectoryLock(DATA_DIR);
let vite, published = false;
try {
  if (process.argv.includes('--dev')) {
    const { createServer } = await import('vite');
    vite = await createServer({ root: fileURLToPath(new URL('../',import.meta.url)), server: {
      middlewareMode: true, hmr: { server: httpServer },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.openbox3d*/**'] }
    }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const client = fileURLToPath(new URL('../../dist/local', import.meta.url));
    await access(`${client}/index.html`).catch(() => { throw new Error('尚未构建，请先运行 npm run build。'); });
    // 本机允许重建前端；逐次查找文件，避免静态索引指向已被替换的 chunk。
    app.use(sirv(client, { single: true, dev: true, gzip: true }));
  }

  if (!stopping) {
    await once(httpServer.listen(port, listenHost), 'listening');
    const origin = `http://127.0.0.1:${httpServer.address().port}`;
    await agentDiscovery.publish(origin);
    published = true;
    if (!stopping) {
      console.log('OpenBox3D: ' + origin);
    }
  }
  await stopped;
} finally {
  // 先停止接受请求。启动失败与正常退出都只释放本进程获得的锁。
  const closed = new Promise(resolve => httpServer.close(resolve));
  httpServer.closeAllConnections();
  try {
    await vite?.close();
    if (published) await agentDiscovery.remove();
  } finally {
    await closed;
    await lock.close();
  }
}
