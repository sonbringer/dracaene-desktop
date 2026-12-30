#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/../.."
model="${PET_MODEL_DIR:-$PWD/assets/德蕾琪娜}"
[[ -d "$model" ]] || { echo '请将 PET_MODEL_DIR 指向本机原版人物目录' >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
app="$work/小挽昼.app"
zsh scripts/mac/build.sh "$app"
"$app/Contents/MacOS/Wanzhou" --check --model "$model"
