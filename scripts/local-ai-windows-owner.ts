import { execFile } from "node:child_process";
import type { Socket } from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const loopback = "127.0.0.1";

// Read the *client* endpoint of this live connection, then compare its process
// token's user SID to the PowerShell child running as the local server account.
const inspectPeer = `
$ErrorActionPreference = 'Stop'
$clientPort = [uint16]$env:GUITARCANVAS_CLIENT_PORT
$serverPort = [uint16]$env:GUITARCANVAS_SERVER_PORT
$connection = @(Get-NetTCPConnection -State Established -LocalAddress '127.0.0.1' -LocalPort $clientPort -RemoteAddress '127.0.0.1' -RemotePort $serverPort)
if ($connection.Count -ne 1) { exit 1 }
$ownerId = [uint32]$connection[0].OwningProcess
$process = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$ownerId"
if (-not $process) { exit 1 }
$owner = Invoke-CimMethod -InputObject $process -MethodName GetOwnerSid
if ($owner.ReturnValue -eq 0 -and $owner.Sid -eq [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value) { Write-Output 'owner' }
`.trim();
const encodedCommand = Buffer.from(inspectPeer, "utf16le").toString("base64");

export async function isLocalWindowsOwner(socket: Socket): Promise<boolean> {
  const { localPort, remotePort } = socket;
  const windowsDir = process.env.SystemRoot;
  if (process.platform !== "win32" || !windowsDir || socket.destroyed ||
      socket.localAddress !== loopback || socket.remoteAddress !== loopback ||
      !localPort || !remotePort) return false;

  try {
    const powershell = join(windowsDir, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const { stdout } = await run(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encodedCommand], {
      windowsHide: true,
      timeout: 10_000,
      maxBuffer: 16 * 1024,
      env: {
        ...process.env,
        GUITARCANVAS_CLIENT_PORT: String(remotePort),
        GUITARCANVAS_SERVER_PORT: String(localPort),
      },
    });
    return !socket.destroyed && stdout.trim() === "owner";
  } catch {
    return false;
  }
}
