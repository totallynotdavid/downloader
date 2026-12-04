#!/bin/sh
# Installs downloader from a GitHub release. With Node 22.13 or newer on PATH it
# installs the 80 KB Node script; otherwise the standalone binary, which embeds
# the Bun runtime and is about 100 MB.
#   DOWNLOADER_VERSION  release to install, such as 0.3.0 (default: newest)
#   DOWNLOADER_BIN_DIR  directory to install into (default: ~/.local/bin)
#   DOWNLOADER_BINARY   set to 1 to install the binary even when Node is present
set -eu

repo=totallynotdavid/downloader
bin_dir=${DOWNLOADER_BIN_DIR:-"$HOME/.local/bin"}

fail() {
  echo "error: $*" >&2
  exit 1
}

# node_fits succeeds when node is on PATH at 22.13 or newer.
node_fits() {
  command -v node >/dev/null 2>&1 || return 1
  node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)' 2>/dev/null
}

# The repository releases two packages, so GitHub's "latest" may be the
# library. The newest CLI release is the first downloader-cli tag listed.
if [ -n "${DOWNLOADER_VERSION:-}" ]; then
  tag="downloader-cli-v${DOWNLOADER_VERSION#v}"
else
  tag=$(curl -fsSL "https://api.github.com/repos/$repo/releases?per_page=50" |
    grep -o '"tag_name": *"downloader-cli-v[^"]*"' | head -n 1 | sed 's/.*"\(downloader-cli-v[^"]*\)"/\1/') ||
    true
  [ -n "$tag" ] || fail "found no downloader-cli release on https://github.com/$repo/releases"
fi

url="https://github.com/$repo/releases/download/$tag"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL -o "$tmp/SHA256SUMS" "$url/SHA256SUMS"

# Releases before 0.3.0 carry no downloader-cli.tgz.
if [ "${DOWNLOADER_BINARY:-}" != 1 ] && node_fits && grep -q " downloader-cli.tgz\$" "$tmp/SHA256SUMS"; then
  asset=downloader-cli.tgz
  member=package/dist/downloader.js
else
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) fail "no binary for $(uname -s); install Node 22.13 or newer, or take downloader-windows-x64.zip from https://github.com/$repo/releases" ;;
  esac
  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) fail "no binary for $(uname -m); install Node 22.13 or newer" ;;
  esac
  asset="downloader-$os-$arch.tar.gz"
  member=downloader
fi

echo "Downloading $asset from $tag" >&2
curl -fsSL -o "$tmp/$asset" "$url/$asset"

expected=$(grep " $asset\$" "$tmp/SHA256SUMS" | cut -d ' ' -f 1)
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$asset" | cut -d ' ' -f 1)
else
  actual=$(shasum -a 256 "$tmp/$asset" | cut -d ' ' -f 1)
fi
[ -n "$expected" ] && [ "$expected" = "$actual" ] || fail "checksum mismatch for $asset"

tar -xzf "$tmp/$asset" -C "$tmp" "$member"
mkdir -p "$bin_dir"
mv "$tmp/$member" "$bin_dir/downloader"
chmod +x "$bin_dir/downloader"
echo "Installed $("$bin_dir/downloader" --version) to $bin_dir/downloader" >&2

case ":$PATH:" in
  *":$bin_dir:"*) ;;
  *) echo "Add $bin_dir to your PATH to run downloader." >&2 ;;
esac
