import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPorts } from './ports.js';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const officeDataDir = path.join(projectRoot, 'workspace', '.office');
const ports = readPorts(projectRoot);
export const serverPort = ports.server;
export const webPort = ports.web;
/** Asked at every call, because the office can be opened (on another port) after the caller started. */
export const serverUrl = () => `http://127.0.0.1:${readPorts(projectRoot).server}`;

/** Browser requests are accepted only from the office screen's addresses. */
export const allowedOrigins = new Set([webPort, 5173, 4173].flatMap((port) => [`http://127.0.0.1:${port}`, `http://localhost:${port}`]));
