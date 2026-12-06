# Installs downloader from a GitHub release: the standalone downloader.exe.
#   DOWNLOADER_VERSION  release to install, such as 0.3.0 (default: newest)
#   DOWNLOADER_BIN_DIR  directory to install into (default: %LOCALAPPDATA%\downloader)
# Runs as `irm https://downloader.rising.sh/install.ps1 | iex`, so it is a
# function: `exit` would close the caller's terminal.

function Install-Downloader {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

  $repo = 'totallynotdavid/downloader'
  $binDir = $env:DOWNLOADER_BIN_DIR
  if (-not $binDir) { $binDir = Join-Path $env:LOCALAPPDATA 'downloader' }

  # The repository releases two packages, so GitHub's "latest" may be the
  # library. The newest CLI release is the first downloader-cli tag listed.
  if ($env:DOWNLOADER_VERSION) {
    $tag = 'downloader-cli-v' + $env:DOWNLOADER_VERSION.TrimStart('v')
  } else {
    $releases = Invoke-RestMethod "https://api.github.com/repos/$repo/releases?per_page=50"
    $tag = ($releases | Where-Object { $_.tag_name -like 'downloader-cli-v*' } |
      Select-Object -First 1).tag_name
    if (-not $tag) { throw "found no downloader-cli release on https://github.com/$repo/releases" }
  }

  $arch = $env:PROCESSOR_ARCHITEW6432
  if (-not $arch) { $arch = $env:PROCESSOR_ARCHITECTURE }
  if ($arch -and $arch -ne 'AMD64') {
    throw "no binary for $arch; take downloader-cli.tgz from https://github.com/$repo/releases and run it with Node 22.13 or newer"
  }

  $asset = 'downloader-windows-x64.zip'
  $url = "https://github.com/$repo/releases/download/$tag"
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("downloader-" + [Guid]::NewGuid())
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    Invoke-WebRequest "$url/SHA256SUMS" -OutFile (Join-Path $tmp 'SHA256SUMS')
    [Console]::Error.WriteLine("Downloading $asset from $tag")
    Invoke-WebRequest "$url/$asset" -OutFile (Join-Path $tmp $asset)

    $line = Get-Content (Join-Path $tmp 'SHA256SUMS') |
      Where-Object { $_ -match " $([regex]::Escape($asset))$" } | Select-Object -First 1
    $expected = if ($line) { ($line -split ' ')[0] } else { '' }
    $actual = (Get-FileHash (Join-Path $tmp $asset) -Algorithm SHA256).Hash
    if (-not $expected -or $expected -ne $actual) { throw "checksum mismatch for $asset" }

    Expand-Archive (Join-Path $tmp $asset) -DestinationPath $tmp -Force
    New-Item -ItemType Directory -Path $binDir -Force | Out-Null
    Move-Item (Join-Path $tmp 'downloader.exe') (Join-Path $binDir 'downloader.exe') -Force
  } finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }

  $exe = Join-Path $binDir 'downloader.exe'
  [Console]::Error.WriteLine("Installed $(& $exe --version) to $exe")

  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (($userPath -split ';') -notcontains $binDir) {
    [Environment]::SetEnvironmentVariable('Path', "$userPath;$binDir".TrimStart(';'), 'User')
    [Console]::Error.WriteLine("Added $binDir to your PATH. Open a new terminal to run downloader.")
  }
}

Install-Downloader
