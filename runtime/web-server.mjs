import path from 'node:path';
import { fileURLToPath } from 'node:url';

const runtime = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(runtime);
process.env.ZERO_G_WEB = '1';
process.env.OPENBOX3D_DATA_DIR ||= path.join(root, 'Data', 'Projects');
process.env.OPENBOX3D_PORT ||= '58176';
process.env.ZERO_G_HOST ||= '0.0.0.0';

await import('./check.mjs');
const { listen } = await import('./assistant.mjs');
listen();
await import('./app/server/index.mjs');
