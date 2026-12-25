// Starts the office apart from the program that asked for it. On Windows some tools (Antigravity) put every command into a job and end all
// of its processes when the command is done, "detached" ones too. A process that Windows itself starts (WMI) does not belong to that job.
import { spawnSync } from 'node:child_process';

const quoted = (text) => `'${text.replace(/'/g, "''")}'`;
/** The PowerShell lines that start `node <script> --log` in `folder` without a window. */
export const apartScript = (node, script, folder) => [
  "$ErrorActionPreference = 'Stop'",
  '$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }',
  `$made = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ${quoted(`"${node}" "${script}" --log`)}; CurrentDirectory = ${quoted(folder)}; ProcessStartupInformation = $startup }`,
  'exit $made.ReturnValue',
].join('\n');

/** True when Windows took the start over. Settings given only to this command would be lost that way, so then it is not used. */
export function startApart(script, folder, { platform = process.platform, env = process.env, run = spawnSync } = {}) {
  if (platform !== 'win32' || env.CHANNEL_OFFICE_SECRETS || env.OFFICE_PORT || env.OFFICE_WEB_PORT || env.OFFICE_TUNNEL) return false;
  const encoded = Buffer.from(apartScript(process.execPath, script, folder), 'utf16le').toString('base64');
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { stdio: 'ignore', windowsHide: true, timeout: 30_000 }).status === 0;
}
