#!/bin/sh
# Installs the downloader binary for this system from a GitHub release.
#   DOWNLOADER_VERSION  release to install, such as 0.2.0 (default: newest)
#   DOWNLOADER_BIN_DIR  directory to install into (default: ~/.local/bin)
set -eu

repo=totallynotdavid/downloader
bin_dir=${DOWNLOADER_BIN_DIR:-"$HOME/.local/bin"}

fail() {
  echo "error: $*" >&2
  exit 1
}

case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  *) fail "no binary for $(uname -s); Windows takes downloader-windows-x64.zip from https://github.com/$repo/releases" ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  aarch64 | arm64) arch=arm64 ;;
  *) fail "no binary for $(uname -m)" ;;
esac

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

asset="downloader-$os-$arch.tar.gz"
url="https://github.com/$repo/releases/download/$tag"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "Downloading $asset from $tag" >&2
curl -fsSL -o "$tmp/$asset" "$url/$asset"
curl -fsSL -o "$tmp/SHA256SUMS" "$url/SHA256SUMS"

expected=$(grep " $asset\$" "$tmp/SHA256SUMS" | cut -d ' ' -f 1)
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$asset" | cut -d ' ' -f 1)
else
  actual=$(shasum -a 256 "$tmp/$asset" | cut -d ' ' -f 1)
fi
[ -n "$expected" ] && [ "$expected" = "$actual" ] || fail "checksum mismatch for $asset"

tar -xzf "$tmp/$asset" -C "$tmp"
mkdir -p "$bin_dir"
mv "$tmp/downloader" "$bin_dir/downloader"
chmod +x "$bin_dir/downloader"
echo "Installed $("$bin_dir/downloader" --version) to $bin_dir/downloader" >&2

case ":$PATH:" in
  *":$bin_dir:"*) ;;
  *) echo "Add $bin_dir to your PATH to run downloader." >&2 ;;
esac
