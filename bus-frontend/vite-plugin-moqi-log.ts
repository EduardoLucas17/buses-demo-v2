import fs from 'node:fs';
import path from 'node:path';
import type { Connect } from 'vite';
import type { Plugin } from 'vite';

type MoqiLogEntry = {
  ts: string;
  type: 'speech' | 'event' | 'user';
  screen?: string;
  lang?: string;
  text?: string;
  kind?: string;
  detail?: Record<string, unknown>;
};

function formatLine(e: MoqiLogEntry): string {
  if (e.type === 'user') {
    return `[${e.ts}] USER | ${e.screen ?? '?'} | ${(e.text ?? '').replace(/\s+/g, ' ').trim()}`;
  }
  if (e.type === 'speech') {
    return `[${e.ts}] TTS | ${e.screen ?? '?'} | ${e.lang ?? ''} | ${(e.text ?? '').replace(/\s+/g, ' ').trim()}`;
  }
  const d = e.detail ? ` ${JSON.stringify(e.detail)}` : '';
  return `[${e.ts}] ${e.kind ?? 'event'} | ${e.screen ?? '?'}${d}`;
}

function attachMoqiLogMiddleware(middlewares: Connect.Server): void {
  middlewares.use('/__kiosk_moqi_log', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const logDir = path.resolve(__dirname, 'logs');
        fs.mkdirSync(logDir, { recursive: true });
        const logPath = path.join(logDir, 'moqi-voice.log');
        const raw = Buffer.concat(chunks).toString('utf8');
        const entry = JSON.parse(raw) as MoqiLogEntry;
        fs.appendFileSync(logPath, `${formatLine(entry)}\n`, 'utf8');
      } catch (err) {
        console.warn('[moqi-log-file]', err);
      }
      res.statusCode = 204;
      res.end();
    });
  });
}

/**
 * En `pnpm dev` / `vite preview`: POST `/__kiosk_moqi_log` → `logs/moqi-voice.log` en el repo.
 */
export function moqiLogFilePlugin(): Plugin {
  return {
    name: 'moqi-log-file',
    configureServer({ middlewares }) {
      attachMoqiLogMiddleware(middlewares);
    },
    configurePreviewServer({ middlewares }) {
      attachMoqiLogMiddleware(middlewares);
    },
  };
}
