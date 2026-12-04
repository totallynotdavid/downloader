#!/bin/sh
# CLI releases up to 0.3.0 print this URL when a newer release exists, so it
# stays and runs the installer in apps/cli with the same environment.
set -eu
curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/apps/cli/install.sh | sh
