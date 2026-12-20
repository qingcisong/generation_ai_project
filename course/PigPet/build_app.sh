#!/bin/bash
# 把小猪打包成可以双击打开的 PigPet.app，连同源代码压缩成一个 zip 发给同学
# 用法：在 PigPet 文件夹里运行  bash build_app.sh
set -e
cd "$(dirname "$0")"

NAME="PigPet-小猪桌宠"
OUT="dist/$NAME"
APP="$OUT/PigPet.app"

echo "🐷 1/6 编译（第一次大约 1–2 分钟）…"
# 有完整 Xcode 时可以编成 Intel + Apple 芯片都能用的通用版；只有命令行工具时只能编你这台电脑的芯片
if swift build -c release --arch arm64 --arch x86_64 >/dev/null 2>&1; then
    BIN="$(swift build -c release --arch arm64 --arch x86_64 --show-bin-path)"
    echo "    ✓ 通用版（Apple 芯片 + Intel 都能用）"
else
    swift build -c release
    BIN="$(swift build -c release --show-bin-path)"
    echo "    ✓ 只能在 Apple 芯片（M1 及以后）的 Mac 上运行"
fi

echo "🐷 2/6 组装 PigPet.app…"
rm -rf dist
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN/PigPet" "$APP/Contents/MacOS/PigPet"
cp Sources/PigPet/Resources/*.png "$APP/Contents/Resources/"
cp packaging/Info.plist "$APP/Contents/Info.plist"

echo "🐷 3/6 用小猪做 App 图标…"
ICONSET="$(mktemp -d)/AppIcon.iconset"
mkdir -p "$ICONSET"
for size in 16 32 128 256 512; do
    sips -z $size $size packaging/icon_1024.png --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
    double=$((size * 2))
    sips -z $double $double packaging/icon_1024.png --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns" || echo "    （图标没做成，不影响使用）"

echo "🐷 4/6 签名（本机签名，同学第一次打开需要点一下“仍要打开”）…"
codesign --force --deep --sign - "$APP"

echo "🐷 5/6 放进源代码…"
SRC="$OUT/源代码"
mkdir -p "$SRC"
cp -R Package.swift Sources packaging README.md build_app.sh "$SRC/"

echo "🐷 6/6 压缩…"
(cd dist && ditto -c -k --keepParent "$NAME" "$NAME.zip")

echo ""
echo "✅ 好了！"
echo "   先自己试一下：open \"$APP\""
echo "   发到群里的文件：$(pwd)/dist/$NAME.zip"
open dist
