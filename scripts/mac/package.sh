#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/../.."
[[ "$(uname -sm)" == "Darwin arm64" ]] || { echo '需要 Apple Silicon Mac' >&2; exit 1; }
[[ -e node_modules/three/build/three.min.js ]] || npm ci --ignore-scripts
version=$(node -p 'require("./package.json").version')
name="Wanzhou-$version-macOS-arm64"
mkdir -p dist
work=$(mktemp -d "$PWD/dist/.build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
app="$work/image/小挽昼.app"
zsh scripts/mac/build.sh "$app"
ln -s /Applications "$work/image/Applications"
hdiutil create -quiet -volname "小挽昼 $version" -srcfolder "$work/image" -format UDZO "$work/$name.dmg"
hdiutil verify -quiet "$work/$name.dmg"
(cd "$work" && shasum -a 256 "$name.dmg" > "$name.dmg.sha256")
if [[ -f "dist/$name.dmg" ]]; then
  cp -p "dist/$name.dmg" "dist/$name.previous.dmg"
  (cd dist && shasum -a 256 "$name.previous.dmg" > "$name.previous.dmg.sha256")
fi
mv "$work/$name.dmg" "dist/$name.dmg"
mv "$work/$name.dmg.sha256" "dist/$name.dmg.sha256"
echo "本地试用包 $PWD/dist/$name.dmg"
