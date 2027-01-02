#!/bin/bash
# IDATA TOOLS - setup for a Mac that gives orders over Wi-Fi (no history, no secret inside). Run it in Terminal:
#   bash ~/Downloads/idata-MAC-setup.sh
# Node.js + the bridge go into one folder of this user, plus a small app that opens the bridge. No admin rights (no sudo).
# The bridge runs in a Terminal window on purpose: macOS 15+ may keep background programs away from the local network,
# while programs started from Terminal may use it. The page (src/monitor.js) fills in the bridge when it is downloaded.
# Written for the bash 3.2 that comes with macOS.
set -u
VER='v22.24.0'
SHA_ARM='3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b'
SHA_X64='c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741'
MJS='__MJS__'
DIR="$HOME/Library/Application Support/iData-Bridge"      # the folder name tells the bridge that an installer put it here
APP="$HOME/Applications/iData Bridge.app"
RUN="$DIR/adb-bridge.command"

fail() { printf '\n\033[31mFAILED · ติดตั้งไม่สำเร็จ: %s\033[0m\nถ่ายรูปหน้าต่างนี้ส่งมาได้เลย\n' "$1"; exit 1; }

[ "$(uname -s)" = Darwin ] || fail 'ไฟล์นี้ใช้กับเครื่อง Mac เท่านั้น'
[ "$(id -u)" != 0 ] || fail 'ไม่ต้องใช้ sudo ให้รันใหม่แบบปกติ'
[ "${#MJS}" -gt 100 ] || fail 'ไฟล์นี้ไม่สมบูรณ์ ให้โหลดใหม่จากหน้าไร้สาย'
os=$(sw_vers -productVersion)
[ "${os%%.*}" -ge 11 ] || fail "ต้องใช้ macOS 11 ขึ้นไป (เครื่องนี้ $os)"
# asked this way because uname says x86_64 inside Rosetta
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then ARCH=arm64; SHA=$SHA_ARM; else ARCH=x64; SHA=$SHA_X64; fi

echo "ติดตั้งตัวกลาง iData ไว้ที่ $DIR"
mkdir -p "$DIR" "$HOME/Applications" || fail 'สร้างโฟลเดอร์ไม่ได้'

# an update: stop only our own bridge (the node in this folder)
pkill -f "$DIR/node" 2>/dev/null && sleep 1
while nc -z 127.0.0.1 15037 >/dev/null 2>&1; do
  printf 'ตัวกลางเก่ายังเปิดอยู่ · ปิดหน้าต่างนั้นก่อน แล้วกด Enter / Close the old bridge window, then press Enter '
  read -r _ || fail 'ตัวกลางเก่ายังเปิดอยู่'
done

if [ "$("$DIR/node" --version 2>/dev/null)" = "$VER" ]; then echo '[1/3] Node.js มีแล้ว'
else
  echo '[1/3] กำลังโหลด Node.js (ประมาณ 50 MB)...'
  name="node-$VER-darwin-$ARCH"; tmp="$DIR/node.tar.gz"
  curl -fL --progress-bar "https://nodejs.org/dist/$VER/$name.tar.gz" -o "$tmp" || fail 'โหลด Node.js ไม่ได้ เช็กอินเทอร์เน็ตแล้วลองใหม่'
  [ "$(shasum -a 256 "$tmp" | cut -d' ' -f1)" = "$SHA" ] || { rm -f "$tmp"; fail 'ไฟล์ Node.js ที่โหลดมาไม่ตรงกับต้นฉบับ ลองใหม่อีกครั้ง'; }
  tar -xzf "$tmp" -C "$DIR" --strip-components 2 "$name/bin/node" || fail 'แตกไฟล์ Node.js ไม่ได้'
  rm -f "$tmp"
  [ "$("$DIR/node" --version 2>/dev/null)" = "$VER" ] || fail 'เปิด Node.js ไม่ได้ (คอมนี้อาจห้ามไว้ ให้ถามไอที)'
fi

echo '[2/3] วางตัวกลาง...'
printf '%s' "$MJS" | base64 -D > "$DIR/adb-bridge.mjs" && [ -s "$DIR/adb-bridge.mjs" ] || fail 'วางตัวกลางไม่ได้'
cat > "$RUN" <<'CMD' || fail 'วางตัวกลางไม่ได้'
#!/bin/bash
cd "$(dirname "$0")" || exit 1
printf '\033]0;IDATA TOOLS - ADB bridge\007\033[2t'      # window title, then out of the way into the Dock
"$PWD/node" adb-bridge.mjs
CMD
chmod +x "$RUN" || fail 'วางตัวกลางไม่ได้'

# lets the web page open the bridge (idata-bridge://). Nothing from the link is passed on; already open = nothing happens
echo '[3/3] สร้างแอป iData Bridge...'
make_app() {
  rm -rf "$APP" && osacompile -o "$APP" \
    -e 'on openBridge()' \
    -e 'set f to (POSIX path of (path to home folder)) & "Library/Application Support/iData-Bridge/adb-bridge.command"' \
    -e 'do shell script "/usr/bin/nc -z 127.0.0.1 15037 || /usr/bin/open -a Terminal " & quoted form of f' \
    -e 'end openBridge' \
    -e 'on run' -e 'openBridge()' -e 'end run' \
    -e 'on open location u' -e 'openBridge()' -e 'end open location' || return 1
  local p="$APP/Contents/Info.plist"
  plutil -replace CFBundleIdentifier -string com.idata-tools.bridge "$p" &&
  plutil -replace LSUIElement -bool true "$p" &&
  plutil -replace CFBundleURLTypes -json '[{"CFBundleURLName":"iData Bridge","CFBundleURLSchemes":["idata-bridge"]}]' "$p" || return 1
  xattr -cr "$APP"; codesign --force --sign - "$APP" || return 1      # the changed Info.plist needs a new local signature
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP"
}
log=$(make_app 2>&1) && app=1 || { app=0; echo "เว็บจะเปิดตัวกลางให้เองไม่ได้ · เปิดเองจากไฟล์นี้แทน: $RUN"; echo "$log"; }

open -a Terminal "$RUN" || fail "เปิดตัวกลางไม่ได้ · ดับเบิลคลิกไฟล์นี้เอง: $RUN"
i=0; until nc -z 127.0.0.1 15037 >/dev/null 2>&1; do i=$((i + 1)); [ "$i" -lt 20 ] || fail 'ตัวกลางไม่ขึ้น · ดูข้อความในหน้าต่าง ADB bridge'; sleep 1; done
printf '\n\033[32mDONE · เสร็จแล้ว! ตัวกลางเปิดอยู่ในหน้าต่าง Terminal อีกอัน (ย่ออยู่ที่ Dock) ให้เปิดค้างไว้ แล้วกลับไปที่เว็บ\033[0m\n'
[ "$app" = 1 ] && echo 'ครั้งต่อไป เข้าหน้าไร้สายในเว็บ แล้วเว็บจะเปิดให้ หรือค้นหาแอป iData Bridge ด้วย Cmd+Space'
echo 'ปิดหน้าต่างนี้ และลบไฟล์ติดตั้งนี้ได้เลย'
