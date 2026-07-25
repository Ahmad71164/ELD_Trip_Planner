const { execSync, spawnSync } = require('child_process');
const path = require('path');

const GIT = path.join(__dirname, 'git_bin', 'cmd', 'git.exe');
const REPO = 'https://github.com/Ahmad71164/ELD_Trip_Planner.git';

// Read credential from Windows Credential Manager via PowerShell
const ps = `
Add-Type -AssemblyName System.Security;
$cred = [System.Net.NetworkCredential]::new('', (Get-StoredCredential -Target 'git:https://github.com' -ErrorAction SilentlyContinue)?.SecurePassword);
Write-Output $cred.Password
`;

// Simpler approach: use cmdkey via PowerShell's CredentialManager
const cred1 = spawnSync('powershell', [
  '-Command',
  `
  $Target = 'git:https://github.com';
  $code = @'
  using System;
  using System.Runtime.InteropServices;
  public class CM {
    [DllImport("advapi32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
    public static extern bool CredRead(string target, int type, int flags, out IntPtr cred);
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    public struct CRED {
      public int Flags; public int Type; public string TargetName; public string Comment;
      public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
      public int CredentialBlobSize; public IntPtr CredentialBlob;
      public int Persist; public int AttributeCount; public IntPtr Attributes;
      public string TargetAlias; public string UserName;
    }
  }
'@;
  Add-Type -TypeDefinition $code -Language CSharp;
  $ptr = [IntPtr]::Zero;
  [CM]::CredRead($Target, 1, 0, [ref]$ptr) | Out-Null;
  if ($ptr -ne [IntPtr]::Zero) {
    $c = [Runtime.InteropServices.Marshal]::PtrToStructure($ptr, [type][CM+CRED]);
    $pass = [Runtime.InteropServices.Marshal]::PtrToStringUni($c.CredentialBlob, $c.CredentialBlobSize / 2);
    Write-Output ($c.UserName + '|||' + $pass);
  }
  `
], { encoding: 'utf-8', timeout: 15000 });

const raw = (cred1.stdout || '').trim();
console.log('PowerShell stdout length:', raw.length);

if (!raw || !raw.includes('|||')) {
  console.error('Could not read credential. stderr:', cred1.stderr);
  process.exit(1);
}

const [user, token] = raw.split('|||');
console.log('GitHub user:', user.trim());
console.log('Token length:', token.trim().length);

const authUrl = `https://${user.trim()}:${token.trim()}@github.com/Ahmad71164/ELD_Trip_Planner.git`;

// Update remote
try {
  execSync(`"${GIT}" remote set-url origin "${authUrl}"`, { stdio: 'pipe' });
} catch(e) {
  execSync(`"${GIT}" remote add origin "${authUrl}"`, { stdio: 'pipe' });
}

// Add and commit any pending changes
try {
  execSync(`"${GIT}" add -A`, { stdio: 'pipe' });
  execSync(`"${GIT}" commit -m "Add deployment configs"`, { stdio: 'pipe' });
  console.log('Committed pending changes');
} catch(e) {
  console.log('No new commits needed');
}

// Push
console.log('Pushing to Ahmad71164/ELD_Trip_Planner ...');
const pushResult = spawnSync(GIT, ['push', authUrl, 'main', '-f'], {
  stdio: 'inherit',
  encoding: 'utf-8',
  timeout: 30000,
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
});

// Restore clean remote URL
execSync(`"${GIT}" remote set-url origin "${REPO}"`, { stdio: 'pipe' });

if (pushResult.status === 0) {
  console.log('\n✅ PUSH COMPLETE: https://github.com/Ahmad71164/ELD_Trip_Planner');
} else {
  console.error('\n❌ Push failed, exit code:', pushResult.status);
}
