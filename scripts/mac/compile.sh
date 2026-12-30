#!/bin/zsh
set -eu
cd "${0:A:h}/../.."
target="${1:?missing output path}"
include="$(xcode-select -p)/usr/include/swift"
flags=()
# Some upgrades of the standalone CLT leave two maps for SwiftBridging.
# Only hide the identical declaration inside this compiler invocation.
if [[ -f "$include/bridging.modulemap" && -f "$include/module.modulemap" ]] &&
   cmp -s <(grep -v "^//" "$include/bridging.modulemap") <(grep -v "^//" "$include/module.modulemap"); then
  tempdir=$(mktemp -d)
  trap 'rm -f "$tempdir/empty" "$tempdir/overlay.json"; rmdir "$tempdir"' EXIT
  touch "$tempdir/empty"
  printf '{"version":0,"roots":[{"type":"file","name":"%s/module.modulemap","external-contents":"%s/empty"}]}\n' "$include" "$tempdir" > "$tempdir/overlay.json"
  flags+=(-vfsoverlay "$tempdir/overlay.json")
fi
if [[ ${2:-} == --icon ]]; then
  swiftc "${flags[@]}" -parse-as-library -D PET_ICON_TOOL desktop/mac/Icon.swift -o "$target"
  exit
fi
swiftc "${flags[@]}" -O -target arm64-apple-macosx14.0 desktop/mac/Icon.swift desktop/mac/Storage.swift desktop/mac/main.swift -o "$target"
