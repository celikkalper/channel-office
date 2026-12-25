# Runs "open the office" inside a Windows job object, ends the whole job as Antigravity does, and checks that the office still answers.
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Job {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr CreateJobObject(IntPtr attributes, string name);
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool TerminateJobObject(IntPtr job, uint code);
}
'@
function Open-InJob([string]$arguments) {
  $job = [Job]::CreateJobObject([IntPtr]::Zero, $null)
  $process = Start-Process node -ArgumentList $arguments -PassThru -NoNewWindow
  if (-not [Job]::AssignProcessToJobObject($job, $process.Handle)) { throw 'The process could not be put into the job.' }
  if (-not $process.WaitForExit(120000)) { throw 'Opening the office took too long.' }
  [void][Job]::TerminateJobObject($job, 1)
  Start-Sleep -Seconds 5
}
function Test-Office { try { (Invoke-WebRequest 'http://127.0.0.1:5173/' -TimeoutSec 5).StatusCode -eq 200 } catch { $false } }

Open-InJob 'scripts/ensure-office.mjs'
if (-not (Test-Office)) { Get-Content workspace/.office/office.log -ErrorAction SilentlyContinue; throw 'The office was closed together with the command.' }
npm run office:stop
Start-Sleep -Seconds 3
if (Test-Office) { throw 'The office did not close.' }

# The same with the ordinary way, to be sure that this check can fail.
$env:OFFICE_PORT = '5174'
Open-InJob 'scripts/ensure-office.mjs'
if (Test-Office) { throw 'The check proves nothing: the ordinary way survived too.' }
Write-Output 'The office outlives the command that opened it.'
exit 0
