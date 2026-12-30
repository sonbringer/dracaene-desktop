#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/../.."
target="${1:?请指定新的应用目录}"
[[ ! -e "$target" ]] || { echo "构建目录已存在 $target" >&2; exit 1; }
mkdir -p "$target/Contents/"{MacOS,Resources}
res="$target/Contents/Resources"
node scripts/bundle.mjs "$res"
zsh scripts/mac/compile.sh "$target/Contents/MacOS/Wanzhou"
tempdir=$(mktemp -d)
trap 'rm -rf "$tempdir"' EXIT
mkdir "$tempdir/Pet.iconset"
zsh scripts/mac/compile.sh "$tempdir/Icon" --icon
"$tempdir/Icon" "$tempdir/Pet.iconset"
iconutil -c icns -o "$res/Pet.icns" "$tempdir/Pet.iconset"
version=$(node -p 'require("./package.json").version')
cat > "$target/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>local.wanzhou.pet</string>
  <key>CFBundleName</key><string>小挽昼</string>
  <key>CFBundleDisplayName</key><string>小挽昼</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleExecutable</key><string>Wanzhou</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleIconFile</key><string>Pet</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>LSUIElement</key><true/>
  <key>NSDesktopFolderUsageDescription</key><string>读取你选择的桌面模型目录中的 PMX 和贴图。</string>
  <key>NSDownloadsFolderUsageDescription</key><string>读取你选择的下载目录中的 PMX 和贴图。</string>
  <key>NSDocumentsFolderUsageDescription</key><string>读取你选择的文稿目录中的 PMX 和贴图。</string>
</dict></plist>
PLIST
plutil -lint "$target/Contents/Info.plist"
codesign --force --sign - --timestamp=none "$target"
codesign --verify --strict "$target"
node scripts/mac/audit.mjs "$target"
