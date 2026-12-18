import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const serverPort = Number(process.env.OFFICE_PORT ?? 5174);
export const serverUrl = `http://127.0.0.1:${serverPort}`;
export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const officeDataDir = path.join(projectRoot, 'workspace', '.office');

/** Browser requests are accepted only from the office screen's addresses. */
export const allowedOrigins = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173']);
