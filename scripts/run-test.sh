#!/bin/sh
set -eu

# この PC に専用 slice がある場合だけ、並行起動したテストにも合計の上限を適用する。
if [ -f "${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/wwwyyytests.slice" ]; then
    exec systemd-run --user --scope --quiet --slice=wwwyyytests.slice -- "$@"
fi
exec "$@"
