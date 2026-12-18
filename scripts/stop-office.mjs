// Stops the office running in the background.
import { msg } from './lang.mjs';
try {
  const response = await fetch('http://127.0.0.1:5174/shutdown', { method: 'POST', signal: AbortSignal.timeout(2000) });
  console.log(response.ok ? msg('Ofis kapatıldı.', 'The office was closed.') : msg('Ofis kapatılamadı.', 'The office could not be closed.'));
} catch {
  console.log(msg('Ofis zaten kapalı.', 'The office is already closed.'));
}
