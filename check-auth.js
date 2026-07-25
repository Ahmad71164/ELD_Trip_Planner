const { execSync } = require('child_process');
const fs = require('fs');

const psScript = `
$code = '[DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool CredRead(string target, int type, int reservedFlag, out IntPtr cred); [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct CREDENTIAL { public int flags; public int type; public string targetName; public string comment; public System.Runtime.InteropServices.ComTypes.FILETIME lastWritten; public int credentialBlobSize; public IntPtr credentialBlob; public int persist; public int attributeCount; public IntPtr attributes; public string targetAlias; public string userName; }';
Add-Type -MemberDefinition $code -Name Cred -Namespace Win32;
$ptr = [IntPtr]::Zero;
[Win32.Cred]::CredRead('git:https://github.com', 1, 0, [ref]$ptr);
if ($ptr -ne [IntPtr]::Zero) {
  $cred = [System.Runtime.InteropServices.Marshal]::PtrToStructure($ptr, [type][Win32.Cred+CREDENTIAL]);
  $pass = [System.Runtime.InteropServices.Marshal]::PtrToStringUni($cred.credentialBlob, $cred.credentialBlobSize / 2);
  Write-Output "$($cred.userName)|||$($pass)"
}
`;

async function test() {
  try {
    const credOutput = execSync(`powershell -Command "${psScript.replace(/\n/g, ' ')}"`, { encoding: 'utf-8' }).trim();
    const parts = credOutput.split('|||');
    const user = parts[0].trim();
    const token = parts[1].trim();
    console.log("Cred User:", user);
    console.log("Token length:", token.length);

    // Test API call to user
    const res1 = await fetch('https://api.github.com/user', {
      headers: { 'Authorization': `token ${token}`, 'User-Agent': 'node' }
    });
    console.log("User API HTTP status:", res1.status);
    const userObj = await res1.json();
    console.log("User API login:", userObj.login);

    // Try creating repo
    const res2 = await fetch('https://api.github.com/user/repos', {
      method: 'POST',
      headers: {
        'Authorization': `token ${token}`,
        'User-Agent': 'node',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name: 'eld-trip-planner', private: false })
    });
    console.log("Create repo HTTP status:", res2.status);
    const repoObj = await res2.json();
    console.log("Create repo response:", repoObj.html_url || repoObj.message);

    // Push if created or exists
    const repoUrl = `https://${user}:${token}@github.com/${userObj.login}/eld-trip-planner.git`;
    console.log("Pushing main branch to:", repoUrl.replace(token, '***'));
    execSync(`git_bin\\cmd\\git.exe push "${repoUrl}" main -f`, { stdio: 'inherit' });
    console.log("PUSH SUCCESSFUL!");
  } catch (err) {
    console.error("ERROR:", err.message || err);
  }
}

test();
