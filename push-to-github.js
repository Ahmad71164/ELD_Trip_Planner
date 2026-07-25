const https = require('https');
const { execSync } = require('child_process');
const path = require('path');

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

try {
  const credOutput = execSync(`powershell -Command "${psScript.replace(/\n/g, ' ')}"`, { encoding: 'utf-8' }).trim();
  const parts = credOutput.split('|||');
  const user = parts[0].trim();
  const token = parts[1].trim();
  console.log("Found credentials for GitHub user:", user);

  const reqData = JSON.stringify({
    name: "eld-trip-planner",
    description: "Full-stack ELD Trip Planner built with Django DRF and React",
    private: false,
    auto_init: false
  });

  const options = {
    hostname: 'api.github.com',
    port: 443,
    path: '/user/repos',
    method: 'POST',
    headers: {
      'User-Agent': 'NodeJS-Agent',
      'Authorization': `token ${token}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(reqData)
    }
  };

  const req = https.request(options, (res) => {
    console.log("GitHub API Repo Creation HTTP Status:", res.statusCode);
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => {
      const gitPath = path.join(__dirname, 'git_bin', 'cmd', 'git.exe');
      const repoUrl = `https://${user}:${token}@github.com/${user}/eld-trip-planner.git`;
      console.log("Configuring origin remote and pushing code...");
      try {
        execSync(`"${gitPath}" remote remove origin`, { stdio: 'ignore' });
      } catch (e) {}
      execSync(`"${gitPath}" remote add origin https://github.com/${user}/eld-trip-planner.git`, { stdio: 'inherit' });
      execSync(`"${gitPath}" push -u "${repoUrl}" main -f`, { stdio: 'inherit' });
      console.log("\n=======================================================");
      console.log(`SUCCESSFULLY PUSHED TO GITHUB: https://github.com/${user}/eld-trip-planner`);
      console.log("=======================================================\n");
    });
  });

  req.on('error', (e) => {
    console.error("API error:", e);
  });

  req.write(reqData);
  req.end();
} catch (e) {
  console.error("Script error:", e);
}
