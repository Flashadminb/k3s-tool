// End-to-end check of the page against a fake device. Run: node test/run.mjs
// Shell commands really run (with dash, close to Android's sh) on a fake /sdcard in a temp folder.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // globally installed in CI image; or npm i -D playwright
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, chmodSync, symlinkSync, rmSync } from "node:fs";
import { open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import http from "node:http";

const ROOT = mkdtempSync(join(tmpdir(), "k3s-"));
const SD = join(ROOT, "sdcard"), BIN = join(ROOT, "bin"), TMP = join(ROOT, "tmp");
// Like Android, /sdcard is a symlink to the real storage folder (find must be told to follow it)
mkdirSync(join(ROOT, "storage")); symlinkSync(join(ROOT, "storage"), SD);
const put = (p, kb) => { mkdirSync(join(p, ".."), { recursive: true }); writeFileSync(p, Buffer.alloc(kb * 1024, 1)); };
put(join(SD, "DCIM/Camera/IMG_001.jpg"), 200); put(join(SD, "DCIM/Camera/VID_002.mp4"), 900);
put(join(SD, "camera&muxer/scan 1.jpg"), 180); put(join(SD, "camera&muxer/scan 2.JPG"), 180); put(join(SD, "camera&muxer/notes.txt"), 1);
put(join(SD, "Pictures/Screenshots/s.png"), 50);
put(join(SD, "Android/data/some.app/cache/thumb.jpg"), 10);
put(join(SD, "Documents/fk/imagePath/success/q9.jpg"), 20);   // a new model keeping Flash Kit photos elsewhere
for (let i = 0; i < 60; i++) put(join(SD, "imagePath/success", `2026112${i % 3}`, `img${i}.jpg`), 40);
for (let i = 0; i < 5; i++) put(join(SD, "imagePath/fail", `bad ${i}'s.jpg`), 30);   // spaces + quote in names
for (let i = 0; i < 3; i++) put(join(SD, "DCIM", `.trashed-1700-${i}.jpg`), 100);
put(join(SD, "Download/big video.mp4"), 3000);
mkdirSync(BIN, { recursive: true }); mkdirSync(TMP, { recursive: true });

const stub = (name, body) => { writeFileSync(join(BIN, name), "#!/bin/sh\n" + body + "\n"); chmodSync(join(BIN, name), 0o755); };
// the company launcher on the fake devices: the file "il-pkg" gives it another name (CT48: "Enterprise Launcher")
const ILP = `$(cat "${join(ROOT, "il-pkg")}" 2>/dev/null || echo com.android.app.ilauncher)`;
stub("getprop", `OLD=; [ "$SERIAL" = TESTSERIAL003 ] && OLD=1
case "$1" in sys.boot_completed) echo 1;; ro.product.model) [ "$SERIAL" = TESTSERIAL002 ] && echo Q9 || { [ -n "$OLD" ] && echo "95W Series" || echo K3S; };; ro.product.manufacturer) echo Urovo;; ro.build.version.release) [ -n "$OLD" ] && echo 6.0 || echo 11;; ro.build.version.sdk) [ -n "$OLD" ] && echo 23 || echo 30;;
 sys.boot.reason.last) [ -n "$OLD" ] || cat "${join(ROOT, "boot-")}$SERIAL" 2>/dev/null || echo cold,powerkey;; sys.boot.reason) [ -n "$OLD" ] || echo cold,powerkey;; ro.boot.bootreason) echo power_key;; persist.sys.boot.reason.history) [ -n "$OLD" ] || printf 'cold,powerkey,1766600000\\nreboot,1766500000\\n';; esac`);
// TESTSERIAL003 plays an Android 6 device: no cmd, no find, no xargs, toolbox df ("11.6G 2.1G ..." and no -k)
stub("find", `[ "$SERIAL" = TESTSERIAL003 ] && { echo "sh: find: not found" >&2; exit 127; }; exec /usr/bin/find "$@"`);
stub("xargs", `[ "$SERIAL" = TESTSERIAL003 ] && { echo "sh: xargs: not found" >&2; exit 127; }; exec /usr/bin/xargs "$@"`);
stub("df", `if [ "$SERIAL" = TESTSERIAL003 ]; then [ "$1" = -k ] && { echo "df: Unknown option 'k'" >&2; exit 1; }; printf 'Filesystem               Size     Used     Free   Blksize\n%s     11.6G     2.1G     9.5G   4096\n' "$1"; else exec /usr/bin/df "$@"; fi`);
stub("dumpsys", `IL=$(cat "${join(ROOT, "il-")}$SERIAL" 2>/dev/null)
case "$1" in
 wallpaper) [ -f "${join(ROOT, "wall-stuck")}" ] && n=1 || n=$(grep -c "^$SERIAL" "${join(ROOT, "wall-done")}" 2>/dev/null); printf 'System wallpaper state:\n User 0: id=%s\n' "\${n:-0}";;
 user) echo "        mDefaultRestrictions:"; echo "            no_wallpaper"; [ -n "$IL" ] && [ "$IL" != out ] && [ "$IL" != open ] && echo "    no_usb_file_transfer";;
 battery) [ -f "${join(ROOT, "unplugged-")}$SERIAL" ] && { p=false; c=3; } || { p=true; c=2; }; printf "  AC powered: false\\n  USB powered: $p\\n  status: $c\\n"; printf '  health: 2\\n  level: %s\\n  temperature: 312\\n' "$(cat "${join(ROOT, "bat-")}$SERIAL" 2>/dev/null || echo 76)";;
 package) if [ "$2 $3" = "-f r" ]; then [ "$SERIAL" = TESTSERIAL003 ] || exit 0
    t() { printf '        1a2b %s filter 3c4d\\n          Action: "android.intent.action.MAIN"\\n          Category: "android.intent.category.%s"\\n' "$1" "$2"; }
    printf 'Activity Resolver Table:\\n  Non-Data Actions:\\n      android.intent.action.MAIN:\\n'; for x in com.flashexpress.kit jp.naver.line.android com.idata.iscan com.android.settings com.android.chrome com.oem.bloat com.oem.desk; do t $x/.Main LAUNCHER; done
    t com.oem.desk/.Desk HOME; t com.oem.quiet/.Hidden DEFAULT; printf '\\nReceiver Resolver Table:\\n'; t com.oem.quiet/.Rcv LAUNCHER
  elif [ "$2" = com.oem.home ]; then echo "        android.intent.category.HOME"; elif [ "$2" = com.android.settings ]; then printf 'Activity Resolver Table:\\n  Non-Data Actions:\\n      android.intent.action.MAIN:\\n        abc com.android.settings/.Settings filter\\n        abd com.android.settings/.Settings$WifiSettingsActivity filter\\n        abe com.android.settings/.network.NetworkProviderSettings filter\\n        abf com.android.settings/.FallbackHome filter\\n        abg com.android.settings/.SubSettings filter\\n        abh com.android.settings/.Settings$AppInfoActivity filter\\n\\nReceiver Resolver Table:\\n        abi com.android.settings/.SomeReceiver filter\\n'; elif [ "$2" = ${ILP} ]; then echo "    versionName=$(cat "${join(ROOT, "il-ver")}" 2>/dev/null || echo 1.2.5)"; else echo "    versionName=1.2.$RANDOM"; fi;;
 connectivity) P="${join(ROOT, "p-")}$SERIAL"; ps=$(cat "$P" 2>/dev/null); [ -z "$ps" ] && exit 0; [ "$ps" = done ] && echo "  NetworkAgentInfo{ ni{[type: WIFI[]]} Capabilities: INTERNET&NOT_RESTRICTED&VALIDATED}" || echo "  NetworkAgentInfo{ ni{[type: WIFI[]]} Capabilities: INTERNET&NOT_RESTRICTED&CAPTIVE_PORTAL}";;
 activity) [ -f "${join(ROOT, "il-over")}" ] && [ -n "$IL" ] && [ "$IL" != out ] && echo "    * Hist  #0: ActivityRecord{4 u0 ${ILP}/.Main t4}"; [ -n "$IL" ] && [ "$IL" != out ] && { case "$IL" in dial) echo "  mResumedActivity: ActivityRecord{4 u0 com.google.android.dialer/.Main t4}"; exit 0;; app) echo "  mResumedActivity: ActivityRecord{4 u0 com.flashexpress.kit/.Main t4}"; exit 0;; set) echo "  mResumedActivity: ActivityRecord{4 u0 com.android.settings/.Settings t4}"; exit 0;; esac; echo "  mResumedActivity: ActivityRecord{4 u0 ${ILP}/.MainActivity t4}"; exit 0; }; case "$(cat "${join(ROOT, "p-")}$SERIAL" 2>/dev/null)" in open|err) echo "  mResumedActivity: ActivityRecord{3 u0 com.android.captiveportallogin/.CaptivePortalLoginActivity t9}"; exit 0;; esac; [ -f "${join(ROOT, "w-")}$SERIAL" ] && echo "  mResumedActivity: ActivityRecord{1 u0 com.android.wallpaper/.CropActivity t5}" || echo "  mResumedActivity: ActivityRecord{2 u0 com.android.launcher3/.Launcher t1}";;
 account) [ "$(cat "${join(ROOT, "g-")}$SERIAL" 2>/dev/null)" = done ] && echo "  Account {name=hub@example.com, type=com.google}";;
 device_policy) [ -n "$IL" ] && [ -f "${join(ROOT, "il-do")}" ] && { echo "  Device Owner: admin=ComponentInfo{${ILP}/.Admin} package=${ILP}"; exit 0; }; echo "  Device Owner: admin=ComponentInfo{com.mdm.agent/com.mdm.agent.Admin} package=com.mdm.agent";;
 wifi) printf '  mFactoryMacAddress: a0:b1:c2:00:00:0%s\\n  mWifiInfo SSID: "Hub", BSSID: 11:22:33:44:55:66, MAC: da:00:00:00:00:01, Supplicant state: COMPLETED\\n' "\${SERIAL#TESTSERIAL00}";;
 power) [ -f "${join(ROOT, "awake-")}$SERIAL" ] && echo "  mWakefulness=Awake" || echo "  mWakefulness=Asleep";;
esac`);
stub("svc", `echo "svc $*" >> "${join(ROOT, "calls.log")}"`);
// Android 6 as in AOSP 6.0.1: the cable may not switch apps off or on, only hide them; hidden ones are listed with -u only
stub("pm", `S="$PMSTATE"; touch "$S"
if [ "$SERIAL" = TESTSERIAL003 ]; then touch "$S.hid"; p=$(eval echo \\$$#)
  case "$1" in
   disable-user|enable) echo "Error: java.lang.SecurityException: Permission Denial: attempt to change component state from pid=1, uid=2000, package uid=10001" >&2; exit 1;;
   hide|unhide) [ -f "$S.no" ] && { echo "Error: java.lang.SecurityException: Neither user 2000 nor current process has android.permission.MANAGE_USERS." >&2; exit 1; }
     [ "$1" = hide ] && [ ! -f "$S.list" ] && cp "${join(TMP, "idata-tools-locked.txt")}" "$S.list"
     grep -vx "$p" "$S.hid" > "$S.hid.n"; mv "$S.hid.n" "$S.hid"; [ "$1" = hide ] && { echo "$p" >> "$S.hid"; echo "Package $p new hidden state: true"; } || echo "Package $p new hidden state: false"; exit 0;;
   list) all="com.flashexpress.kit com.zhiliaoapp.musically jp.naver.line.android com.idata.iscan"; sys="com.android.settings com.android.chrome com.oem.bloat com.oem.desk com.oem.quiet"
     case "$*" in *" -d"*) exit 0;; *"-3"*) l="$all";; *"-s"*) l="$sys";; *) l="$all $sys";; esac
     for x in $l; do case "$*" in *"-u"*) ;; *) grep -qx "$x" "$S.hid" && continue;; esac; echo "package:$x"; done; exit 0;;
  esac
fi
case "$1" in
 list) all="com.flashexpress.kit com.zhiliaoapp.musically com.mdm.agent jp.naver.line.android com.idata.iscan"; sys="com.android.settings com.android.chrome com.oem.bloat"; [ -s "${join(ROOT, "il-")}$SERIAL" ] && sys="$sys ${ILP}"
   case "$*" in *" -d"*) [ -f "$S.dis" ] && sed 's/^/package:/' "$S.dis"; exit 0;; *"-3"*) l="$all";; *"-s -u"*) l="$sys";; *"-s"*) l="$sys";; *) l="$all $sys";; esac
   for p in $l; do grep -qx "$p" "$S" && [ "$*" != "list packages -s -u" ] && continue; echo "package:$p"; done;;
 uninstall) p=$(eval echo \\$$#); [ "$p" = com.mdm.agent ] && { echo "Failure [DELETE_FAILED_DEVICE_POLICY_MANAGER]"; exit 1; }; echo "$p" >> "$S"; echo Success;;
 install-existing) echo "Package $2 installed for user: 0";;
 disable-user) p=$(eval echo \\$$#); echo "$p" >> "$S.dis"; echo "Package $p new state: disabled-user";;
 suspend) p=$(eval echo \\$$#); echo "$p" >> "$S.sus"; echo "Package $p new suspended state: true";;
 unsuspend) p=$(eval echo \\$$#); touch "$S.sus"; grep -vx "$p" "$S.sus" > "$S.sus.n"; mv "$S.sus.n" "$S.sus"; echo "Package $p new suspended state: false";;
 disable) p=$(eval echo \\$$#); echo "$p" >> "$S.comp"; echo "Component {$p} new state: disabled";;
 enable) p=$(eval echo \\$$#); [ -f "$S.no" ] && { echo "Error: java.lang.SecurityException: not allowed to change $p" >&2; exit 255; }; touch "$S.dis" "$S.comp"; grep -vx "$p" "$S.dis" > "$S.dis.n"; mv "$S.dis.n" "$S.dis"; grep -vxF "$p" "$S.comp" > "$S.comp.n"; mv "$S.comp.n" "$S.comp"; echo "Package $p new state: enabled";;
 install) echo Success;;
 trim-caches) ;;
esac`);
stub("cmd", `[ "$SERIAL" = TESTSERIAL003 ] && { echo "sh: cmd: not found" >&2; exit 127; }
[ "$1" = package ] && [ "$2" = install-existing ] && { grep -vx "$3" "$PMSTATE" > "$PMSTATE.n"; mv "$PMSTATE.n" "$PMSTATE"; echo "Package $3 installed for user: 0"; }
IL=$(cat "${join(ROOT, "il-")}$SERIAL" 2>/dev/null)
[ "$2" = resolve-activity ] && [ -f "${join(ROOT, "il-over")}" ] && { echo com.android.launcher3/.Launcher; exit 0; }
[ "$2" = resolve-activity ] && [ -n "$IL" ] && { case "$IL" in out|open) false;; *) true;; esac || { echo com.oem.home/.Home; exit 0; }; echo ${ILP}/.MainActivity; exit 0; }
[ "$2" = set-home-activity ] && { echo "cmd $*" >> "${join(ROOT, "calls.log")}"; [ -f "${join(ROOT, "il-noback")}" ] && { echo "Error: refused"; exit 1; }; echo home > "${join(ROOT, "il-")}$SERIAL"; echo Success; exit 0; }
if [ "$2" = query-activities ]; then
  case "$*" in *category.HOME*) echo "com.oem.home/.Home"; [ -f "${join(ROOT, "il-over")}" ] && exit 0; [ -n "$IL" ] && [ "$IL" != out ] && echo "${ILP}/.MainActivity"; exit 0;; *category.LAUNCHER*) [ -n "$IL" ] && echo "${ILP}/.Entry";; esac
  for p in com.flashexpress.kit jp.naver.line.android com.android.chrome com.android.settings; do grep -qx "$p" "$PMSTATE.dis" 2>/dev/null || echo "$p/.Main"; done
fi
if [ "$1" = statusbar ]; then P="${join(ROOT, "p-")}$SERIAL"; [ "$2" = expand-notifications ] && [ "$(cat "$P" 2>/dev/null)" = need ] && echo shade > "$P"; [ "$2" = collapse ] && [ "$(cat "$P" 2>/dev/null)" = shade ] && echo need > "$P"; exit 0; fi
if [ "$1" = wifi ]; then
  echo "cmd $*" >> "${join(ROOT, "calls.log")}"
  W="${join(ROOT, "wifi-")}$SERIAL"
  case "$2" in
    status) [ -f "$W" ] && printf 'Wifi is enabled\\nWifi is connected to "%s"\\n' "$(cat "$W")" || printf 'Wifi is enabled\\nWifi is not connected\\n';;
    connect-network) [ "$3" = OldAndroid ] && { echo "Security exception: Uid 2000 does not have access to wifi commands" >&2; exit 255; }; echo "$3" > "$W"; echo "Connection initiated";;
    list-scan-results) printf '    BSSID              Frequency      RSSI           Age(sec)     SSID                                 Flags\\n  a4:12:42:00:11:22       2437        -48             2.1         Flash-BPL                            [WPA2-PSK-CCMP][ESS]\\n  b8:27:eb:10:20:30       2462        -79             4.0         Guest Room                           [ESS]\\n';;
  esac
fi`);
stub("screencap", `cp "${join(ROOT, "shot.png")}" "$2"`);
stub("screenrecord", `echo fake > "$3"`);
for (const c of ["monkey", "settings"]) stub(c, `echo "$0 $*" >> "${join(ROOT, "calls.log")}"`);
// wallpaper screens: TESTSERIAL001 shows "Set wallpaper" then "Home and lock screens"; TESTSERIAL002 an unknown one
stub("am", `echo "$0 $*" >> "${join(ROOT, "calls.log")}"; case "$*" in *${ILP}/.Entry*) [ -f "${join(ROOT, "il-noback")}" ] || echo open > "${join(ROOT, "il-")}$SERIAL";; *CROP_AND_SET_WALLPAPER*) case "$SERIAL" in TESTSERIAL001|WIFISERIAL001) echo set;; *) echo custom;; esac > "${join(ROOT, "w-")}$SERIAL";; esac; true`);
stub("wm", `echo "Physical size: 720x1440"`);
// the helper that sets a wallpaper without a screen: answers what the file wq-SERIAL says, without one like Android 9 and older (no permission)
stub("app_process", `F="${join(ROOT, "wq-")}$SERIAL"; [ -f "$F" ] || { echo "ERR java.lang.SecurityException: must have permission android.permission.SET_WALLPAPER"; exit 0; }
[ -f "$CLASSPATH" ] && [ "$(head -c 3 "$3" | od -An -tx1 | tr -d ' ')" = ffd8ff ] || { echo "ERR no files"; exit 0; }
echo "WARNING: linker: something"; cat "$F"; [ "$(cat "$F")" = SET ] && echo "$SERIAL" >> "${join(ROOT, "wall-quiet")}"; true`);
// a person tapping "Apply now" on TESTSERIAL002's unknown wallpaper screen, as the touch screen reports it
stub("getevent", `[ "$1" = -lp ] && [ -p "${join(ROOT, "touch")}" ] && { printf 'add device 1: %s\n  ABS_MT_POSITION_X     : value 0, min 0, max 719\n  ABS_MT_POSITION_Y     : value 0, min 0, max 1439\n' "${join(ROOT, "touch")}"; exit 0; }
case "$1" in -lp) printf '  ABS_MT_POSITION_X     : value 0, min 0, max 719\n  ABS_MT_POSITION_Y     : value 0, min 0, max 1439\n';;
 -lt) W="${join(ROOT, "w-")}$SERIAL"; sleep 3; [ "$(cat "$W" 2>/dev/null)" = custom ] || exit 0
   printf '[ 1.000] /dev/input/event1: EV_ABS ABS_MT_TRACKING_ID 00000001\n[ 1.000] /dev/input/event1: EV_ABS ABS_MT_POSITION_X 0000015e\n[ 1.000] /dev/input/event1: EV_ABS ABS_MT_POSITION_Y 000004e2\n[ 1.000] /dev/input/event1: EV_KEY BTN_TOUCH DOWN\n[ 1.100] /dev/input/event1: EV_KEY BTN_TOUCH UP\n'
   sleep 2; rm -f "$W"; echo "$SERIAL-by-hand" >> "${join(ROOT, "wall-done")}";;
esac`);
stub("input", `echo "input $*" >> "${join(ROOT, "calls.log")}"; [ "$2" = 224 ] && touch "${join(ROOT, "awake-")}$SERIAL"
I="${join(ROOT, "il-")}$SERIAL"; il=$(cat "$I" 2>/dev/null)
if [ -n "$il" ]; then
  # iLauncher: exactly 4 quick taps on the clock line open the box, a tap beside it closes it again
  case "$1:$il" in
   keyevent:app|keyevent:dial) [ "$2" = 3 ] && echo home > "$I";;
   keyevent:home) [ "$2" = 82 ] && [ -f "${join(ROOT, "il-key")}" ] && echo apps > "$I";;
   tap:home) if [ -f "${join(ROOT, "il-icons")}" ]; then [ "$3" -gt 1000 ] && [ "$3" -lt 1140 ] && { echo dial > "$I"; exit 0; }; [ "$3" -gt 1140 ] || exit 0; fi
    [ -f "${join(ROOT, "il-old")}" ] && { [ "$2,$3" = 670,70 ] && echo apps > "$I"; exit 0; }; echo t >> "$I.n"; [ "$(wc -l < "$I.n")" -ge "$([ "$SERIAL" = WIFISERIAL001 ] && echo 3 || echo 4)" ] && { echo box > "$I"; rm -f "$I.n"; };;
   text:box) printf '%s' "$2" > "$I.pw";;
   tap:box) [ "$3" = 850 ] && { [ "$(cat "$I.pw" 2>/dev/null)" = 765432 ] && { [ -f "${join(ROOT, "il-old")}" ] && [ ! -f "${join(ROOT, "il-over")}" ] && echo out > "$I" || echo menu > "$I"; }; }; [ "$3" -lt 500 ] && echo home > "$I";;
   tap:apps) [ -f "${join(ROOT, "il-over")}" ] && { [ "$3" = 150 ] && echo box > "$I"; exit 0; }; [ "$3" = 240 ] && echo box > "$I";;
   tap:menu) [ "$3" = 1050 ] && [ ! -f "${join(ROOT, "il-stuck")}" ] && echo out > "$I";;
  esac
  exit 0
fi
G="${join(ROOT, "g-")}$SERIAL"; gs=$(cat "$G" 2>/dev/null)
W="${join(ROOT, "w-")}$SERIAL"; ws=$(cat "$W" 2>/dev/null)
P="${join(ROOT, "p-")}$SERIAL"; ps=$(cat "$P" 2>/dev/null)
if [ -n "$ps" ] && [ "$ps" != done ]; then
  # the login page: tapping a box focuses it and opens the keyboard, which pushes the page up 200 px
  K=0; [ -f "$P.kb" ] && K=200; f=$(cat "$P.focus" 2>/dev/null)
  case "$1" in
   tap) [ "$ps" = shade ] && [ "$3" = 150 ] && echo open > "$P"
     if [ "$ps" = open ] || [ "$ps" = err ]; then
       [ "$3" = $((640-K)) ] && { echo user > "$P.focus"; touch "$P.kb"; }
       [ "$3" = $((740-K)) ] && { echo pass > "$P.focus"; touch "$P.kb"; }
       if [ "$3" = $((860-K)) ]; then { [ "$(cat "$P.user" 2>/dev/null)" = hub1 ] && [ "$(cat "$P.pass" 2>/dev/null)" = goodpass ]; } && echo done > "$P" || echo err > "$P"; cp "$P.user" "$P.lastuser" 2>/dev/null; rm -f "$P.user" "$P.pass" "$P.focus" "$P.kb"; fi
     fi;;
   text) [ -n "$f" ] && printf '%s' "$2" >> "$P.$f";;
   keyevent) case " $* " in *" 67 "*) [ -n "$f" ] && : > "$P.$f";; esac
     # Tab moves User -> Password (TESTSERIAL002's page ignores Tab: the box must be tapped)
     case " $* " in *" 61 "*) [ "$f" = user ] && [ "$SERIAL" != TESTSERIAL002 ] && echo pass > "$P.focus";; esac
     case " $* " in *" 111 "*) rm -f "$P.kb";; esac;;
  esac
  exit 0
fi
case "$1" in text) case "$2" in *@*) echo pass > "$G";; *) [ "$gs" = pass ] && echo agree > "$G";; esac;; tap) [ "$gs" = agree ] && [ "$2" = 200 ] && echo done > "$G"; [ "$ws" = set ] && [ "$3" = 1050 ] && echo both > "$W"; [ "$ws" = both ] && [ "$3" = 650 ] && { rm -f "$W"; echo "$SERIAL" >> "${join(ROOT, "wall-done")}"; }; [ "$ws" = custom ] && [ "$3" = 1250 ] && { rm -f "$W"; echo "$SERIAL" >> "${join(ROOT, "wall-done")}"; };; keyevent) [ "$2" = 4 ] && rm -f "$W";; esac; true`);
// Google sign-in screens as uiautomator sees them: email field, then password field, then "I agree"
stub("uiautomator", `G="${join(ROOT, "g-")}$SERIAL"; gs=$(cat "$G" 2>/dev/null || echo email)
W="${join(ROOT, "w-")}$SERIAL"; ws=$(cat "$W" 2>/dev/null)
[ "$ws" = set ] && gs=wset; [ "$ws" = both ] && gs=wboth; [ "$ws" = custom ] && gs=wcustom
P="${join(ROOT, "p-")}$SERIAL"; case "$(cat "$P" 2>/dev/null)" in
 shade) gs=pshade;; open) gs=pform;; err) gs=perr;; esac
K=0; [ -f "$P.kb" ] && K=200; fo=$(cat "$P.focus" 2>/dev/null); ut=$(cat "$P.user" 2>/dev/null); [ -z "$ut" ] && ut=User
uf=false; [ "$fo" = user ] && uf=true; pf=false; [ "$fo" = pass ] && pf=true
F="<node text=\\"$ut\\" class=\\"android.widget.EditText\\" focused=\\"$uf\\" bounds=\\"[40,$((600-K))][680,$((680-K))]\\" /><node text=\\"\\" class=\\"android.widget.EditText\\" password=\\"true\\" focused=\\"$pf\\" bounds=\\"[40,$((700-K))][680,$((780-K))]\\" /><node text=\\"\\" content-desc=\\"LOGIN\\" class=\\"android.widget.Button\\" bounds=\\"[40,$((820-K))][680,$((900-K))]\\" />"
case "$(cat "${join(ROOT, "il-")}$SERIAL" 2>/dev/null)" in
 home) rm -f "${join(ROOT, "il-")}$SERIAL.n"; gs=ilhome;; dial) gs=ildial;; box) gs=ilbox;; menu) gs=ilmenu;; apps) gs=ilapps;; esac
[ "$gs" = ilhome ] && [ -f "${join(ROOT, "il-icons")}" ] && gs=ilicons; L=Phone; [ -f "${join(ROOT, "il-noname")}" ] && L=
case "$gs" in
 ilicons) n="<node text=\\"12:45\\" bounds=\\"[100,200][600,300]\\" /><node text=\\"Camera\\" bounds=\\"[400,900][520,940]\\" /><node text=\\"\\" class=\\"android.widget.ImageView\\" bounds=\\"[400,1010][520,1100]\\" /><node text=\\"$L\\" bounds=\\"[400,1105][520,1135]\\" /><node text=\\"SN:X K3S IP:1\\" bounds=\\"[0,1380][720,1430]\\" />";;
 ilhome) [ -f "${join(ROOT, "il-old")}" ] && n='<node text="" resource-id="com.android.app.ilauncher:id/more" class="android.widget.ImageView" clickable="true" bounds="[640,40][700,100]" /><node text="12:45" bounds="[100,200][600,300]" />' || n='<node text="12:45" bounds="[100,200][600,300]" />';;
 ildial) n='<node text="Search contacts" bounds="[60,60][660,140]" />';;
 ilbox) n='<node text="Please enter the password for advanced settings" bounds="[60,500][660,600]" /><node text="" class="android.widget.EditText" focused="true" bounds="[60,620][660,720]" /><node text="Cancel" bounds="[60,800][300,900]" /><node text="Confirm" bounds="[400,800][660,900]" />';;
 ilapps) n='<node text="Setting" bounds="[420,110][700,190]" /><node text="Exit" bounds="[420,200][700,280]" /><node text="765432" bounds="[60,300][400,350]" />'
  [ -f "${join(ROOT, "il-over")}" ] && n='<node text="Admin settings" bounds="[420,110][700,190]" /><node text="Device information" bounds="[420,200][700,280]" /><node text="Launched" bounds="[420,290][700,370]" />';;
 ilmenu) n='<node text="iLauncher Settings" bounds="[60,800][660,900]" /><node text="Exit iLauncher" bounds="[60,1000][660,1100]" />'
  [ -f "${join(ROOT, "il-over")}" ] && n='<node text="Launcher settings" bounds="[60,800][660,900]" /><node text="Exit" bounds="[60,1000][660,1100]" />';;
 pshade) n='<node text="BPLBHUB#Warehouse5G" bounds="[0,40][720,90]" /><node text="Sign in to Wi-Fi network" bounds="[0,100][720,200]" />';;
 pform) n="$F";;
 perr) n="$F"'<node text="Invalid password" bounds="[40,500][680,560]" />';;
 wcustom) n='<node text="Preview" bounds="[0,100][720,1100]" /><node text="Apply now" class="android.widget.Button" bounds="[100,1200][600,1300]" />';;
 wset) n='<node text="" content-desc="Set wallpaper" class="android.widget.Button" bounds="[100,1000][600,1100]" />';;
 wboth) n='<node text="Home screen" bounds="[100,400][600,500]" /><node text="Lock screen" bounds="[100,500][600,600]" /><node text="Home and lock screens" bounds="[100,600][600,700]" />';;
 email) n='<node text="" resource-id="identifierId" class="android.widget.EditText" password="false" bounds="[40,300][680,380]" />';;
 pass) n='<node text="" resource-id="password" class="android.widget.EditText" password="true" bounds="[40,300][680,380]" />';;
 agree) n='<node text="Google Terms" class="android.view.View" bounds="[0,100][720,200]" /><node text="I agree" class="android.widget.Button" clickable="true" bounds="[100,800][300,900]" />';;
 *) n='<node text="Accounts" class="android.widget.TextView" bounds="[0,0][720,100]" />';;
esac
printf '<?xml version="1.0"?><hierarchy rotation="0">%s</hierarchy>' "$n" > "$2"`);
stub("service", `P="${join(ROOT, "p-")}$SERIAL"; [ "$*" = "call statusbar 1" ] && [ "$(cat "$P" 2>/dev/null)" = need ] && echo shade > "$P"; true`);
stub("ime", `F="${join(ROOT, "ime-")}$SERIAL"; case "$1" in list) echo "com.google.android.googlequicksearchbox/com.google.android.voicesearch.ime.VoiceInputMethodService"; echo "com.idata.payment/.PasswordPaymentIME"; echo "com.google.android.inputmethod.latin/com.android.inputmethod.latin.LatinIME";; set) echo "$2" > "$F"; echo "Input method $2 selected for user #0";; enable) echo "Input method $2: already enabled";; esac`);
stub("settings", `echo "$0 $*" >> "${join(ROOT, "calls.log")}"; F="${join(ROOT, "settings-")}$SERIAL"; touch "$F"; case "$1" in list) [ "$2" = global ] && { echo "wifi_sleep_policy=\${SERIAL#TESTSERIAL00}"; echo "wifi_ap_passphrase=12345678"; echo "wifi_note=hello"; }; grep "^$2 " "$F" | cut -d" " -f2- | sed "s/ /=/";; put) grep -v "^$2 $3 " "$F" > "$F.n"; mv "$F.n" "$F"; echo "$2 $3 $4" >> "$F";; get) v=$(grep "^$2 $3 " "$F" | cut -d" " -f3); [ -z "$v" ] && [ "$3" = autofill_service ] && v=com.google.android.gms/com.google.android.gms.autofill.service.AutofillService; echo "$v";; delete) grep -v "^$2 $3 " "$F" > "$F.n"; mv "$F.n" "$F";; esac`);
// media store: "delete" drops the photos (only the ones the gallery knows: .jpg/.png) under the folder in the LIKE
stub("content", `if [ "$1" = delete ]; then echo "content $*" >> "${join(ROOT, "calls.log")}"; w=$(printf '%s' "$*" | sed -n "s/.*LIKE '\\(.*\\)\\/%' ESCAPE.*/\\1/p" | sed 's/\\\\\\\\//g'); [ -n "$w" ] || exit 0; p=$(printf '%s' "$w" | sed "s|^/storage/emulated/0|${SD}|"); [ -d "$p" ] && find -H "$p" -type f \\( -name '*.jpg' -o -name '*.png' \\) -exec rm -f {} +; exit 0; fi; echo "Row: 0 _id=42"`);
stub("logcat", `echo "11-27 10:00:00.000 I/Test: hello"`);
// 1x1 png
writeFileSync(join(ROOT, "shot.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

// a device with a storage folder of its own (sd-SERIAL) uses that one, the others share
const map = (s, serial) => s.replaceAll("/sdcard", serial && existsSync(join(ROOT, "sd-" + serial)) ? join(ROOT, "sd-" + serial) : SD).replaceAll("/data/local/tmp", TMP);
const unmap = (s) => s.replaceAll(SD, "/sdcard").replaceAll(TMP, "/data/local/tmp");
const shell = (serial, cmd) => {
  const r = spawnSync("dash", ["-c", map(cmd, serial)], { encoding: "utf8", env: { ...process.env, PATH: BIN + ":" + process.env.PATH, PMSTATE: join(ROOT, "pm-" + serial), SERIAL: serial } });
  return { out: unmap(r.stdout), err: unmap(r.stderr), code: r.status };
};

const html = readFileSync(new URL("../dist/test.html", import.meta.url));
const srv = http.createServer((q, s) => { s.setHeader("content-type", "text/html; charset=utf-8"); s.end(html); }).listen(0);
const url = `http://localhost:${srv.address().port}/`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.stack));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
// floating circles never hold still for the click checks: tests run with the still background
// the battery / screen question goes out every 4 s here instead of every 15 s, so that a late answer can be tested quickly
await page.addInitScript(() => { const real = window.setInterval; window.setInterval = (f, ms, ...a) => real(f, ms === 15000 ? 4000 : ms, ...a); });
await page.addInitScript(() => { try { localStorage.setItem("k3s-tool:fx", '"eco"'); localStorage.setItem("k3s-tool:fxV2", "1"); localStorage.setItem("k3s-tool:askGap", "[0,0]"); } catch (e) {} });
await page.exposeFunction("__sh", shell);
await page.exposeFunction("__push", (s, p, bytes) => { writeFileSync(map(p), Buffer.from(bytes)); });
await page.exposeFunction("__pull", (s, p) => Array.from(readFileSync(map(p))));
await page.goto(url);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok  " + m); } else { fail++; console.log("  FAIL " + m); } };
// still busy after 30 s: show what the page was doing
const idle = () => page.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 30000 }).catch(async (e) => { console.log("  still busy, newest log lines:\n" + (await page.textContent("#log")).slice(0, 2500)); throw e; });
const click = async (act) => { await page.click(`button[data-act=${act}]`); };
const accept = async () => { await page.waitForSelector("#dlg:not([hidden])"); await page.click("#dlgOk"); };
const trashCount = () => execFileSync("sh", ["-c", `find -H "${SD}" -type f -name '.trashed-*' | wc -l`]).toString().trim();
const count = (d) => existsSync(join(SD, d)) ? execFileSync("sh", ["-c", `find "${join(SD, d)}" -type f | wc -l`]).toString().trim() : "missing";

// a person leaves the iLauncher with "Setting · Exit" by hand while the page watches the touch screen
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const person = async (fast, more) => {
  writeFileSync(join(ROOT, "il-TESTSERIAL001"), "home"); execFileSync("mkfifo", [join(ROOT, "touch")]);
  const f = await open(join(ROOT, "touch"), "w"); let t = 100;
  const ev = (type, code, val) => { const b = Buffer.alloc(16); b.writeInt32LE(Math.floor(t), 0); b.writeInt32LE(Math.round((t % 1) * 1e6), 4); b.writeUInt16LE(type, 8); b.writeUInt16LE(code, 10); b.writeInt32LE(val, 12); return b; };
  const tap = (x, y, gap) => { t += gap; const down = [ev(3, 57, 1), ev(3, 53, x), ev(3, 54, y)]; t += 0.05; return f.write(Buffer.concat([...down, ev(3, 57, -1)])); };
  const next = async (x, y, state) => { await wait(3000); await tap(x, y, 3); writeFileSync(join(ROOT, "il-TESTSERIAL001"), state); };
  if (fast) { await wait(3000); await tap(670, 70, 3); await tap(560, 240, 0.7); writeFileSync(join(ROOT, "il-TESTSERIAL001"), "box"); }      // the menu is gone again before the screen was read
  else { await next(670, 70, "apps"); await next(560, 240, "box"); }
  // typing: the keyboard is switched to numbers first, and one key lies where Confirm was
  await wait(3000); for (const [x, y] of [[61, 1381], [111, 1111], [530, 850], [222, 1222], [333, 1133]]) await tap(x, y, 0.4);
  await next(530, 850, more ? "menu" : "out"); if (more) await next(360, 1050, "out");
  await wait(4000); await f.close(); rmSync(join(ROOT, "touch"), { force: true });
};

console.log("iLauncher daily codes: reading the IT page text");
{
  const il = await import("../src/ilpw.js");
  const now = new Date(2026, 11, 18);
  const m = il.parseIlPw("สำหรับวันที่ 16/12/2026 - 22/12/2026\nวันที่ 16: 100016\nวันที่ 17: 100017\nวันที่ 22: 100022", now);
  ok(m["2026-12-16"] === "100016" && m["2026-12-22"] === "100022" && Object.keys(m).length === 3, "week list read by date");
  const x = il.parseIlPw("สำหรับวันที่ 29/12/2026 - 04/01/2027\nวันที่ 31: 1\nวันที่ 1: 222222", now);
  ok(x["2027-01-01"] === "222222" && !x["2026-12-31"], "days after the month end go to the next month (short codes ignored)");
  ok(Object.keys(il.parseIlPw("hello", now)).length === 0, "text without codes gives nothing");
  ok(il.daysLeft(m, now) === 0 && il.daysLeft({ "2026-12-18": "a", "2026-12-19": "b" }, now) === 2, "days left counted from today");
  ok(!("2026-12-01" in il.mergeIlPw({ "2026-12-01": "1" }, { "2026-12-18": "2" }, now)), "old days dropped on save");
}

console.log("first visit");
ok(await page.isVisible("#tab-guide"), "first visit opens the setup guide");
await page.click("button[data-tab=data]");

console.log("guide menu");
await page.click("button[data-tab=guide]");
await page.click('.gmenu button[data-g="power"]');
ok(await page.isVisible('.gpage[data-g="power"]') && !(await page.isVisible('.gpage[data-g="start"]')), "guide shows one topic at a time");
ok((await page.textContent('.gpage[data-g="power"]')).includes("เปิดหน้าหลักของเครื่องคืนให้แล้ว"), "no-icons fix is in the guide");
await page.click('.gpage[data-g="power"] a[data-g-go="start"]', { timeout: 1000 }).catch(() => {});
await page.click('.gmenu button[data-g="start"]');
await page.click("button[data-tab=data]");

console.log("connect + counts");
await click("connect"); await idle();
await page.waitForFunction(() => !document.getElementById("cSuccess").textContent.includes("กำลัง"));
ok((await page.textContent("#cSuccess")).startsWith("60 ไฟล์"), "success count = 60: " + await page.textContent("#cSuccess"));
ok((await page.textContent("#cFail")).startsWith("5 ไฟล์"), "fail count = 5");
ok((await page.textContent("#cTrash")).startsWith("3 ไฟล์"), "trash count = 3");

console.log("iLauncher code card");
await page.click("button[data-tab=setup]");
{
  const d = new Date(), y = d.getFullYear(), mo = String(d.getMonth() + 1).padStart(2, "0"), dd = d.getDate();
  await page.fill("#ilPwText", `สำหรับวันที่ ${String(dd).padStart(2, "0")}/${mo}/${y} - xx\nวันที่ ${dd}: 765432`);
}
await click("ilPwSave");
ok((await page.textContent("#ilPwTable")).includes("765432") && (await page.$$("#ilPwTable tr.today")).length === 1, "pasted list saved, today marked");
await page.click("button[data-tab=device]");
ok((await page.textContent("#ilToday")).includes("ใช้อัตโนมัติ") && !(await page.textContent("#ilToday")).includes("765432"), "device card uses today's code, hidden until asked");
await page.click("#ilToday button");
ok((await page.textContent("#ilToday")).includes("765432"), "show button reveals today's code");
await page.click("button[data-tab=data]");

console.log("home tab (shortcuts)");
await page.click("button[data-tab=home]");
ok(await page.isVisible("#tab-home") && (await page.$$("#tab-home .htile")).length === 18, "home shows 18 shortcut tiles");
ok((await page.textContent("button[data-tab]")).includes("หน้าแรก"), "home is the first tab");
await page.fill("#homeSearch", "ค้างโลโก้");
ok((await page.$$eval("#tab-home .htile", (b) => b.filter((x) => !x.hidden).length)) === 1, "search 'ค้างโลโก้' leaves one tile");
await page.fill("#homeSearch", "wifi");
ok((await page.$$eval("#tab-home .htile", (b) => b.filter((x) => !x.hidden).length)) >= 2, "search 'wifi' finds the Wi-Fi tiles");
await page.fill("#homeSearch", "zzzz");
ok(await page.isVisible("#homeNone"), "no match says so");
await page.fill("#homeSearch", "ค้างโลโก้");
// the glow lasts 2.4 s: noted when it starts, as a busy computer may look too late
await page.evaluate(() => { const b = document.querySelector("button[data-act=bootFix]"); new MutationObserver(() => { if (b.classList.contains("hflash")) window.__glow = true; }).observe(b, { attributes: true, attributeFilter: ["class"] }); });
await page.click("#tab-home .htile:not([hidden])");
ok(await page.isVisible("#tab-apps") && await page.evaluate(() => window.__glow === true), "tile goes to the apps tab and makes the boot fix button glow");
// the apps tab may start loading its app list by itself: only the boot fix (or any question) would be wrong here
ok(!(await page.isVisible("#dlg:not([hidden])")) && !(await page.textContent("#busy")).includes("ซ่อมเครื่องค้างโลโก้"), "tile only navigates, starts no job");
await idle();
await page.click("button[data-tab=home]"); await page.fill("#homeSearch", "ไม่เจอเครื่อง");
await page.click("#tab-home .htile:not([hidden])");
ok(await page.isVisible('.gpage[data-g="fix"]'), "'web cannot find device' opens the guide's connect topic");
await page.click("button[data-tab=home]"); await page.fill("#homeSearch", "");
await page.click("button[data-tab=data]");
ok((await page.$$("#devices .satw")).length === 1, "device appears as a satellite");
ok((await page.textContent("#devCard")).includes("K3S"), "device card shows the model");

console.log("screen off: wake + ask to keep on");
await page.waitForSelector(".sat-tag.wake");
await page.click(".sat-tag.wake"); await accept(); await idle();
let calls0 = readFileSync(join(ROOT, "calls.log"), "utf8");
ok(calls0.includes("input keyevent 224") && calls0.includes("svc power stayon usb"), "screen woken and kept on after confirm");
ok(!(await page.isVisible(".sat-tag.wake")), "screen-off tag gone");

console.log("device name");
await click("nameDev"); await page.waitForSelector("#dlg:not([hidden])");
await page.fill("#dlgInput", "Hub-07"); await page.click("#dlgOk");
ok((await page.textContent(".satw")).includes("Hub-07") && (await page.textContent("#model")).includes("Hub-07"), "name shown in the circle and the card");
ok(await page.evaluate(() => JSON.parse(localStorage.getItem("k3s-tool:names"))["TESTSERIAL001"] === "Hub-07"), "name remembered for this serial");
ok(readFileSync(join(ROOT, "calls.log"), "utf8").includes("screen_brightness 255"), "naming flashes the device being named");
ok(readFileSync(join(TMP, "idata-tools-name.txt"), "utf8").trim() === "Hub-07", "name also written on the device (other computers read it)");
// the fake devices share one /data/local/tmp: drop the file so other test devices are not named Hub-07
rmSync(join(TMP, "idata-tools-name.txt"), { force: true });
await click("nameDev"); await page.waitForSelector("#dlg:not([hidden])");
await page.fill("#dlgInput", "สำรองคลังสินค้า 12"); await page.click("#dlgOk");
await page.waitForTimeout(200);
const fits = await page.$eval(".sat-id.named", (e) => { const c = e.closest(".sat").getBoundingClientRect(), r = e.getBoundingClientRect(); return e.scrollWidth <= e.clientWidth + 1 && r.left >= c.left && r.right <= c.right && r.height < parseFloat(getComputedStyle(e).fontSize) * 1.8; });
ok(fits, "a long name stays on one line and shrinks to fit inside the circle " + await page.$eval(".sat-id.named", (e) => [e.scrollWidth, e.clientWidth, e.style.fontSize, getComputedStyle(e).fontSize, getComputedStyle(e).display].join(",")));
await page.screenshot({ path: join(ROOT, "longname.png"), clip: await page.$eval(".satw", (e) => { const r = e.getBoundingClientRect(); return { x: r.x - 10, y: r.y - 10, width: r.width + 20, height: r.height + 20 }; }) });
await click("nameDev"); await page.waitForSelector("#dlg:not([hidden])");
await page.fill("#dlgInput", "Hub-07"); await page.click("#dlgOk");

console.log("find this device");
await click("findDev"); await idle();
ok((await page.textContent("#log")).includes("เปิดจอแล้ว"), "find button wakes the device");

console.log("Flash Kit check");
ok(await page.isVisible("#flashNeed"), "old Flash Kit version flagged at the hub");
// the download site is replaced by a fake APK so the one-click flow can be checked end to end
await page.evaluate(() => { const b = new Uint8Array(600000); b[0] = 0x50; b[1] = 0x4b; window.fetch = async () => new Response(new Blob([b])); });
await click("flashNeed"); await page.waitForSelector("#dlg:not([hidden])"); await page.click('.choice-list button:has-text("โหลดจากลิงก์")');
await page.waitForFunction(() => /ติดตั้ง FlashKit\.apk (สำเร็จ|ล้มเหลว)|ใช้วิธีให้ Chrome/.test(document.getElementById("log").textContent), null, { timeout: 20000 }).catch(() => {});
await idle();
const flLog = await page.textContent("#log");
ok(flLog.includes("ติดตั้ง FlashKit.apk สำเร็จ"), "one click: Flash Kit downloaded and installed" + (flLog.includes("สำเร็จ") ? "" : "\n" + flLog.slice(0, 600)));
ok((await page.textContent(".satw")).includes("ติดตั้งแล้ว"), "circle shows the install finished");
await page.click("button[data-tab=setup]");
await page.waitForFunction(() => document.getElementById("flCache").textContent.includes("โหลดเมื่อ"), null, { timeout: 5000 }).catch(() => {});
ok((await page.textContent("#flCache")).includes("โหลดเมื่อ") && (await page.textContent("#flCache")).includes("เวอร์ชัน"), "downloaded file kept, with date and learnt version: " + await page.textContent("#flCache"));
// second update uses the kept file: no download at all
await page.evaluate(() => { window.__fetches = 0; const f = window.fetch; window.fetch = async (...a) => { window.__fetches++; return f(...a); }; });
await click("flashSelected"); await page.waitForSelector("#dlg:not([hidden])");
ok((await page.textContent("#dlgText")).includes("ไฟล์ที่เก็บไว้"), "update offers the kept file");
await page.click('.choice-list button:has-text("ใช้ไฟล์ที่เก็บไว้")'); await idle();
ok(await page.evaluate(() => window.__fetches === 0) && (await page.textContent("#log")).includes("ใช้ไฟล์ Flash Kit"), "kept file installed without downloading again");
await page.click("button[data-tab=data]");

console.log("delete success");
await click("success"); await accept(); await idle();
ok(count("imagePath/success") === "0", "success folder emptied");
ok((await page.textContent(".satw")).includes("ลบเสร็จ"), "circle shows the delete finished");
ok(existsSync(join(SD, "imagePath/success")), "success folder itself kept");
ok(count("imagePath/fail") === "5", "fail untouched");

console.log("stop a running job");
for (let i = 0; i < 6; i++) put(join(SD, "imagePath/success", `stop${i}.jpg`), 10);
await page.evaluate(() => { window.__lineDelay = 400; });
await click("refresh").catch(() => {}); await idle();
await click("success"); await accept();
await page.waitForSelector("#busy .busy-stop", { timeout: 10000 });
await page.click("#busy .busy-stop"); await idle();
await page.evaluate(() => { window.__lineDelay = 0; });
ok((await page.textContent("#log")).includes("หยุดลบรูป") || (await page.textContent("#log")).includes("หยุด"), "Stop ends the job: " + (await page.textContent("#log")).split("\n")[0]);
ok(await page.evaluate(() => window.__stops >= 1) && (await page.textContent(".satw")).includes("หยุดแล้ว"), "device told to stop, circle shows it stopped");
await click("findDev"); await idle();
ok((await page.textContent("#log")).includes("เปิดจอแล้ว") || (await page.textContent("#log")).includes("ส่งสัญญาณ"), "device works normally after a stop");

console.log("queue: a second job on a working device waits its turn; looking runs alongside");
for (let i = 0; i < 6; i++) put(join(SD, "imagePath/success", `q${i}.jpg`), 10);
await page.evaluate(() => { window.__lineDelay = 2500; });
await click("refresh").catch(() => {}); await idle();
await click("success"); await accept();
await page.waitForSelector("#busy .busy-row", { timeout: 10000 });
await click("trash");
await page.waitForSelector("#busy .busy-row.queued", { timeout: 5000 });
ok((await page.textContent("#busy")).includes("รอคิว: ลบขยะ") && await page.isHidden("#help"), "second job queued and shown, no error popup");
await page.click("#busy .busy-row.queued .busy-stop");
ok(!(await page.$("#busy .busy-row.queued")) && (await page.textContent("#log")).includes("ยกเลิกคิว"), "a queued job can be cancelled");
await click("cache");
await page.waitForSelector("#busy .busy-row.queued", { timeout: 5000 });
await page.click("button[data-tab=apps]"); await click("apps");
await page.waitForFunction(() => document.getElementById("log").textContent.includes("โหลดรายชื่อแอป เสร็จแล้ว"), null, { timeout: 15000 });
ok(!!(await page.$("#busy .busy-row.queued")), "looking at the app list ran alongside the delete while the cache job waits");
await page.evaluate(() => { window.__lineDelay = 0; });
await page.waitForFunction(() => document.getElementById("log").textContent.includes("เริ่มงานในคิว: ล้างแคชแอป"), null, { timeout: 30000 });
await idle();
ok((await page.textContent("#log")).includes("ล้างแคชแอป เสร็จแล้ว") && count("imagePath/success") === "0", "queued job started by itself after the delete finished");
await page.click("button[data-tab=data]");

console.log("cancel does nothing");
await click("trash"); await page.waitForSelector("#dlg:not([hidden])"); await page.click("#dlgNo"); await idle();
ok(trashCount() === "3", "trash kept after cancel");

console.log("fail: confirm only, no typing (fast delete on: media store first, then the rest)");
put(join(SD, "imagePath/fail", "note.txt"), 1);   // not a photo: the media store does not know it, the normal delete removes it
put(join(SD, "imagePath/fail", "big.jpg"), 200 * 1024);
await page.check("#fastDelete");
await click("fail"); await page.waitForSelector("#dlg:not([hidden])");
ok(await page.isHidden("#dlgInput"), "no DELETE text box");
await page.evaluate(() => { window.__lineDelay = 7000; });      // the first line (the one-call part) comes late, as on a real device
await page.click("#dlgOk");
await page.waitForFunction(() => /กำลังลบรวดเดียว ตัวเลขจะค้างสักพัก/.test(document.getElementById("busy").textContent), null, { timeout: 15000 });
ok(true, "fast delete says that the number stands still for a while");
await page.waitForFunction(() => { const t = document.getElementById("busy").textContent; return /คืนพื้นที่แล้ว/.test(t); }, null, { timeout: 7000 }).then(() => ok(true, "and shows the space that came back"), async () => ok(false, "no space shown: " + (await page.textContent("#busy"))));
await page.waitForFunction(() => { const t = document.getElementById("busy").textContent; return /กำลังลบ/.test(t) && !/รวดเดียว/.test(t); }, null, { timeout: 15000 });
ok(true, "the note goes away once the files are counted again");
await page.evaluate(() => { window.__lineDelay = 0; });
await idle();
ok(count("imagePath/fail") === "0", "fail emptied (names with spaces and quotes)");
const mediaCall = readFileSync(join(ROOT, "calls.log"), "utf8").split("\n").filter((l) => l.startsWith("content delete")).pop() || "";
ok(/_data LIKE '\/storage\/emulated\/0\/imagePath\/fail\/%' ESCAPE/.test(mediaCall), "fast delete asks the media store for exactly that folder: " + mediaCall.slice(0, 160));
ok(/ลบ [1-9]/.test(await page.textContent("#log")), "files counted with fast delete");
await page.uncheck("#fastDelete");

console.log("delete all on a fresh device (folders missing)");
execFileSync("rm", ["-rf", join(SD, "imagePath")]);
for (let i = 0; i < 2; i++) put(join(SD, "DCIM", `.trashed-x${i}.jpg`), 10);
await click("all"); await accept(); await idle();
ok(trashCount() === "0", "trash deleted by delete-all");
ok(count("DCIM/Camera") === "2", "camera photos are not touched by delete-all");
ok(!(await page.isVisible("#help")), "missing folders are not an error");

console.log("a device that refuses to delete");
{ for (let i = 0; i < 6; i++) put(join(SD, "imagePath/success", `no${i}.jpg`), 10);
  // rm refuses everything below success, as an Android 12 K3S did ("Operation not permitted")
  stub("rm", `for a; do case "$a" in */success/*) echo "rm: $a: Operation not permitted" >&2; no=1;; esac; done; [ -n "$no" ] && { echo x >> "${join(ROOT, "rmno")}"; exit 1; }; exec /bin/rm "$@"`);
  await click("all"); await accept(); await idle(); const lg = await page.textContent("#log");
  ok(count("imagePath/success") === "6" && (await page.textContent("#help")).includes("เครื่องไม่ยอมให้ลบไฟล์"), "says that the device refuses, not \"done\"");
  ok(/⛔ .*Operation not permitted/.test(lg) && /ไฟล์ทดสอบ \(Download\): สร้างได้ ลบได้/.test(lg) && lg.includes("สิทธิ์: uid="), "the log has the reason and what the connection may do");
  ok(!/ไม่ยอมให้ลบ ขยะ/.test(lg), "no trash on the device: the Android folder is not taken for a file that cannot be deleted");
  ok(readFileSync(join(ROOT, "rmno"), "utf8").split("\n").length - 1 <= 5, "it stops after the first files instead of trying them all");
  execFileSync("/bin/rm", ["-f", join(BIN, "rm")]); await page.evaluate(() => { document.getElementById("help").hidden = true; });
  await click("all"); await accept(); await idle(); ok(count("imagePath/success") === "0", "allowed again: deleted"); 
  execFileSync("/bin/rm", ["-rf", join(SD, "imagePath")]);      // as before: this device keeps its photos elsewhere (tested below)
  for (let i = errors.length - 1; i >= 0; i--) if (errors[i].includes("DEL_DENIED")) errors.splice(i, 1); }

console.log("history");
await page.click("button[data-tab=records]");
const rows = await page.$$eval("#histTable tr", (t) => t.length);
ok(rows === 6, "6 history rows (4 deletes, none for the refused one + queue test delete + cache): " + rows);
ok((await page.textContent("#regList")).includes("TESTSERIAL001"), "device registry has the device");
{ const reg = await page.textContent("#regList");
  ok(reg.includes("A0:B1:C2:00:00:01") && reg.includes("DA:00:00:00:00:01"), "register shows the Wi-Fi MAC (real + used to connect)");
  await page.fill("#regFind", "a0b1c2000001");
  ok((await page.textContent("#regList")).includes("TESTSERIAL001") && !(await page.textContent("#regList")).includes("TESTSERIAL002"), "register search finds a MAC typed without colons");
  await page.fill("#regFind", "");
  const [rc] = await Promise.all([page.waitForEvent("download"), click("regCsv")]);
  const rtxt = readFileSync(await rc.path(), "utf8");
  ok(rtxt.includes("MAC จริง") && rtxt.includes("A0:B1:C2:00:00:01"), "register CSV has the MAC columns"); }
const [csv] = await Promise.all([page.waitForEvent("download"), click("histCsv")]);
ok(readFileSync(await csv.path(), "utf8").startsWith("﻿เวลา"), "history CSV has BOM + Thai header");

console.log("big files");
await page.click("button[data-tab=data]");
await click("bigFiles"); await idle();
ok((await page.textContent("#bigList")).includes("big video.mp4"), "big file listed");

console.log("other photos (Camera, camera&muxer, Pictures)");
await page.click("button[data-tab=files]");
await page.waitForFunction(() => document.getElementById("fbList").textContent.length > 0, null, { timeout: 20000 }); await idle();
ok((await page.textContent("#fbList")).includes("DCIM"), "Files menu opens the device storage by itself");
await click("otherScan"); await idle();
const other = await page.textContent("#otherList");
ok(other.includes("DCIM/Camera") && other.includes("camera&muxer") && other.includes("Pictures/Screenshots"), "media folders listed");
ok(!other.includes("Android") && !other.includes("imagePath"), "Android/ and Flash Kit folders not listed");
await page.check('#otherList input[data-dir$="camera&muxer"]');
await click("otherDelete"); await accept(); await idle();
ok(count("camera&muxer") === "1" && existsSync(join(SD, "camera&muxer/notes.txt")), "only photos removed from the ticked folder");
ok(count("DCIM/Camera") === "2", "unticked folder kept");

console.log("file manager");
await click("fbOpen"); await idle();   // back to the top folder
const fb = await page.textContent("#fbList");
ok(fb.includes("DCIM") && fb.includes("Download") && fb.includes("Android"), "top folders listed");
ok(!(await page.$('#fbList input[data-path$="/Android"]')), "Android folder cannot be ticked");
await page.waitForFunction(() => !document.getElementById("fbList").textContent.includes("กำลังคำนวณ"), null, { timeout: 15000 });
ok(/MB/.test(await page.textContent('#fbList .item:has-text("DCIM")')), "folder sizes fill in after the list shows");
await page.click('#fbList .item:has-text("DCIM") button'); await idle();
ok((await page.textContent("#fbList")).includes("Camera") && (await page.textContent("#fbPath")).includes("/DCIM"), "opened a folder");
await click("fbUp"); await idle();
await page.check('#fbList input[data-path$="/Download"]');
await click("fbDelete"); await accept(); await idle();
ok(!existsSync(join(SD, "Download")), "ticked folder deleted with everything in it");
ok(existsSync(join(SD, "Android/data/some.app/cache/thumb.jpg")), "Android data untouched");

console.log("device info");
await page.click("button[data-tab=device]");
const info = await page.textContent("#infoGrid");
ok(info.includes("ดับครั้งล่าสุด") && info.includes("ไม่มีบันทึกการปิด · น่าจะถอดแบตหรือไฟขาด"), "nothing written down about a shutdown: says the power was probably gone");
{ // it was on the main computer's list of missing devices and now has the cable in: said on top although this computer knew that start already, once per connection
  const top = async () => (await page.$("#usbBar .malert.c")) ? page.textContent("#usbBar .malert.c") : "", before = await top();
  await page.evaluate(() => window.__setMon({ at: Date.now(), now: Date.now(), devs: [{ s: "TESTSERIAL001", m: "K3S", up: 0, st: "lost", t: Date.now() - 3600e3, e: "ref", w: [], od: [] }] }));
  await page.click('[data-act="info"]'); await idle(); const t1 = await top(); if (t1) await page.click("#usbBar .malert.c .x"); await page.click('[data-act="info"]'); await idle();
  ok((before || t1).includes("ไม่มีบันทึกการปิด") && t1.includes("ไม่มีบันทึกการปิด") && !(await top()) && !(await page.$("#usbBar .malert.r")), "a missing device with the cable in: why it was off, once, and it is not called missing here " + JSON.stringify([before, t1]));
  await page.evaluate(() => window.__setMon(null));
}
{ // the device was off since this computer last read it: the reason goes into the log at once, and only once per start
  const said = async () => ((await page.textContent("#log")).match(/ดับครั้งล่าสุด: มีคนกดปิดเครื่อง · เปิดกลับมา \d/g) || []).length, sn = await page.evaluate(() => { const k = "k3s-tool:bootAt", all = JSON.parse(localStorage.getItem(k)), s = Object.keys(all).find((x) => x === "TESTSERIAL001"); all[s] -= 86400e3; localStorage.setItem(k, JSON.stringify(all)); return s; });
  writeFileSync(join(ROOT, "boot-" + sn), "shutdown,userrequested\n");
  await page.click('[data-act="info"]'); await idle(); const n1 = await said(); await page.click('[data-act="info"]'); await idle();
  ok(n1 === 1 && await said() === 1 && (await page.textContent("#infoGrid")).includes("มีคนกดปิดเครื่อง"), "switched off by hand and on again: the log says so once, the device's page shows it");
  // the same on top of the page: made small, opened again, closed
  const bar = "#usbBar .malert.c", top = async () => (await page.$(bar)) ? page.textContent(bar) : "";
  ok(/ดับครั้งล่าสุด: มีคนกดปิดเครื่อง/.test(await top()) && /เปิดกลับมา \d/.test(await top()) && await page.isVisible(bar), "and it stands on top of the page: " + await top());
  if (process.env.SHOT) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: process.env.SHOT + "-offbar.png" }); }
  await page.click(bar + " .mn"); ok(!(await page.$(bar)) && (await page.textContent("#usbBar .mbp.c")).includes("มีคนกดปิดเครื่อง"), "made small: one little label is left");
  await page.click("#usbBar .mbp.c"); ok(await page.isVisible(bar) && !(await page.$("#usbBar .mbp")), "a click on the label opens it again");
  await page.click(bar + " .x"); await page.click('[data-act="info"]'); await idle(); ok(!(await page.$("#usbBar .malert.c, #usbBar .mbp")), "closed: it stays away, also when the device is read again");
}
ok(info.includes("76%") && info.includes("ดี") && info.includes("com.flashexpress.kit"), "battery + flash app shown");
const [shot] = await Promise.all([page.waitForEvent("download"), click("screenshot")]); await idle();
ok(shot.suggestedFilename().endsWith(".png"), "screenshot downloaded");
const [lg] = await Promise.all([page.waitForEvent("download"), click("logcat")]); await idle();
ok(readFileSync(await lg.path(), "utf8").includes("hello"), "logcat downloaded");

console.log("apps");
await page.click("button[data-tab=apps]");
ok((await page.textContent("#bannedFound")).includes("TikTok"), "banned TikTok detected on connect");
await page.waitForFunction(() => document.getElementById("appCount").textContent.includes("ทั้งหมด"), null, { timeout: 30000 }); await idle();
const list = await page.textContent("#appList");
ok(list.includes("LINE") && list.includes("com.android.settings"), "opening Apps loads every app, system apps included");
ok((await page.textContent("#appCount")).includes("ทั้งหมด 8 แอป"), "app count shown: " + await page.textContent("#appCount"));
ok(await page.$$eval("#appList .item", (els) => els.some((e) => e.textContent.includes("com.mdm.agent") && e.textContent.includes("ห้ามถอน") && !e.querySelector("button.red"))), "MDM app protected (no uninstall button)");
ok(await page.$$eval("#appList .item", (els) => els.some((e) => e.textContent.includes("com.flashexpress.kit") && !e.querySelector("button.red"))), "Flash app protected");
await page.click("#bannedFound button.red"); await accept(); await idle();
ok((await page.textContent("#bannedFound")).includes("ไม่เจอแอปต้องห้าม"), "banned app removed");
await page.check("#showSys");
await page.click('#appList .item:has-text("com.oem.bloat") button.red'); await accept(); await idle();
ok((await page.textContent("#hiddenList")).includes("com.oem.bloat"), "system app hidden, shown in restore list");
await page.click('#hiddenList .item:has-text("com.oem.bloat") button'); await idle();
ok(!(await page.textContent("#hiddenList")).includes("com.oem.bloat"), "system app restored");

console.log("field lock (โหมดออกงาน)");
const lockText = await page.textContent("#lockList");
ok(lockText.includes("LINE") && lockText.includes("Chrome"), "lock plan lists apps with an icon");
ok(await page.$eval('#lockList label:has-text("แอป Flash") input', (c) => !c.checked && c.disabled), "Flash Kit is never switched off");
ok(await page.$eval('#lockList label:has-text("Settings") input', (c) => !c.checked), "Settings stays on by default");
await click("lockApply"); await accept(); await idle();
const dis = () => (existsSync(join(ROOT, "pm-TESTSERIAL001.dis")) ? readFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), "utf8") : "");
ok(dis().includes("jp.naver.line.android") && dis().includes("com.android.chrome") && !dis().includes("flash") && !dis().includes("com.android.settings"), "lock: LINE and Chrome off, Flash Kit and Settings untouched");
ok(await page.isVisible(".sat-tag.lock"), "device circle tagged as locked");
// unlocking from another computer/phone: this browser's memory is wiped, the list kept on the device is used
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes("locked:")) localStorage.removeItem(k); localStorage.removeItem("k3s-tool:fieldLock"); });
await click("lockRelease"); await idle();
ok(dis().trim() === "", "unlock from a different browser: every app back on (list read from the device)");
// "ปิด Settings": the whole app off (Android refuses closing single screens over ADB); a restart then stays on the
// start-up screen until the device is plugged in and unlocked, which the hub wants
const comp = () => (existsSync(join(ROOT, "pm-TESTSERIAL001.comp")) ? readFileSync(join(ROOT, "pm-TESTSERIAL001.comp"), "utf8") : "");
const sus = () => (existsSync(join(ROOT, "pm-TESTSERIAL001.sus")) ? readFileSync(join(ROOT, "pm-TESTSERIAL001.sus"), "utf8") : "");
// "พัก Settings": paused, not switched off (the phone starts normally); unpaused at unlock
await page.check('input[name=lockSet][value=suspend]');
await click("lockApply"); await accept(); await idle();
ok(sus().includes("com.android.settings") && !dis().includes("com.android.settings") && dis().includes("jp.naver.line.android"), "suspend mode: Settings paused, not switched off, apps locked");
ok((await page.textContent("#lockState")).includes("พัก Settings"), "lock state says Settings is paused");
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes("locked:")) localStorage.removeItem(k); });
await click("lockRelease"); await idle();
ok(!sus().includes("com.android.settings") && dis().trim() === "", "unlock (from any browser): Settings unpaused, apps back");
// a device that refuses: say so, keep the list, and unlock at the next try
{ const no = join(ROOT, "pm-TESTSERIAL001.no"), list = join(TMP, "idata-tools-locked.txt");
  writeFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), "com.android.chrome\n"); writeFileSync(list, "com.android.chrome\n"); writeFileSync(no, ""); writeFileSync(join(ROOT, "pm-TESTSERIAL001.sus"), "com.android.settings\n");
  await click("lockRelease"); await idle();
  ok((await page.textContent("#help")).includes("เครื่องไม่ยอมให้ปลดล็อก") && /ไม่ยอมเปิดคืน 1 แอป.*SecurityException/.test(await page.textContent("#log")), "unlock refused: says so with the device's own words");
  ok(readFileSync(list, "utf8").includes("com.android.chrome"), "the list of locked apps is kept for the next try");
  ok(!sus().includes("com.android.settings"), "Settings is un-paused even when the other apps are refused");
  rmSync(no); await page.evaluate(() => { document.getElementById("help").hidden = true; });
  await click("lockRelease"); await idle(); ok(dis().trim() === "", "allowed again: unlocked");
  for (let i = errors.length - 1; i >= 0; i--) if (errors[i].includes("UNLOCK_DENIED")) errors.splice(i, 1); }
await page.check('input[name=lockSet][value=disable]');
await click("lockApply"); await accept(); await idle();
ok(dis().includes("com.android.settings") && dis().includes("jp.naver.line.android"), "Settings app switched off with the other apps");
ok(comp().trim() === "", "no single-screen changes");
// a device locked by the short-lived screen-by-screen version: its leftover list is switched back on at unlock
writeFileSync(join(TMP, "idata-tools-settings.txt"), "com.android.settings/.SubSettings\n");
writeFileSync(join(ROOT, "pm-TESTSERIAL001.comp"), "com.android.settings/.SubSettings\n");
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes("locked:")) localStorage.removeItem(k); });
await click("lockRelease"); await idle();
ok(comp().trim() === "" && dis().trim() === "", "unlock: Settings, apps and leftover screens all back");
await page.check('input[name=lockSet][value=off]');
// device locked, then factory reset (all apps back on, lock list on the device gone), then plugged in again
await click("lockApply"); await accept(); await idle();
ok(dis().includes("jp.naver.line.android"), "locked again before the simulated reset");
writeFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), ""); rmSync(join(TMP, "idata-tools-locked.txt"), { force: true });
await page.click("button[data-tab=device]");
await click("reboot"); await accept(); await idle();
await page.waitForFunction(() => !document.querySelector("#devices .satw"), null, { timeout: 10000 });
await page.evaluate(() => { window.__pick = "TESTSERIAL001"; });
await click("connect"); await idle();
await page.waitForFunction(() => document.getElementById("log").textContent.includes("อาจถูกรีเซ็ต"), null, { timeout: 20000 }).catch(() => {});
ok((await page.textContent("#log")).includes("อาจถูกรีเซ็ต") && (await page.textContent("#help")).includes("เคยล็อกออกงานไว้"), "lock lost after a reset is reported on connect");
ok((await page.textContent(".satw")).includes("หลุดล็อก"), "circle tagged as lock lost");
await page.evaluate(() => { document.getElementById("help").hidden = true; });
await page.click("button[data-tab=apps]");

console.log("home app switched off by an older version is switched back on at connect");
writeFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), "com.oem.home\n");
writeFileSync(join(TMP, "idata-tools-locked.txt"), "com.oem.home\n");
await page.click("button[data-tab=device]"); await click("reboot"); await accept(); await idle();
await page.waitForFunction(() => !document.querySelector("#devices .satw"), null, { timeout: 10000 });
await page.evaluate(() => { window.__pick = "TESTSERIAL001"; });
await click("connect"); await idle();
await page.waitForFunction(() => document.getElementById("log").textContent.includes("แอปหน้าหลักถูกปิดอยู่"), null, { timeout: 20000 }).catch(() => {});
ok(!readFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), "utf8").includes("com.oem.home") && (await page.textContent("#log")).includes("เปิดคืนให้แล้ว"), "disabled home app switched back on when the device connects");
await page.evaluate(() => { document.getElementById("help").hidden = true; });

console.log("settings");
await page.click("button[data-tab=setup]");
await click("stdApply"); await accept(); await idle();
const calls = readFileSync(join(ROOT, "calls.log"), "utf8");
ok(calls.includes("put system screen_off_timeout 300000") && calls.includes("window_animation_scale 0"), "standard settings sent");

console.log("add Google account screen");
await page.click("button[data-tab=device]");
{
  // the power menu was switched off by an older page: back to what it was (nothing set before = the line is removed again)
  const held = () => readFileSync(join(ROOT, "settings-TESTSERIAL001"), "utf8");
  writeFileSync(join(ROOT, "settings-TESTSERIAL001"), held() + "global power_button_long_press 0\nglobal idata_pwr_prev none\n");
  await click("pwrAllow"); await idle();
  ok(!held().includes("power_button_long_press") && !held().includes("idata_pwr_prev"), "power menu back: the setting is as it was");
  await click("pwrAllow"); await idle();
  ok((await page.textContent("#log")).includes("ไม่เคยถูกปิดเมนูจากเว็บ"), "a device never changed by the site is left alone");
}
await click("addGoogle"); await idle();
ok(readFileSync(join(ROOT, "calls.log"), "utf8").includes("ADD_ACCOUNT_SETTINGS"), "add-account screen opened on the device");

console.log("Google account typed in automatically, then field lock");
await page.fill("#gEmail", "hub@example.com"); await page.fill("#gPass", "Secret pass1");
await click("googleSetup"); await accept();
await page.waitForFunction(() => /บัญชี Google ใส่สำเร็จ|ใส่บัญชี Google ล้มเหลว/.test(document.getElementById("log").textContent), null, { timeout: 60000 }).catch(() => {}); await idle();
const gl = readFileSync(join(ROOT, "calls.log"), "utf8");
ok((await page.textContent("#log")).includes("บัญชี Google ใส่สำเร็จ"), "Google account added through the sign-in screens");
ok(gl.includes("input text hub@example.com") && gl.includes("input text Secret%spass1") && gl.includes("input tap 200 850"), "email, password typed and I agree tapped");
ok(await page.isVisible(".sat-tag.lock"), "device locked after the account was added");
await page.click("button[data-tab=apps]"); await click("lockRelease"); await idle();
await page.click("button[data-tab=device]");

console.log("type text into the device (iLauncher password etc.)");
await page.click("button[data-tab=device]");
await page.fill("#typeText", "ab cd"); await click("typeSend"); await idle();
calls0 = readFileSync(join(ROOT, "calls.log"), "utf8");
ok(calls0.includes("input text ab%scd") && calls0.includes("input keyevent 66"), "text typed with Enter");

console.log("iLauncher: out with today's code, and back in");
{ const il = join(ROOT, "il-TESTSERIAL001"), at = () => readFileSync(il, "utf8").trim(), res = () => page.textContent("#ilResult");
  const quiet = () => { for (let i = errors.length - 1; i >= 0; i--) if (/iLauncher|กด Exit แล้ว|ยังไม่เคยสอนวิธีออก/.test(errors[i])) errors.splice(i, 1); };
  writeFileSync(il, "app");      // Flash Kit is open on top of iLauncher
  await page.check("#ilExit"); await click("ilAdvanced"); await idle();
  let lg = await page.textContent("#log");
  ok(at() === "out" && (await res()).includes("ออกจาก iLauncher แล้ว"), "left iLauncher: " + (await res()));
  ok(lg.includes("กด Home กลับหน้าหลักก่อน") && !lg.includes("765432"), "goes to iLauncher's own screen first, the code never reaches the log");
  ok(/ก่อนออก: หน้าหลัก com\.android\.app\.ilauncher · ข้อห้ามลบไฟล์ มี/.test(lg) && /หลังออก: หน้าหลัก com\.oem\.home · ข้อห้ามลบไฟล์ ไม่มี/.test(lg), "the log shows the file restriction before and after");
  await click("ilAdvanced"); await idle();
  ok(at() === "out" && (await res()).includes("อยู่นอก iLauncher อยู่แล้ว"), "already out: nothing is tapped");
  await click("ilBack"); await accept(); await idle();
  ok(at() === "home" && (await res()).includes("✓ กลับเข้า iLauncher แล้ว") && /set-home-activity com\.android\.app\.ilauncher\/\.MainActivity/.test(readFileSync(join(ROOT, "calls.log"), "utf8")), "back in iLauncher, home app again");
  ok(/หลังกลับเข้า: หน้าหลัก com\.android\.app\.ilauncher · ข้อห้ามลบไฟล์ มี/.test(await page.textContent("#log")), "the company's restriction is back too");
  writeFileSync(join(ROOT, "il-stuck"), ""); await click("ilAdvanced"); await idle();
  ok(at() === "menu" && (await res()).includes("✗") && !(await res()).includes("✓"), "Exit that does nothing is not called a success: " + (await res()));
  writeFileSync(il, "out"); writeFileSync(join(ROOT, "il-noback"), ""); await click("ilBack"); await accept(); await idle();
  ok((await res()).includes("✗") && (await page.textContent("#help")).includes("ยังไม่กลับเข้า iLauncher"), "not back in iLauncher: says so");
  for (const f of ["il-stuck", "il-noback", "il-TESTSERIAL001", "il-TESTSERIAL001.n", "il-TESTSERIAL001.pw"]) rmSync(join(ROOT, f), { force: true });
  quiet(); await page.evaluate(() => { document.getElementById("help").hidden = true; });
  // the other iLauncher (AREA12, log of 14:17): menu "Setting · Exit" -> Exit -> the code -> out at once. A person does it once, the page watches
  writeFileSync(join(ROOT, "il-old"), "");
  { const p = person(); await wait(200); await click("ilTeach"); await idle(); await p; }
  lg = await page.textContent("#log");
  ok((await res()).includes("✓ จำแล้ว · เปิดเมนู แล้วกด Exit") && /จอ: com\.android\.app\.ilauncher · Setting · Exit\n/.test(lg) && /ตอนจบ: หน้าหลัก com\.oem\.home/.test(lg), "the iLauncher with Exit in its menu: learnt from one round, each screen in the log: " + (await res()));
  const T = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("k3s-tool:ilTeach") || "{}"))[0] || {});
  ok(T.menu && T.menu.length === 1 && T.menu[0].x === 670 && T.menu[0].name.endsWith("id/more") && T.ok.x === 530 && !T.after.length, "kept: what opened the menu, and Confirm " + JSON.stringify(T));
  ok(!/1381|1111|1222|1133/.test(lg + JSON.stringify(T)), "where the keyboard was tapped (numbers key, digits) is neither kept nor logged");
  ok(!lg.includes("765432"), "digits on screen are not written to the log");
  const keys = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("k3s-tool:ilTeach") || "{}")));
  ok(keys.join() === "com.android.app.ilauncher|720x1440", "kept for this iLauncher only: " + keys.join());
  writeFileSync(il, "home"); await click("ilAdvanced"); await idle();
  ok(at() === "out" && (await res()).includes("✓ ออกจาก iLauncher แล้ว"), "next time the page does the same by itself: " + (await res()));
  // a company launcher whose name does not say iLauncher (CT48, owner 2026-12-29): unknown until somebody shows the way out once
  {
    const kept = await page.evaluate(() => localStorage.getItem("k3s-tool:ilTeach")), ent = "com.acme.enterprise.desk";
    writeFileSync(join(ROOT, "il-pkg"), ent); writeFileSync(il, "home");
    { const p = person(); await wait(200); await click("ilTeach"); await idle(); await p; }
    const k = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("k3s-tool:ilTeach"))));
    ok((await res()).includes("✓ จำแล้ว") && k.includes(ent + "|720x1440") && k.length === 2, "a launcher the page has never met: learnt under its own name, next to the other one: " + k.join());
    writeFileSync(il, "home"); await click("ilAdvanced"); await idle();
    ok(at() === "out" && (await res()).includes("✓ ออกจาก iLauncher แล้ว"), "after that the page leaves it by itself: " + (await res()));
    await click("ilBack"); await accept(); await idle();
    ok(at() === "home" && (await res()).includes("✓ กลับเข้า iLauncher แล้ว") && readFileSync(join(ROOT, "calls.log"), "utf8").includes("set-home-activity " + ent + "/"), "and goes back into it");
    // shown on another screen size only: nothing is tapped by guessing
    await page.evaluate((e) => localStorage.setItem("k3s-tool:ilTeach", JSON.stringify({ [e + "|480x800"]: { menu: [], after: [] } })), ent);
    await click("ilAdvanced"); await idle();
    ok(at() === "home" && (await res()).includes("ยังไม่เคยสอนวิธีออก"), "not shown for this screen: left alone, says to show it: " + (await res()));
    // the CT48's Enterprise Launcher lies on top of Android's own home screen (log of 2026-12-29): known by name, nothing guessed before it was shown
    const urovo = "com.urovo.enterprisemodeldesktop"; writeFileSync(join(ROOT, "il-pkg"), urovo); writeFileSync(join(ROOT, "il-over"), "");
    writeFileSync(il, "app"); await click("ilAdvanced"); await idle();
    ok((await page.textContent("#log")).includes("ก่อนออก: หน้าหลัก " + urovo) && (await res()).includes("ยังไม่เคยสอนวิธีออก"), "on top of the home screen, below Flash Kit: seen as inside: " + (await res()));
    { const p = person(false, true); await wait(200); await click("ilTeach"); await idle(); await p; }
    const way = await page.evaluate((k) => JSON.parse(localStorage.getItem("k3s-tool:ilTeach"))[k], urovo + "|720x1440");
    ok(way && way.menu[0].x === 670 && way.after.map((p) => p.name).join() === "Exit" && !/1381|1111|1222|1133/.test(JSON.stringify(way)), "kept: what opened its menu and Exit after the code, nothing typed: " + JSON.stringify(way));
    ok((await res()).includes("✓ จำแล้ว"), "its way out can be shown: " + (await res()));
    writeFileSync(il, "home"); await click("ilAdvanced"); await idle();
    ok(at() === "out" && (await res()).includes("✓ ออกจาก iLauncher แล้ว") && (await page.textContent("#log")).includes("หลังออก: หน้าหลัก com.android.launcher3"), "left by the page: " + (await res()));
    // shown before this was known (NW 07): no taps after the code were kept, Exit is found by its name
    await page.evaluate((k) => { const t = JSON.parse(localStorage.getItem("k3s-tool:ilTeach")); t[k].after = []; localStorage.setItem("k3s-tool:ilTeach", JSON.stringify(t)); }, urovo + "|720x1440");
    writeFileSync(il, "home"); await click("ilAdvanced"); await idle();
    ok(at() === "out" && (await res()).includes("✓ ออกจาก iLauncher แล้ว"), "also with what was shown before that: " + (await res()));
    await click("ilBack"); await accept(); await idle();
    ok(at() === "open" && (await res()).includes("✓ กลับเข้า iLauncher แล้ว"), "and opened again: " + (await res()));
    rmSync(join(ROOT, "il-over"));
    rmSync(join(ROOT, "il-pkg")); await page.evaluate((v) => localStorage.setItem("k3s-tool:ilTeach", v), kept); quiet(); await page.evaluate(() => { document.getElementById("help").hidden = true; });
    writeFileSync(il, "out");
  }
  // done quickly: the menu was never read, only the home screen and then the box
  await page.evaluate(() => localStorage.removeItem("k3s-tool:ilTeach")); quiet();
  { const p = person(true); await wait(200); await click("ilTeach"); await idle(); await p; }
  const Q = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("k3s-tool:ilTeach") || "{}"))[0] || {}), ql = await page.textContent("#log");
  ok(Q.menu && Q.menu.length === 1 && Q.menu[0].x === 670 && Q.ok && Q.ok.x === 530 && !/1381|1111|1222|1133/.test(ql + JSON.stringify(Q)), "the menu closed before it was read: learnt all the same " + JSON.stringify(Q));
  writeFileSync(il, "home"); await click("ilAdvanced"); await idle();
  ok(at() === "out" && (await res()).includes("✓ ออกจาก iLauncher แล้ว"), "and it works: " + (await res()));
  // never shown: the Menu key opens the menu, or the button without a name at the top
  for (const key of [true, false]) {
    await page.evaluate(() => localStorage.removeItem("k3s-tool:ilTeach")); if (key) writeFileSync(join(ROOT, "il-key"), ""); else rmSync(join(ROOT, "il-key"), { force: true });
    writeFileSync(il, "home"); await click("ilAdvanced"); await idle();
    ok(at() === "out" && (await res()).includes("✓ ออกจาก iLauncher แล้ว"), "not shown before, " + (key ? "Menu key" : "button at the top") + ": out too: " + (await res()));
  }
  for (const f of ["il-key", "il-old", "il-TESTSERIAL001", "il-TESTSERIAL001.n", "il-TESTSERIAL001.pw"]) rmSync(join(ROOT, f), { force: true });
  quiet(); await page.evaluate(() => { document.getElementById("help").hidden = true; }); }

console.log("second device + group");
await page.click("button[data-tab=data]");
writeFileSync(join(TMP, "idata-tools-name.txt"), "Desk-2\n");   // named earlier on another computer
await click("connect"); await idle();
rmSync(join(TMP, "idata-tools-name.txt"), { force: true });
ok(await page.evaluate(() => JSON.parse(localStorage.getItem("k3s-tool:names") || "{}")["TESTSERIAL002"] === "Desk-2"), "name kept on the device shows up on a computer that never named it");
ok((await page.$$("#devices .satw")).length === 2, "2 satellites");
// picking a device that is already connected in the browser popup: no second "Allow", it just gets selected
await page.evaluate(() => { window.__pick = "TESTSERIAL001"; window.__authDelay = 3000; });
await click("connect"); await idle();
ok((await page.textContent("#log")).includes("เชื่อมต่ออยู่แล้ว") && (await page.$$("#devices .satw")).length === 2 && await page.isHidden("#authWait"), "already-connected device is selected, not re-authorised");
await page.evaluate(() => { window.__authDelay = 0; });
ok((await page.textContent("#log")).includes("เรียนรู้รุ่นใหม่: Q9") && (await page.inputValue('#profTable tr:last-child td:nth-child(3) input')).includes("/sdcard/Documents/fk/imagePath/success"), "new model learned: photo folder found and saved");
// tapping a device only shows it; a group is picked with the small round buttons or "select all"
await page.click('#devices .satw[data-serial="TESTSERIAL002"] .sat'); await page.mouse.move(5, 5); await idle();
ok((await page.textContent("#dcSerial")).includes("TESTSERIAL002") && await page.isHidden("#selBar"), "tapping a device shows its info and it stays after the mouse leaves, no group made");
await page.click("#selTool");
await page.click('#devices .satw[data-serial="TESTSERIAL001"] .sat'); await page.mouse.move(5, 5); await idle();
ok((await page.textContent("#dcSerial")).includes("TESTSERIAL001") && !(await page.textContent("#selInfo")).includes("เลือกแล้ว"), "while choosing a group, tapping a device still only shows it");
await page.click('#devices .satw[data-serial="TESTSERIAL001"] .sat-pick'); await idle();
ok((await page.textContent("#selInfo")).includes("เลือกแล้ว 1"), "the small round button adds a device to the group");
await page.click("#selAll");
ok((await page.textContent("#status")).includes("กลุ่ม 2"), "status shows the group");
ok((await page.$$("#dcGroupList .grow")).length === 2 && /แบต \d+%/.test(await page.textContent("#dcGroupList")), "left card lists every device in the group with short info");
await page.click('#devices .satw[data-serial="TESTSERIAL002"] .sat'); await page.mouse.move(5, 5); await idle();
ok((await page.textContent("#dcSerial")).includes("TESTSERIAL002") && await page.isVisible("#dcDetail"), "in a group, the tapped device stays shown");
await page.click('#devices .satw[data-serial="TESTSERIAL001"] .sat'); await page.mouse.move(5, 5); await idle();   // back to the first device for the later steps
ok((await page.$$("#links path")).length === 1, "gold line joins the group");
await page.click("#selDone");
ok((await page.textContent("#dockScope")).includes("รวม 2"), "dock shows totals for the group");

console.log("wallpaper to the group, then APK with the picker");
await page.click("button[data-tab=device]");
await page.screenshot({ path: join(ROOT, "w.jpg"), type: "jpeg" });
await page.setInputFiles("#wallFile", join(ROOT, "w.jpg")); await page.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 90000 });
const wc = readFileSync(join(ROOT, "calls.log"), "utf8").split("CROP_AND_SET_WALLPAPER").length - 1;
ok(wc === 2, "group: wallpaper screen opened on both devices without asking: " + wc);
await page.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 60000 });
ok(existsSync(join(ROOT, "wall-done")) && readFileSync(join(ROOT, "wall-done"), "utf8").includes("TESTSERIAL001"), "wallpaper set by itself: Set wallpaper → Home and lock screens tapped");
ok(readFileSync(join(ROOT, "wall-done"), "utf8").includes("TESTSERIAL002-by-hand") && await page.evaluate(() => (JSON.parse(localStorage.getItem("k3s-tool:wallLearn") || "{}")["Q9"] || []).includes("Apply now")), "unknown screen: the button tapped by hand is learnt for that model");
ok(await page.isVisible("#help.info") && (await page.textContent("#help")).includes("IAL002") && !(await page.textContent("#help")).includes("IAL001"), "unknown wallpaper screen: only that device asks for one tap");
ok(readdirSync(join(SD, "Pictures")).filter((f) => f.startsWith("k3s-wallpaper")).length === 2, "2 wallpapers pushed");
await page.evaluate(() => { document.getElementById("help").hidden = true; });
await page.setInputFiles("#wallFile", join(ROOT, "w.jpg")); await page.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 90000 });
ok(readFileSync(join(ROOT, "calls.log"), "utf8").includes("input tap 350 1250") && readFileSync(join(ROOT, "wall-done"), "utf8").split("\n").includes("TESTSERIAL002"), "second time the learnt model is set by itself");
ok(!(await page.isVisible("#help.info")), "no tap needed any more");
{
  // Android 10 and later: straight to the wallpaper service, no screen and no question
  // without a group the page asks which devices: the one in front is ticked
  const send = async (f) => { await page.setInputFiles("#wallFile", f); await accept(); await idle(); };
  const n = () => readFileSync(join(ROOT, "calls.log"), "utf8").split("CROP_AND_SET_WALLPAPER").length, n0 = n(), quiet = () => { try { return readFileSync(join(ROOT, "wall-quiet"), "utf8").trim().split("\n").sort().join(); } catch (e) { return ""; } };
  const clear = async () => { await page.evaluate(() => { document.getElementById("help").hidden = true; }); for (let i = errors.length - 1; i >= 0; i--) if (/WALL_PIC|บริษัทไม่ให้/.test(errors[i])) errors.splice(i, 1); };
  writeFileSync(join(ROOT, "wq-TESTSERIAL001"), "SET"); await page.click("#dcGroup button"); await send(join(ROOT, "w.jpg"));
  ok(quiet() === "TESTSERIAL001" && n() === n0 && !(await page.isVisible("#help")), "cable, Android 10 and later: set at once, no wallpaper screen is opened (" + quiet() + ")");
  ok(!existsSync(join(TMP, "idata-wall.jar")) && !existsSync(join(TMP, "idata-wall.jpg")), "nothing is left on the device");
  writeFileSync(join(ROOT, "wq-TESTSERIAL001"), "DENIED"); await send(join(ROOT, "w.jpg"));
  ok((await page.textContent("#help")).includes("บริษัทไม่ให้เปลี่ยนภาพ") && n() === n0, "forbidden by the company: told, and not tried another way"); await clear();
  writeFileSync(join(ROOT, "bad.jpg"), "not a picture"); await send(join(ROOT, "bad.jpg"));
  ok((await page.textContent("#help")).includes("ใช้ไฟล์ JPG หรือ PNG"), "a file that is no picture: says which files work"); await clear();
  rmSync(join(ROOT, "wq-TESTSERIAL001"));
}
ok(!(await page.textContent("#status")).includes("กลุ่ม"), "group cleared");
writeFileSync(join(ROOT, "a.apk"), Buffer.alloc(1024, 1));
await page.setInputFiles("#apkFile", join(ROOT, "a.apk"));
await page.waitForSelector("#dlgList label");
ok((await page.$$("#dlgList input")).length === 3, "no group: picker lists 'all' + 2 devices");
await page.click("#dlgOk"); await idle();
ok((await page.textContent("#log")).includes("ติดตั้ง a.apk สำเร็จ") && !(await page.isVisible("#help:not(.info)")), "APK installed on the selected device");

console.log("iLauncher: two kinds of one app on the K3S, each with its own way out");
{ const il = join(ROOT, "il-TESTSERIAL001"), at = () => readFileSync(il, "utf8").trim(), res = () => page.textContent("#ilResult"), log = () => page.textContent("#log");
  const done = () => page.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 60000 }), kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("k3s-tool:ilTeach"))["com.android.app.ilauncher|720x1440"]);
  const out = async () => { const n = (await log()).length; writeFileSync(il, "home"); await page.fill("#ilPass", "765432"); await click("ilAdvanced"); await done(); const t = await log(); return t.length > n ? t : ""; }, clear = () => page.evaluate(() => { document.getElementById("log").textContent = ""; document.getElementById("help").hidden = true; });
  await page.click("button[data-tab=device]"); await page.check("#ilExit"); writeFileSync(join(ROOT, "il-old"), "");
  // as it is on the hub's computers now: shown on the first kind, without a version
  await page.evaluate(() => localStorage.setItem("k3s-tool:ilTeach", JSON.stringify({ "com.android.app.ilauncher|720x1440": { open: { x: 360, y: 250, n: 4, gap: 0.12 }, ok: { x: 530, y: 850, name: "Confirm" }, after: [], at: "2026-12-21" } })));
  await out(); ok(at() !== "out" && /อีกแบบ \(รุ่น 1\.2\.5\).*จำแยกให้ ไม่ทับแบบเดิม/.test(await res()), "the spots of the other kind miss: says it is another kind and what to press: " + (await res()));
  { const p = person(true); await wait(200); await click("ilTeach"); await done(); await p; }
  let k = await kept(); ok(k.menu && k.menu[0].x === 670 && k.ver === "1.2.5" && k.more.length === 1 && k.more[0].open.x === 360 && (await log()).includes("จำไว้ทั้งหมด 2 แบบ"), "shown once: kept beside the first way, not over it " + JSON.stringify(k));
  await page.evaluate(() => localStorage.removeItem("k3s-tool:ilWay")); await clear();      // another device of this kind
  let t = await out(); ok(at() === "out" && !t.includes("แตะตามที่สอนไว้: 360"), "a device of this kind: its own way at once, by its version");
  // the first kind again: another version, and its own way is still there
  rmSync(join(ROOT, "il-old")); writeFileSync(join(ROOT, "il-ver"), "2.0.1"); await page.evaluate(() => localStorage.removeItem("k3s-tool:ilWay")); await clear();
  t = await out(); ok(at() === "out" && t.includes("แตะตามที่สอนไว้: 360,250") && !t.includes("เปิดเมนู"), "the first kind still leaves the way it was shown: " + (await res()));
  // looks different although the version is the same: the next way is tried, and the one that worked comes first the next time
  writeFileSync(join(ROOT, "il-ver"), "1.2.5"); await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("k3s-tool:ilTeach")); Object.values(m)[0].more[0].id = "first"; localStorage.setItem("k3s-tool:ilTeach", JSON.stringify(m)); localStorage.removeItem("k3s-tool:ilWay"); }); await clear();
  t = await out(); ok(at() === "out" && t.includes("แบบที่ 2/2") && (await page.evaluate(() => JSON.parse(localStorage.getItem("k3s-tool:ilWay")).TESTSERIAL001)) === "first", "same version, other look: goes on to the other way by itself");
  await clear(); t = await out(); ok(at() === "out" && t.includes("แตะตามที่สอนไว้: 360,250") && !t.includes("แบบที่ 2/2") && !/765432/.test(t), "next time that way comes first");
  // Area02, 2026-12-25: the spot shown on another K3S is the picture of Phone here
  writeFileSync(join(ROOT, "il-icons"), ""); const taught = () => page.evaluate(() => { localStorage.setItem("k3s-tool:ilTeach", JSON.stringify({ "com.android.app.ilauncher|720x1440": { open: { x: 460, y: 1050, n: 3, gap: 0.12 }, ok: null, after: [{ x: 1, y: 1, name: "", wait: 1 }], at: "2026-12-21" } })); localStorage.removeItem("k3s-tool:ilWay"); localStorage.removeItem("k3s-tool:ilTaps"); });
  const cl = () => readFileSync(join(ROOT, "calls.log"), "utf8"), taps = (from) => (cl().slice(from).match(/input tap 460 1050/g) || []).length;
  await taught(); await clear(); let c0 = cl().length; t = await out();
  ok(at() === "out" && t.includes('ทับ "Phone"') && taps(c0) === 0 && /แตะที่ว่าง 360,1258 4 ครั้ง/.test(t), "the picture above a name is an icon: not tapped, the empty place under the icons is, and it leaves: " + (await res()));
  await clear(); c0 = cl().length; t = await out(); ok(at() === "out" && taps(c0) === 0 && !t.includes("ทับ") && /แตะที่ว่าง 360,1258 4 ครั้ง/.test(t), "next time straight to that place");
  writeFileSync(join(ROOT, "il-noname"), ""); await taught(); await clear(); c0 = cl().length; t = await out();
  ok(at() === "out" && t.includes("จิ้มแล้วเปิดแอป com.google.android.dialer") && taps(c0) <= 3, "an icon that cannot be read opens its app: stops at once, back, and finds the empty place: " + taps(c0) + " taps");
  for (const f of ["il-icons", "il-noname", "il-ver", "il-TESTSERIAL001", "il-TESTSERIAL001.n", "il-TESTSERIAL001.pw"]) rmSync(join(ROOT, f), { force: true });
  await page.evaluate(() => { for (const x of ["ilTeach", "ilWay", "ilTaps", "ilPw", "ilPwLocal"]) localStorage.removeItem("k3s-tool:" + x); document.getElementById("help").hidden = true; }); for (let i = errors.length - 1; i >= 0; i--) if (/iLauncher/.test(errors[i])) errors.splice(i, 1); }

console.log("Wi-Fi");
await page.click("button[data-tab=wifi]");
await click("wifiScan"); await idle();
ok((await page.textContent("#wifiScanList")).includes("Guest Room"), "scan lists networks (SSID with a space)");
// a network from the scan: password typed right in its row, saved and connected in one click
await page.click('#wifiScanList .item:has-text("Flash-BPL") button:has-text("ใส่รหัส")');
await page.fill('#wifiScanList .item:has-text("Flash-BPL") input', "pass word1");
await page.click('#wifiScanList .item:has-text("Flash-BPL") button:has-text("บันทึกและเชื่อมต่อ")'); await idle();
ok((await page.textContent("#wifiSaved")).includes("Flash-BPL"), "network saved from the scan list");
await page.click("#wifiSaved button.blue"); await idle();
ok(readFileSync(join(ROOT, "calls.log"), "utf8").includes("connect-network Flash-BPL wpa2 pass word1"), "connect sent with the password");
ok((await page.textContent("#wifiNow")).includes("ต่ออยู่กับ Flash-BPL"), "status shows the new Wi-Fi");
// older Android: Wi-Fi commands are root-only, so the Wi-Fi screen is opened and the password typed on request
await page.click('details.fold:has(#wfSsid) > summary');
await page.fill("#wfSsid", "OldAndroid"); await page.fill("#wfPass", "abcdefgh"); await click("wifiAdd");
await page.click('#wifiSaved .item:has-text("OldAndroid") button.blue'); await idle();
ok(await page.isVisible("#help.info") && (await page.textContent("#help")).includes("แตะเลือก Wi-Fi เอง"), "older Android: guide instead of an error");
ok(readFileSync(join(ROOT, "calls.log"), "utf8").includes("android.settings.WIFI_SETTINGS"), "device Wi-Fi screen opened");
await page.click('#help button:has-text("พิมพ์รหัส")'); await idle();
ok(readFileSync(join(ROOT, "calls.log"), "utf8").includes("input text abcdefgh"), "saved password typed into the device");

console.log("Wi-Fi login page (User / Password): auto picks an account, tries the next when one is refused");
await page.evaluate(() => { document.getElementById("help").hidden = true; });
for (const sr of ["TESTSERIAL001", "TESTSERIAL002"]) writeFileSync(join(ROOT, "p-" + sr), "need\n");
ok(await page.isHidden("#ptUser"), "code add/delete hidden until 'manage codes' is opened");
await page.click("#ptManage > summary");
await page.fill("#ptUser", "bad1"); await page.fill("#ptPass", "nope"); await click("portalAdd");
await page.fill("#ptUser", "hub1"); await page.fill("#ptPass", "goodpass"); await click("portalAdd");
ok((await page.textContent("#ptList")).includes("hub1") && !(await page.textContent("#ptList")).includes("goodpass"), "login accounts saved, password not shown");
await click("portalLogin");
await page.waitForFunction(() => !document.querySelector(".busy-row"), null, { timeout: 60000 }).catch(() => {}); await idle();
const pl = await page.textContent("#log");
ok(pl.includes("ล็อกอิน Wi-Fi สำเร็จ ด้วยรหัส hub1") && pl.includes("รหัส bad1 ใช้ไม่ได้"), "refused account skipped, next account logged in");
ok(["TESTSERIAL001", "TESTSERIAL002"].some((sr) => readFileSync(join(ROOT, "p-" + sr), "utf8").trim() === "done"), "login page passed on the device");
ok(["TESTSERIAL001", "TESTSERIAL002"].some((sr) => { try { return readFileSync(join(ROOT, "p-" + sr + ".lastuser"), "utf8") === "hub1"; } catch (e) { return false; } }), "User box holds only the user name even though the keyboard moved the page");
ok((await page.textContent("#ptToday")).includes("hub1 1 ครั้ง"), "today's count shown next to the button");
const pt = await page.textContent("#ptList");
ok(/วันนี้ \d+ ครั้ง · ตั้งแต่ \d\d:\d\d/.test(pt), "account shows today's count and the time it was first used");
await page.click("#ptList details summary");
ok((await page.textContent("#ptList")).includes("ไม่ผ่าน 1") || (await page.textContent("#ptList")).includes("ไม่ผ่าน 2"), "day view lists refused tries");
for (const sr of ["TESTSERIAL001", "TESTSERIAL002"]) for (const x of ["", ".lastuser"]) rmSync(join(ROOT, "p-" + sr + x), { force: true });

console.log("repair: apps installed later are removed, Flash Kit, scanner and company apps stay");
await page.click("button[data-tab=apps]"); await click("apps"); await idle();
const xf = await page.textContent("#extraFound");
ok(xf.includes("LINE") && !xf.includes("iscan") && !xf.includes("Flash") && !xf.includes("mdm"), "extra apps found: LINE only (scanner, Flash Kit, MDM kept): " + xf);
await click("repair"); await accept(); await idle();
const pmState = readFileSync(join(ROOT, "pm-TESTSERIAL001"), "utf8");
ok(pmState.includes("jp.naver.line.android") && !pmState.includes("com.idata.iscan") && !pmState.includes("flashexpress"), "repair removed LINE, kept the scanner and Flash Kit");
ok((await page.textContent("#log")).includes("ถอนแอปที่ลงเพิ่ม 1 แอป"), "repair logged what it removed");

console.log("one-click setup after a reset");
await page.evaluate(() => { document.getElementById("help").hidden = true; });
await page.click("button[data-tab=device]");
await click("setupAll"); await accept();
await page.waitForFunction(() => document.getElementById("log").textContent.includes("ตั้งเครื่องใหม่เสร็จ"), null, { timeout: 30000 }).catch(() => {}); await idle();
const su = readFileSync(join(ROOT, "calls.log"), "utf8");
ok((await page.textContent("#log")).includes("ตั้งเครื่องใหม่เสร็จ"), "one-click setup finished");
ok(su.split("screen_off_timeout").length > 2 && su.includes("connect-network OldAndroid"), "setup: standard settings + first saved Wi-Fi");
ok(await page.isVisible(".sat-tag.lock"), "setup: device field-locked");
await page.click("button[data-tab=apps]"); await click("lockRelease"); await idle();
console.log("quick setup: Wi-Fi, Flash Kit, lock with Settings paused");
await page.click("button[data-tab=device]");
await click("quickSetup"); await accept();
await page.waitForFunction(() => document.getElementById("log").textContent.includes("ตั้งเครื่องใหม่ (ด่วน) เสร็จ"), null, { timeout: 30000 }); await idle();
ok(readFileSync(join(ROOT, "pm-TESTSERIAL001.sus"), "utf8").includes("com.android.settings"), "quick setup paused Settings");
await page.click("button[data-tab=apps]"); await click("lockRelease"); await idle();
console.log("quick manage: clear device, then Settings switched off completely (icon gone)");
await page.click("button[data-tab=device]");
await click("quickManage");
await page.waitForSelector("#dlg:not([hidden])");
ok(await page.isVisible("#dlgCheckRow") && (await page.textContent("#dlgCheckText")).includes("Disable USB Debugging"), "quick manage asks to confirm iLauncher's Disable USB Debugging is off");
await page.click("#dlgOk");
ok(await page.isVisible("#dlg") && (await page.textContent("#dlgErr")).includes("ติ๊ก"), "OK without the tick: the box stays");
await page.check("#dlgCheck"); await page.click("#dlgOk");
await page.waitForFunction(() => document.getElementById("log").textContent.includes("จัดการด่วน เสร็จ"), null, { timeout: 30000 });
await page.waitForSelector("#dlg:not([hidden])");
ok((await page.textContent("#dlgText")).includes("ซ่อน Settings") && await page.isHidden("#dlgNo"), "summary says Settings hidden and how to unlock (OK only)");
await page.click("#dlgOk"); await idle();
ok(readFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), "utf8").includes("com.android.settings"), "quick manage switched Settings off");
ok(!readFileSync(join(ROOT, "pm-TESTSERIAL001.sus"), "utf8").includes("com.android.settings"), "quick manage did not just pause Settings");
await page.click("button[data-tab=apps]"); await click("lockRelease"); await idle();
ok(!readFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), "utf8").includes("com.android.settings"), "unlock brings Settings back after quick manage");
await page.click("button[data-tab=device]");
await click("quickManage"); await page.waitForSelector("#dlg:not([hidden])");
ok(await page.isVisible("#dlgNo"), "next confirm box has Cancel again");
await page.click("#dlgNo"); await idle();
ok(!(await page.isVisible("#dlgCheckRow")), "tick row hidden after the box closes");

console.log("lock card shortcuts: restart then lock again, unlock + restart, pause Settings only");
const disNow = () => readFileSync(join(ROOT, "pm-TESTSERIAL001.dis"), "utf8");
const susNow = () => (existsSync(join(ROOT, "pm-TESTSERIAL001.sus")) ? readFileSync(join(ROOT, "pm-TESTSERIAL001.sus"), "utf8") : "");
const onStage = () => page.evaluate(() => [...document.querySelectorAll("#devices .satw")].map((e) => e.dataset.serial));
const replug = async (serials) => { await page.evaluate((ss) => { window.__known = ss; setTimeout(() => navigator.usb.dispatchEvent(new Event("connect")), 1500); }, serials); };
await page.click("button[data-tab=apps]");
await page.check('input[name=lockSet][value=suspend]');
await click("lockApply"); await accept(); await idle();
ok(disNow().includes("com.android.chrome") && susNow().includes("com.android.settings"), "locked (apps off, Settings paused) before restart-and-relock");
const staged = await onStage();
await click("relockReboot"); await accept();
await replug(staged);
await page.waitForFunction(() => document.getElementById("log").textContent.includes("ล็อกกลับแล้ว"), null, { timeout: 40000 }); await idle();
ok(disNow().includes("com.android.chrome") && susNow().includes("com.android.settings"), "after restart: same apps off and Settings paused again");
ok((await page.textContent("#log")).includes("③ รอเครื่องกลับมา"), "log shows the waiting step");
ok((await page.textContent("#lockState")).includes("IAL001"), "the device restarted alone is selected again");
await click("unlockReboot"); await accept();
await page.waitForFunction(() => document.getElementById("log").textContent.includes("ปลดล็อกแล้วสั่งรีสตาร์ต"), null, { timeout: 20000 });
ok(!disNow().includes("com.android.chrome") && !susNow().includes("com.android.settings"), "unlock + restart: everything back on before the restart");
await replug(staged);
await page.waitForFunction((n) => document.querySelectorAll("#devices .satw").length >= n, staged.length, { timeout: 30000 }); await idle();
await page.click("button[data-tab=apps]");
await page.click('#devices .satw[data-serial="TESTSERIAL001"]');
await click("suspendOnly"); await accept(); await idle();
ok(susNow().includes("com.android.settings") && !disNow().includes("com.android.chrome"), "pause Settings only: Settings paused, other apps untouched");
await click("lockRelease"); await idle();
ok(!susNow().includes("com.android.settings"), "unlock clears the pause");
await page.check('input[name=lockSet][value=off]');
await page.evaluate(() => { window.__known = []; });

console.log("old Android 6 device (95W Series)");
rmSync(join(TMP, "idata-tools-name.txt"), { force: true });
for (let i = 0; i < 7; i++) put(join(SD, "imagePath/success", `old${i}.jpg`), 40);
put(join(SD, "imagePath/success/sub/old-in-folder.jpg"), 40);
await page.click("button[data-tab=data]");
await click("connect"); await idle();
await page.click('#devices .satw:has-text("IAL003")');
await page.waitForFunction(() => !document.getElementById("cSuccess").textContent.includes("กำลัง"), null, { timeout: 20000 });
const card3 = await page.textContent("#devCard");
ok(card3.includes("95W Series") && !card3.includes("0 KB (0%)") && /2\.1 GB|2,1|GB/.test(card3), "Android 6 storage read from toolbox df: " + card3.replace(/\s+/g, " ").slice(0, 160));
ok((await page.textContent("#cSuccess")).startsWith("8 ไฟล์"), "Android 6 count without find = 8: " + await page.textContent("#cSuccess"));
ok((await page.textContent("#cTrash")).startsWith("0 ไฟล์"), "no trash search on Android 6");
await click("success"); await accept(); await idle();
ok(count("imagePath/success") === "0" && existsSync(join(SD, "imagePath/success")), "Android 6 delete without find/xargs: folder emptied, kept");
ok(!(await page.isVisible("#help:not(.info)")), "no error on Android 6 delete");
await page.click("button[data-tab=apps]");
await page.waitForFunction(() => document.getElementById("appCount").textContent.includes("ทั้งหมด"), null, { timeout: 30000 }); await idle();
ok(!(await page.textContent("#lockCount")).includes("จะปิด 0 แอป"), "Android 6 lock plan has apps without cmd: " + await page.textContent("#lockCount"));
{ const S = join(ROOT, "pm-TESTSERIAL003"), hid = () => readFileSync(S + ".hid", "utf8").trim().split("\n").filter(Boolean).sort().join(" "), logs = () => page.textContent("#log");
  const plan = await page.textContent("#lockList");
  ok(plan.includes("com.oem.bloat") && !plan.includes("com.oem.quiet") && !plan.includes("TikTok"), "Android 6: the plan has the apps that really have an icon, also ones nobody knows by name");
  // the device refuses: never a green "locked" with 0 apps (95W, 2026-12-25)
  writeFileSync(S + ".hid", "com.oem.quiet\n");      // hidden by the company before
  writeFileSync(S + ".no", ""); await page.check('input[name=lockSet][value=disable]'); await click("lockApply"); await accept();
  ok(await page.waitForFunction(() => /ล็อกไม่ได้/.test(document.querySelector('#devices .satw[data-serial="TESTSERIAL003"]').textContent), null, { timeout: 20000 }).then(() => true, () => false), "Android 6, refused: the circle says it is not locked");
  await idle(); ok(/⚠️[^⚠]*ปิด 0 แอป \(ปิดไม่ได้: [^⚠]*MANAGE_USERS/.test(await logs()) && hid() === "com.oem.quiet", "and the log has the device's own words"); rmSync(S + ".no");
  await click("lockApply"); await accept(); await idle();
  ok(hid() === "com.android.chrome com.oem.bloat com.oem.quiet jp.naver.line.android", "Android 6 lock: hidden instead of switched off; Flash Kit, scanner, home screen and Settings stay (" + hid() + ")");
  ok(/ล็อกอยู่ \(3 แอปถูกปิด/.test(await page.textContent("#lockState")) && (await page.textContent("#lockList")).includes("com.oem.bloat") && !(await page.textContent("#hiddenList")).includes("com.oem.bloat"), "locked: the state says so, and the hidden apps are still in the lock list, not among the removed ones");
  ok(["com.android.chrome", "com.oem.bloat", "jp.naver.line.android"].every((x) => readFileSync(S + ".list", "utf8").includes(x)), "the list was on the device before the first app was hidden");
  // from another computer: the list on the device is enough
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes("locked:")) localStorage.removeItem(k); });
  await click("lockRelease"); await idle();
  ok(hid() === "com.oem.quiet" && /ใช้งานปกติ/.test(await page.textContent("#lockState")) && /ไม่ได้มาจากเว็บนี้ จึงไม่แตะ: com\.oem\.quiet/.test(await logs()), "Android 6 unlock: our apps back, the one the company hid stays hidden (" + hid() + ")"); writeFileSync(S + ".hid", "");
  await page.check('input[name=lockSet][value=off]'); }

console.log("factory reset confirm words");
await page.click("button[data-tab=device]");
await click("reset");
await page.waitForSelector("#dlg:not([hidden])");
await page.fill("#dlgInput", "my-password-1"); await page.click("#dlgOk");
ok(await page.isVisible("#dlg") && (await page.textContent("#dlgErr")).includes("ไม่ใช่รหัสผ่าน"), "wrong word: the box stays and says to type RESET, not the password");
await page.fill("#dlgInput", "พำหำะ"); await page.click("#dlgOk");
ok((await page.textContent("#dlgText")).includes("ยืนยันอีกครั้ง") && (await page.textContent("#dlgErr")) === "", "RESET typed with the Thai layout still on is accepted");
await page.click("#dlgNo"); await idle();

console.log("keyboard: only voice typing shows");
await page.click("button[data-tab=device]");
await click("keyboard"); await idle();
ok(readFileSync(join(ROOT, "settings-" + (await page.textContent("#dcSerial")).trim()), "utf8").includes("secure show_ime_with_hard_keyboard 1"), "on-screen keyboard switched on next to the keypad");
ok(readFileSync(join(ROOT, "ime-" + (await page.textContent("#dcSerial")).trim()), "utf8").includes("inputmethod.latin/"), "a real keyboard (not voice typing, not a password/payment pad) made the default");
ok((await page.textContent("#kbBox")).includes("PasswordPaymentIME") && (await page.$$("#kbBox button")).length >= 2, "every keyboard on the device listed, each can be picked");
await page.click('#kbBox .item:has-text("PasswordPaymentIME") button'); await idle();
ok(readFileSync(join(ROOT, "ime-" + (await page.textContent("#dcSerial")).trim()), "utf8").includes("com.idata.payment/"), "picked keyboard made the default");
await page.click('#kbBox .item:has-text("Autofill") button'); await idle();
ok(readFileSync(join(ROOT, "settings-" + (await page.textContent("#dcSerial")).trim()), "utf8").includes("secure autofill_service null"), "Autofill with Google switched off");

console.log("cable pulled: the device and its info card go at once");
const cardSerial = await page.textContent("#dcSerial");
await page.evaluate((sn) => { const e = new Event("disconnect"); e.device = { serialNumber: sn }; navigator.usb.dispatchEvent(e); }, cardSerial.trim());
await page.waitForTimeout(300);
ok(!(await page.$(`.satw[data-serial="${cardSerial.trim()}"]`)) && (await page.textContent("#dcSerial")).trim() !== cardSerial.trim() || await page.isHidden("#dcDetail"), "unplugged device and its card cleared");
ok((await page.textContent("#log")).includes("ถอดสาย"), "unplug logged");
console.log("connect every device allowed before (button under the hub)");
await page.evaluate((sn) => { window.__known = [sn]; }, cardSerial.trim());
await page.waitForSelector("#knownAll:not([hidden])", { timeout: 5000 });
ok((await page.textContent("#knownAllN")).trim() === "1", "button counts 1 device waiting");
await click("knownAll");
await page.waitForSelector(`.satw[data-serial="${cardSerial.trim()}"]`, { timeout: 10000 }); await idle();
ok(await page.isHidden("#knownAll"), "device back on screen, button gone");

console.log("mobile width");
await page.setViewportSize({ width: 375, height: 800 });
await page.waitForTimeout(400);
const wide = await page.evaluate(() => document.documentElement.scrollWidth <= 375 ? "" :
  [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > 377 && !e.closest(".tabs")).slice(0, 6).map((e) => e.tagName + "." + e.className + "#" + e.id + ":" + Math.round(e.getBoundingClientRect().right)).join(", "));
ok(!wide, "no horizontal scroll at phone width " + wide);

console.log("Wi-Fi page without the bridge: load it, open it, or go elsewhere");
await page.setViewportSize({ width: 1440, height: 900 });
{
  const go = (m) => page.evaluate((x) => document.querySelector(`#modeSw button[data-mode=${x}]`).click(), m), runs = () => page.evaluate(() => (document.getElementById("wfRun") || {}).src || "");
  await page.evaluate(() => { window.__bridge = false; }); await go("wifi");
  await page.waitForSelector("#wfGate:not([hidden]) .wfgo");
  ok((await page.textContent("#wfGate .wfgo button.go")).includes("โหลดโปรแกรม") && (await runs()) === "" && await page.isHidden("#wfStage"), "a computer never seen with the program: download comes first, nothing is opened by itself " + JSON.stringify([await page.textContent("#wfGate .wfgo button.go"), await runs(), await page.isHidden("#wfStage")]));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-gate.png" });
  await page.click("#wfGate button:has-text('เปิดโปรแกรม')");
  await page.waitForFunction(() => document.getElementById("wfRun").src === "idata-bridge://open" && document.querySelector("#wfGate .wfst").textContent.includes("กำลังเปิด"));
  ok(true, "the button opens the program and says so");
  await page.evaluate(() => { window.__hub = { mon: false, key: false, app: true }; });
  await page.waitForFunction(() => document.getElementById("wfGate").hidden, null, { timeout: 8000 });
  ok(await page.isVisible("#wfStage"), "the program answers: the page goes on by itself");
  await go("tools"); await page.evaluate(() => { window.__hub = null; document.getElementById("wfRun").src = "about:blank"; }); await go("wifi");
  await page.waitForFunction(() => document.getElementById("wfRun").src === "idata-bridge://open", null, { timeout: 8000 });
  ok((await page.textContent("#wfGate .wfgo button.go")).includes("เปิดโปรแกรม"), "next time the page opens the program by itself");
  await page.click("#wfGate button:has-text('ทำงานแบบเสียบสาย')");
  ok(!(await page.evaluate(() => document.body.classList.contains("mode-wifi"))), "the way to the cable page works");
  // from here on: another computer, one that still has the old program
  await page.evaluate(() => { window.__bridge = true; for (const k of Object.keys(localStorage)) if (/bridgeV2$|adbOff$/.test(k)) localStorage.removeItem(k); });
}
console.log("Wi-Fi page: devices on the left, details on the right, jobs on the ticked ones only");
writeFileSync(join(ROOT, "il-WIFISERIAL001"), "out");   // this one has iLauncher and is outside it now
await page.evaluate(() => {
  window.__wifi = [{ serial: "10.0.0.5:5555", state: "device", model: "K3S" }, { serial: "10.0.0.6:5555", state: "device", model: "Q9" }, { serial: "10.0.0.7:5555", state: "offline", model: "" }];
  window.__wifiMap = { "10.0.0.5:5555": "WIFISERIAL001", "10.0.0.6:5555": "WIFISERIAL002" };
  document.querySelector("#modeSw button[data-mode=wifi]").click();
});
await page.waitForFunction(() => document.querySelectorAll("#wfList .wfdev:not(.off)").length === 2, null, { timeout: 30000 });
ok(await page.isVisible("#wifiApp") && (await page.textContent("#wfBridge")).includes("เชื่อมแล้ว"), "Wi-Fi page open, bridge shown as connected");
ok((await page.$$("#wfList .wfdev.off")).length === 1, "the offline device is listed dimmed");
ok(await page.evaluate(() => { const c = [...document.querySelectorAll("#wfList .wfdev")].map((x) => x.getBoundingClientRect()), h = document.getElementById("wfTarget").getBoundingClientRect(); return !document.querySelector("#wfZones") && new Set(c.map((r) => Math.round(r.height))).size === 1 && c.every((r, i) => !i || r.left > c[i - 1].left || r.top > c[i - 1].top) && c.every((r) => r.top >= h.bottom); }), "cards of one size, left to right, under the box at the top; no zones behind them");
ok(await page.waitForFunction(() => document.querySelectorAll("#wfList .wfdev .wfchg i").length === 2, null, { timeout: 10000 }).then(() => true, () => false), "a charging device shows the moving battery on its card");
{
  // taken off the charger and put back while the page is open: the card follows (it used to say "charging" until the device was connected anew)
  const off = join(ROOT, "unplugged-WIFISERIAL001"), bolt = (on) => page.waitForFunction((on) => { const x = document.querySelector('#wfList .wfdev[data-serial="WIFISERIAL001"]'); return !!x && !!x.querySelector(".wfchg") === on; }, on, { timeout: 25000 }).then(() => true, () => false);
  writeFileSync(off, ""); const a = await bolt(false); rmSync(off); const b = await bolt(true);
  ok(a && b, "off the charger and back on it: the card follows by itself: " + [a, b]);
}
{ const ord = () => page.textContent("#wfOrd"), a = await ord(); await page.click("#wfOrd"); const b = await ord(); await page.click("#wfOrd"); ok(a.includes("ตามชื่อ") && b.includes("ตามโซน") && (await ord()) === a, "cards stand by name, one button switches to the zone map and back"); }
ok(await page.isHidden("#wfDock") && await page.isHidden("#wfDetail"), "nothing selected: the bottom bar and the popup stay hidden");
{
  // search on this page: a line to what was found and to nothing else
  const { findNames, wayTo } = await import("../src/wffind.js"), L = [["a1", "AREA01"], ["a2", "AREA10"], ["a3", "Area 20"], ["n1", "NW"], ["n2", "์NW08"], ["s221", "OUT 6W 03"]].map(([s, n]) => ({ s, n })), f = (q) => [...findNames(L, q)].map((x) => x.join(":")).join();
  ok(f("area1") === "a1:hit,a2:near" && f("nw") === "n1:hit,n2:near" && f("nw 08") === "n2:hit" && f("aera20") === "a3:near" && f("area13") === "" && f("221") === "s221:near" && f("") === "", "search: the very name, a part of it, a typing slip, never another number");
  const box = { l: 600, r: 800, t: 0, b: 46 }, cards = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) cards.push({ l: c * 200, r: c * 200 + 190, t: 58 + r * 100, b: 58 + r * 100 + 90 });
  const cross = cards.some((k) => { const w = wayTo(box, k, 52, 10); return cards.some((o) => o !== k && w.some((p, i) => i && Math.min(p[0], w[i - 1][0]) < o.r - 1 && Math.max(p[0], w[i - 1][0]) > o.l + 1 && Math.min(p[1], w[i - 1][1]) < o.b - 1 && Math.max(p[1], w[i - 1][1]) > o.t + 1)); });
  ok(!cross, "the line to any card runs in the gaps and never over another card");
  await page.fill("#wfFind", "SERIAL001"); const one = await page.evaluate(() => [[...document.querySelectorAll("#wfNet path")].map((p) => p.dataset.s).join(), document.querySelectorAll("#wfList .hit, #wfList .near").length, document.getElementById("wfFindN").textContent, getComputedStyle(document.querySelector('#wfList .wfdev[data-serial="WIFISERIAL002"]')).opacity]);
  ok(one[0] === "WIFISERIAL001" && one[1] === 1 && one[2].includes("1 เครื่อง") && +one[3] < .5, "one line, only to the device that was searched for " + JSON.stringify(one));
  await page.evaluate(() => window.dispatchEvent(new Event("resize"))); ok((await page.$$("#wfNet path.find")).length === 1 && await page.evaluate(() => document.activeElement.id === "wfFind"), "a redraw keeps the search and the cursor");
  await page.fill("#wfFind", "ไม่มีแน่"); ok((await page.$$("#wfNet path")).length === 0 && (await page.textContent("#wfFindN")).includes("ไม่พบ"), "nothing found: no line at all");
  await page.click("#wfFindX"); ok((await page.$$("#wfNet path")).length === 0 && !(await page.$(".wfstage.finding")) && await page.evaluate(() => getComputedStyle(document.querySelector('#wfList .wfdev[data-serial="WIFISERIAL002"]')).opacity === "1" || document.querySelector('#wfList .wfdev[data-serial="WIFISERIAL002"]').classList.contains("off")), "clearing it takes the line away and every card is as before");
}
await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
await page.waitForSelector("#wfDetail .wfcard");
const card = await page.textContent("#wfDetail");
ok(card.includes("WIFISERIAL001") && card.includes("10.0.0.5") && card.includes("Android") && card.includes("Flash Kit") && card.includes("ลบรูปที่ส่งแล้ว") && card.includes("ปลดล็อก") && card.includes("ดับครั้งล่าสุด") && card.includes("เปิดกลับมาเมื่อ"), "click a device: popup with serial, IP, Android, Flash Kit and the tools");
// out of iLauncher and back in without a cable
{
  const il = join(ROOT, "il-WIFISERIAL001"), at = () => readFileSync(il, "utf8").trim();
  // a home app the page does not know: its name is on the card, with the button to show the way out
  const was = await page.evaluate(() => { const d = window.__wdevs.WIFISERIAL001, w = [d.info.home, d.info.kiosk, d.info.il]; Object.assign(d.info, { home: "com.acme.enterprise.desk", kiosk: false, il: [] }); return w; });
  const redraw = async () => { await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]'); await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]'); await page.waitForSelector("#wfDetail .wfcard"); };
  await redraw(); const c1 = await page.textContent("#wfDetail");
  if (process.env.SHOT) await page.locator("#wfDetail").screenshot({ path: process.env.SHOT + "-odd.png" });
  await page.evaluate(() => { window.__wdevs.WIFISERIAL001.info.home = "com.android.launcher3"; }); await redraw(); const c2 = await page.textContent("#wfDetail");
  ok(c1.includes("com.acme.enterprise.desk") && c1.includes("สอนวิธีออก") && !c1.includes("↩ กลับเข้า") && !c2.includes("สอนวิธีออก"), "wireless: an unknown home app can be shown from its card, Android's own is not offered");
  await page.evaluate(([home, kiosk, il]) => Object.assign(window.__wdevs.WIFISERIAL001.info, { home, kiosk, il }), was); await redraw();
  await page.click("#wfDetail button:has-text('↩ กลับเข้า')"); await accept(); await idle();
  ok(at() === "home" && /WIFISERIAL001|IAL001/.test(await page.textContent("#log")) && (await page.textContent("#log")).includes("หลังกลับเข้า: หน้าหลัก com.android.app.ilauncher"), "wireless: back into iLauncher from the device's card, also when it is no home app any more");
  // no code for today yet (owner's photo 14:03: pressing it did nothing): the page asks for it, hidden, and keeps it for the day
  const today = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("k3s-tool:ilPw") || "{}")).join());
  await page.click("#wfDetail button:has-text('🚪 ออก')"); await page.waitForSelector("#dlg:not([hidden])");
  ok((await page.textContent("#dlgText")).includes("ยังไม่มีรหัส iLauncher ของวันนี้") && await page.getAttribute("#dlgInput", "type") === "password", "wireless: without today's code the page asks for it");
  await page.click("#dlgNo"); await idle();
  ok(at() === "home" && (await page.textContent("#wfMsg")).includes("ไม่ได้ใส่รหัส"), "cancelled: says so, the device is left alone");
  await page.click("#wfDetail button:has-text('🚪 ออก')"); await page.waitForSelector("#dlg:not([hidden])");
  await page.fill("#dlgInput", "765432"); await page.click("#dlgOk"); await idle();
  ok(at() === "out" && (await page.textContent("#wfMsg")).includes("✓ ออกจาก iLauncher แล้ว") && !(await page.textContent("#log")).includes("765432"), "wireless: out of iLauncher, the result is on the page and the code is not in the log");
  ok(await today() === "765432" && await page.getAttribute("#dlgInput", "type") === "text" && await page.inputValue("#dlgInput") === "", "the code is kept for today only, the box is empty again");
  ok(await page.isVisible("#wfDetail button:has-text('สอนวิธีออก')"), "wireless: the way out can be shown from the card too");
  rmSync(il, { force: true });
}
// live screen of a wireless device: picture, tap, swipe, typing, closing by itself
{
  const calls = () => { try { return readFileSync(join(ROOT, "calls.log"), "utf8"); } catch (e) { return ""; } }, sent = async (re) => { for (let i = 0; i < 50 && !re.test(calls()); i++) await page.waitForTimeout(100); return re.test(calls()); };
  const note = () => page.textContent("#liveNote"), off = () => page.waitForSelector("#liveCard", { state: "hidden", timeout: 5000 });
  // a picture the size of a real screen (720 x 1440, one grey), so the places on it can be checked
  const small = readFileSync(join(ROOT, "shot.png")), { deflateSync, crc32 } = await import("node:zlib");
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), h = Buffer.alloc(4), c = Buffer.alloc(4); h.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([h, b, c]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(720); hd.writeUInt32BE(1440, 4); hd[8] = 8;
  writeFileSync(join(ROOT, "shot.png"), Buffer.concat([small.subarray(0, 8), chunk("IHDR", hd), chunk("IDAT", deflateSync(Buffer.alloc(721 * 1440, 0).map((_, i) => (i % 721 ? 200 : 0)))), chunk("IEND", Buffer.alloc(0))]));
  await page.click("#wfDetail .wflive");
  await page.waitForFunction(() => document.getElementById("screenImg").naturalWidth === 720, null, { timeout: 10000 });
  ok(await page.isVisible("#liveCard") && (await page.textContent("#liveInfo")).includes("ไร้สาย"), "live screen opens from a wireless device and shows its picture");
  const im = await page.locator("#screenImg").boundingBox(), n = await page.evaluate(() => { const i = document.getElementById("screenImg"); return [i.naturalWidth, i.naturalHeight]; });
  const n0 = calls().length; await page.locator("#screenImg").click({ position: { x: im.width / 2, y: im.height / 4 } }); await page.waitForTimeout(400);
  ok(!/input/.test(calls().slice(n0)) && (await note()).includes("เริ่มคุม") && (await page.textContent("#liveMode")).includes("ดูอย่างเดียว") && await page.isDisabled("#liveText") && await page.isDisabled('#liveCard [data-key="3"]') && await page.isDisabled("#liveFlash") && await page.isEnabled("#liveSave"), "it opens for looking only: a click reaches nothing, the page says how to take control");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-live-see.png" });
  await page.click('#liveCard [data-key="224"]'); ok(await sent(/input keyevent 224/) && (await page.textContent("#liveMode")).includes("ดูอย่างเดียว"), "the screen can be woken to look at it");
  await page.click("#liveTake"); await page.waitForFunction(() => /คุมสำเร็จ/.test(document.getElementById("liveCtlNote").textContent), null, { timeout: 5000 }); ok((await page.textContent("#liveMode")).includes("กำลังคุม"), "take control: says that it worked");
  await page.locator("#screenImg").click({ position: { x: im.width / 2, y: im.height / 4 } });
  ok(await sent(/input tap \d+ \d+/), "a click on the picture taps the device");
  const [, tx, ty] = calls().match(/input tap (\d+) (\d+)\n(?![\s\S]*input tap)/); ok(Math.abs(tx - n[0] / 2) <= 3 && Math.abs(ty - n[1] / 4) <= 3, "at the same spot");
  await page.mouse.move(im.x + im.width / 2, im.y + im.height - 4); await page.mouse.down(); await page.mouse.move(im.x + im.width + 400, im.y + 4); await page.mouse.up();
  ok(await sent(new RegExp(`input swipe \\d+ \\d+ ${n[0] - 1} \\d+`)), "a drag that ends outside the picture swipes to its edge");
  await page.fill("#liveText", "ab 12"); await page.press("#liveText", "Enter"); ok(await sent(/input text ab%s12/), "text is typed on the device");
  await page.fill("#liveText", "ไทย"); await page.click("#liveSend"); ok((await note()).includes("พิมพ์ไทย"), "Thai text is refused with the reason");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-live.png" });
  await page.click("#liveTake"); const n1 = calls().length; await page.locator("#screenImg").click({ position: { x: 40, y: 40 } }); await page.waitForTimeout(300); ok(!/input/.test(calls().slice(n1)) && await page.isDisabled("#liveText"), "back to looking only");
  await page.click("#liveTake"); await page.waitForSelector("#liveCard.ctl");
  await page.click("#liveEnd"); await off();
  await page.click("#wfDetail .wflive"); await page.waitForSelector("#liveCard:not([hidden])"); ok((await page.textContent("#liveMode")).includes("ดูอย่างเดียว"), "opened again: looking only again");
  await page.evaluate(() => { window.__now = Date.now; Date.now = () => window.__now() + 160e3; }); await page.waitForTimeout(1200);
  ok((await note()).includes("จะปิดเองใน"), "says that it will close soon");
  await page.evaluate(() => { Date.now = () => window.__now() + 190e3; }); await off(); await page.evaluate(() => { Date.now = window.__now; });
  writeFileSync(join(ROOT, "shot.png"), small);
  ok((await page.textContent("#wfMsg")).includes("ไม่มีใครกดอะไร 3 นาที"), "nobody touched it for 3 minutes: closed by itself");
}
{ // low-battery warning: from the card of a device, and from the top bar without ticking anything first
  const bx = async () => { await page.waitForSelector("#battOn"); await page.waitForFunction(() => !/กำลังอ่าน/.test(document.getElementById("dlgList").textContent)); return page.$$eval(".battrows input:checked", (l) => l.map((x) => x.dataset.s).join()); }, line = () => page.textContent('.battrows label:has([data-s="WIFISERIAL001"])');
  await page.click("#wfDetail button:has-text('🪫 เตือนแบต')"); ok(await bx() === "WIFISERIAL001", "low battery from the card: the box opens with this device ticked");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-batt-wifi.png" });
  await page.click("#battOn"); await page.waitForFunction(() => /เปิดเตือนแบต 1 เครื่อง/.test(document.getElementById("wfMsg").textContent), null, { timeout: 8000 }).catch(() => {}); await idle();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-batt-card.png" });
  await page.click("#wfDetail .wfx2");      // the open card lies over the end of the top bar
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-batt-bar.png" });
  ok(await page.isVisible("#wfBatt") && await page.isHidden("#wfDock"), "low battery in the top bar too, also with nothing ticked"); await page.click("#wfBatt"); ok(await bx() === "" && (await line()).includes("เตือนที่ 20%"), "low battery is on over Wi-Fi, nothing ticked beforehand");
  await page.click('[data-s="WIFISERIAL001"]'); await page.click("#battCutOn"); await page.click("#battOn"); await page.waitForFunction(() => /เปิดเตือนแบต 1 เครื่อง/.test(document.getElementById("wfMsg").textContent), null, { timeout: 8000 }).catch(() => {}); await idle();
  for (const width of [1366, 1920, 1440]) { await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(300); ok(await page.evaluate(() => { const b = document.getElementById("wfBatt"), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return r.width > 0 && r.right <= innerWidth && y < innerHeight && b.contains(document.elementFromPoint(x, y)); }), "low battery button is in reach on a screen " + width + " wide"); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-bar-" + width + ".png" }); }
  await page.click("#wfBatt"); await bx(); ok((await line()).includes("ห้ามใช้ที่ 10%"), "the block can be switched on over Wi-Fi too"); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-batt-cut.png" });
  await page.click('[data-s="WIFISERIAL001"]'); await page.click("#battOff"); await page.waitForFunction(() => /หยุดเตือนแบต 1 เครื่อง/.test(document.getElementById("wfMsg").textContent), null, { timeout: 8000 }).catch(() => {}); await idle();
  await page.click("#wfBatt"); await bx(); ok((await line()).includes("ยังไม่ได้เปิด"), "low battery off again"); await page.click("#dlgNo"); }
if (await page.isHidden("#wfDetail")) await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
await page.click("#wfDetail .wfx2");
ok(await page.isHidden("#wfDetail"), "popup closes");
await click("wifiSelMode");
await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
ok(!!(await page.$('#wfList .wfdev.sel[data-serial="WIFISERIAL001"]')) && !(await page.isHidden("#wfDock")) && await page.isHidden("#wfDetail"), "select mode: a click only selects (glowing frame) and shows the bottom bar");
ok((await page.textContent("#wfScope")).includes("1 เครื่อง"), "file numbers at the bottom count the selected device");
await page.screenshot({ path: process.env.WIFI_SHOT || join(ROOT, "wifi.png") });
await click("wifiDelSuccess");
await page.waitForSelector("#dlg:not([hidden])");
const dtxt = await page.textContent("#dlgText");
ok(!dtxt.includes("ทุกเครื่อง"), "delete asks about one device only");
await page.click("#dlgOk"); await idle();
ok((await page.textContent("#log")).includes("ลบรูป success เสร็จแล้ว"), "delete on the ticked Wi-Fi device ran");
ok((await page.textContent("#wfLog")).includes("ลบรูป success เสร็จแล้ว"), "the Wi-Fi page shows the log too");
await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
ok(await page.isHidden("#wfDock"), "deselected: the bottom bar goes away again");
await page.evaluate(() => document.querySelector('[data-act="wifiDelAll"]').click());
ok(!(await page.isHidden("#wfMsg")) && (await page.textContent("#wfMsg")).includes("เลือก"), "nothing selected: asks to pick a device first");
await click("wifiSetup");
await page.fill("#wfAddr", "10.0.0.9:40000"); await page.fill("#wfCode", "123456"); await click("wifiPair");
await page.waitForFunction(() => window.__paired, null, { timeout: 5000 });
ok((await page.evaluate(() => window.__paired)).join(" ") === "10.0.0.9:40000 123456", "pairing sends address and code to the bridge");
await click("wifiViewAll");
await page.waitForSelector("#wfTb tr");
const allTxt = await page.textContent("#wfTb");
const views = () => page.evaluate(() => ["wfAll", "wfStage"].map((i) => document.getElementById(i).getBoundingClientRect().height > 0).join());
ok(await views() === "true,false", "all-devices view: only the list, the map is not under it");
await click("wifiViewLive"); ok(await views() === "false,true" && (await page.$$("#wfList .wfdev")).length >= 2 && await page.isVisible("#wfFind"), "back to the map: only the map, with its cards and search box");
await click("wifiViewAll"); await page.waitForSelector("#wfTb tr");
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-list.png", fullPage: true });
ok(allTxt.includes("Wi-Fi ต่ออยู่") && allTxt.includes("10.0.0.5:5555") && allTxt.includes("เคยต่อ · ตอนนี้ต่อไม่ได้"), "all-devices view: connected Wi-Fi devices and the offline one are listed with status");
// really gone: the page connects a device it still finds again every 6 s, which could beat the checks below
await page.evaluate(() => { window.__wifi[1].state = "offline"; window.__wdevs.WIFISERIAL002.close(); });
await page.waitForFunction(() => document.querySelectorAll("#wfTb tr.lost").length >= 2, null, { timeout: 8000 }).catch(() => {});
ok((await page.$$("#wfTb tr.lost")).length >= 2 && (await page.textContent("#wfVAll")).trim() === "📋 เครื่องทั้งหมด", "a device that is not reached is listed as such, with no red number on the menu (owner 2026-12-24)");
await page.click("#wfChips button:has-text('ตอนนี้ต่อไม่ได้')");
ok((await page.$$("#wfTb tr.lost")).length >= 2 && !(await page.textContent("#wfTb")).includes("ต่ออยู่"), "filter 'not reached now' shows only those");
await page.evaluate(() => { window.__wifi[1].state = "device"; });
await click("wifiViewLive");
ok(!(await page.$('.satw[data-serial="WIFISERIAL001"]')) && !!(await page.$('.satw[data-serial="TESTSERIAL001"]')), "USB page: shows only cable devices (no Wi-Fi device)");
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=tools]").click());
await page.waitForSelector("#dlg:not([hidden])");
ok((await page.textContent("#dlgText")).includes("จะหลุด"), "an old bridge: warns before the cable page that the Wi-Fi devices will drop");
await page.click("#dlgNo"); await page.waitForTimeout(200);
ok(await page.isVisible("#wifiApp") && !(await page.evaluate(() => window.__stopped)), "no = stays, nothing dropped");
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=tools]").click());
await page.waitForSelector("#dlg:not([hidden])"); await page.click("#dlgOk");
await page.waitForFunction(() => window.__stopped === 1, null, { timeout: 8000 });
ok(!(await page.$('.satw[data-serial="WIFISERIAL001"]')) && (await page.textContent("#log")).includes("ปล่อยสาย USB"), "leaving the Wi-Fi page lets go of the Wi-Fi devices and stops adb (cable free again)");
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=wifi]").click());
await page.waitForFunction(() => document.querySelectorAll("#wfList .wfdev:not(.off)").length >= 1, null, { timeout: 30000 });
ok(true, "back on the Wi-Fi page: the device connects again by itself");
ok(!(await page.evaluate(() => window.__wport || 0)), "the cable page never adds a device to the wireless system by itself");
ok(!!(await page.$('.satw[data-serial="TESTSERIAL001"] .sat-tag:has-text("ยังไม่ได้ต่อ")')) && !(await page.$('.satw[data-serial="WIFISERIAL001"] .sat-tag:has-text("ยังไม่ได้ต่อ")')), "USB page: a device not in the wireless system shows the notice");
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=wifi]").click());
await page.waitForFunction(() => document.querySelectorAll("#wfList .wfdev:not(.off)").length >= 1, null, { timeout: 30000 });
await page.evaluate(() => document.querySelector('button[data-act=wifiWhere]').click());
await page.waitForFunction(() => document.querySelector("#wfLog").textContent.includes("AA:BB:CC:00:00:07"), null, { timeout: 8000 });
ok(true, "'where are they' reads the access point of the connected devices");
{
  // Flash Kit from the Wi-Fi page: only the ticked device, over Wi-Fi
  await page.evaluate(() => { const b = new Uint8Array(600000); b[0] = 0x50; b[1] = 0x4b; window.fetch0 = window.fetch; window.fetch = async () => new Response(new Blob([b])); });
  await page.click("#wfSelMode");
  await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
  ok(await page.isVisible('#wfDetail button:has-text("ลง Flash Kit")'), "the device card has the Flash Kit button");
  await page.click("#wfDetail .wfx2");
  await page.evaluate(() => document.querySelector('button[data-act=wifiNone]').click());
  await page.evaluate(() => document.querySelector('button[data-act=wifiFlash]').click());
  ok((await page.textContent("#wfMsg")).includes("เลือก"), "Flash Kit with nothing ticked: asks to pick a device first");
  await page.click("#wfSelMode"); await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
  await page.click('#wfDock button[data-act=wifiFlash]'); await page.waitForSelector("#dlg:not([hidden])");
  const ask = await page.textContent("#dlgText");
  ok(ask.includes("1 เครื่อง") && ask.includes("ผ่าน Wi-Fi"), "Flash Kit over Wi-Fi: asks about the ticked device and warns that the app closes");
  await page.click('.choice-list button:has-text("จากลิงก์")');
  await page.waitForFunction((n) => /ติดตั้ง FlashKit\.apk (สำเร็จ|ล้มเหลว)/.test(document.getElementById("wfLog").textContent), null, { timeout: 20000 }).catch(() => {});
  await idle();
  ok((await page.textContent("#wfLog")).includes("ติดตั้ง FlashKit.apk สำเร็จ"), "Flash Kit installed on the ticked Wi-Fi device");
  await page.evaluate(() => { window.fetch = window.fetch0; document.querySelector('button[data-act=wifiNone]').click(); });
}
{
  // a picture from the computer becomes the wallpaper of the ticked devices, over Wi-Fi
  const pic = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = 2160; c.height = 3840; const v = g.createLinearGradient(0, 0, 2160, 3840); v.addColorStop(0, "#ffd400"); v.addColorStop(1, "#111"); g.fillStyle = v; g.fillRect(0, 0, 2160, 3840); return c.toDataURL("image/png").split(",")[1]; }), "base64");
  const give = async (press, buffer = pic) => { const w = page.waitForEvent("filechooser"); await press(); await (await w).setFiles({ name: "IMG_0001.png", mimeType: "image/png", buffer }); };
  const dock = () => page.click("#wfDock button[data-act=wifiWall]"), msg = () => page.textContent("#wfMsg"), says = (t) => page.waitForFunction((t) => document.getElementById("wfMsg").textContent.includes(t), t, { timeout: 45000 }).then(() => true, () => false);
  const sets = () => { try { return readFileSync(join(ROOT, "wall-done"), "utf8").split("\n").filter((l) => /^WIFI/.test(l)).join(); } catch (e) { return ""; } }, opened = () => readFileSync(join(ROOT, "calls.log"), "utf8").split("CROP_AND_SET_WALLPAPER").length;
  const clear = () => { for (let i = errors.length - 1; i >= 0; i--) if (/ยังไม่รู้จักหน้าตั้งภาพ|ยังไม่เปลี่ยน|ไม่ให้ส่งไฟล์|บริษัทไม่ให้/.test(errors[i])) errors.splice(i, 1); };
  await page.waitForFunction(() => document.querySelector('#wfList .wfdev[data-serial="WIFISERIAL002"]:not(.off)'), null, { timeout: 30000 });
  await page.evaluate(() => document.querySelector("button[data-act=wifiWall]").click());
  ok((await msg()).includes("เลือก"), "wallpaper with nothing ticked: asks to pick a device first");
  await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
  await give(dock, Buffer.from("not a picture")); ok(await says("เปิดรูปนี้ไม่ได้") && await page.isHidden("#dlg"), "a file that is no picture is refused before anything is sent");
  const n0 = opened(); await give(dock); await page.waitForSelector("#dlg:not([hidden])");
  ok(await page.$eval("#dlgList .wallpv", (i) => i.decode().then(() => i.naturalWidth + "x" + i.naturalHeight)) === "720x1440" && (await page.textContent("#dlgText")).includes("ผ่าน Wi-Fi"), "shows the picture the way it will look, cut to the device's screen");
  if (process.env.SHOT) {      // sharp, for the owner
    const cdp = await page.context().newCDPSession(page), snap = async (sel, f) => { const b = await page.locator(sel).boundingBox(); writeFileSync(process.env.SHOT + f, Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", clip: { ...b, scale: 2 } })).data, "base64")); };
    await snap(".dlgbox", "-wall.png"); await page.evaluate(() => { document.getElementById("dlg").style.visibility = "hidden"; }); await snap("#wfDock", "-walldock.png"); await page.evaluate(() => { document.getElementById("dlg").style.visibility = ""; });
  }
  await page.click("#dlgNo"); await idle(); ok(opened() === n0 && !(await page.$("#dlgList img")), "cancelled: nothing is sent");
  await give(dock); await accept();
  ok(await says("ตั้งภาพหน้าจอแล้ว 1/1 เครื่อง ✓") && sets() === "WIFISERIAL001", "set by itself on the ticked device: " + await msg()); await idle();
  const sent = readdirSync(join(SD, "Pictures")).filter((f) => f.startsWith("k3s-wallpaper")).sort().pop(), head = readFileSync(join(SD, "Pictures", sent)).subarray(0, 3).toString("hex");
  ok(sent.endsWith(".jpg") && head === "ffd8ff", "it goes as a real JPEG");
  ok(existsSync(join(ROOT, "awake-WIFISERIAL001")), "the screen is woken first");
  // the wallpaper screen closed, but the device still has the old one
  writeFileSync(join(ROOT, "wall-stuck"), ""); await give(dock); await accept(); ok(await says("แต่ภาพยังไม่เปลี่ยน"), "the screen closed without a new wallpaper: not called done"); await idle(); rmSync(join(ROOT, "wall-stuck"));
  // two devices, one with a screen the page does not know: that one is told, and gets its screen back
  await page.click('#wfList .wfdev[data-serial="WIFISERIAL002"]'); await give(dock); await page.waitForSelector("#dlg:not([hidden])"); ok((await page.textContent("#dlgText")).includes("2 เครื่อง"), "asks about both ticked devices"); await page.click("#dlgOk");
  ok(await says("ตั้งภาพหน้าจอแล้ว 1/2 เครื่อง") && (await msg()).includes("ยังไม่รู้จักหน้าตั้งภาพ") && !sets().includes("WIFISERIAL002"), "one done, the unknown one is named with the reason: " + await msg()); await idle();
  ok(!existsSync(join(ROOT, "w-WIFISERIAL002")), "the unknown screen is closed again, the device is not left on it");
  await page.evaluate(() => document.querySelector('button[data-act=wifiNone]').click());
  // inside the iLauncher that refuses files: said at once, nothing opened; from the card of one device
  writeFileSync(join(ROOT, "il-WIFISERIAL001"), "home"); const n1 = opened();
  await page.click("#wfSelMode"); await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]'); await give(() => page.click('#wfDetail button:has-text("ตั้งภาพหน้าจอ")')); await accept();
  ok(await says("ต้องกด 🚪 ออก ก่อน") && opened() === n1, "company rule against files: told, not worked around"); await idle(); rmSync(join(ROOT, "il-WIFISERIAL001"));
  // Android 10 and later: straight to the wallpaper service, also inside that iLauncher, and nothing opens on the device
  writeFileSync(join(ROOT, "il-WIFISERIAL001"), "home"); writeFileSync(join(ROOT, "wq-WIFISERIAL001"), "SET"); const card = () => give(() => page.click('#wfDetail button:has-text("ตั้งภาพหน้าจอ")')), n2 = opened();
  await card(); await accept(); ok(await says("ตั้งภาพหน้าจอแล้ว 1/1 เครื่อง ✓") && opened() === n2 && readFileSync(join(ROOT, "wall-quiet"), "utf8").includes("WIFISERIAL001"), "wireless, Android 10 and later: set without a screen"); await idle();
  writeFileSync(join(ROOT, "wq-WIFISERIAL001"), "DENIED"); await card(); await accept(); ok(await says("บริษัทไม่ให้เปลี่ยนภาพ") && opened() === n2, "forbidden by the company: told, not tried another way"); await idle();
  rmSync(join(ROOT, "wq-WIFISERIAL001")); rmSync(join(ROOT, "il-WIFISERIAL001"));
  await page.evaluate(() => { document.getElementById("help").hidden = true; }); await page.click("#wfDetail .wfx2"); await page.click("#wfSelMode"); clear();
}
{
  // the power button on the Wi-Fi page, on the ticked device
  await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
  await page.click('#wfDock button[data-act=wifiPwrAlarm]'); await page.waitForSelector("#pwrOn"); ok(await page.isChecked('.battrows [data-s="WIFISERIAL001"]'), "alarm on the power button: its box opens over Wi-Fi with the ticked device");
  await page.evaluate(() => { window.__listen = (s, c, on, end) => { window.__pl = on; on("PWR ON 1 0 0 100"); on("LIVE"); return { stop() {} }; }; }); await page.click("#pwrOff"); await page.waitForFunction(() => window.__pl); await idle();
  { const card = '#wfList .wfdev[data-serial="WIFISERIAL001"]'; await page.evaluate(() => window.__pl("1767000000 P")); await page.waitForSelector(card + ".pwr .pwrx button");
    ok((await page.$$eval(card + " .pwrx button", (l) => l.map((b) => b.textContent).join())) === "หยุดเสียง,เบาลง" && await page.evaluate((c) => getComputedStyle(document.querySelector(c)).animationName, card) === "pwrblink", "somebody holds the power button: the card blinks, with stop and softer");
    if (process.env.SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOT + "-pwr-card.png" }); }
    const inCard = await page.evaluate((c) => { const r = document.querySelector(c).getBoundingClientRect(); return [...document.querySelectorAll(c + " .pwrx button")].every((b) => { const x = b.getBoundingClientRect(); return x.width > 30 && x.left >= r.left && x.right <= r.right + 1 && x.top >= r.top && x.bottom <= r.bottom + 1 && b.contains(document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2)); }); }, card); ok(inCard, "both buttons are inside the card and can be pressed");
    await page.click(card + ' .pwrx button:has-text("หยุดเสียง")'); await page.waitForSelector(card + ' .pwrx button:has-text("รับทราบ")'); ok(/เสียงหยุดไปแล้ว/.test(await page.textContent("#wfMsg")) && await page.isVisible("#wfDock"), "nothing sounds any more: says so, and the press does not count as a click on the card");
    await page.click(card + ' .pwrx button:has-text("รับทราบ")'); ok(await page.$(card + ".pwr") === null, "seen: the card is as before"); await page.evaluate(() => { delete window.__listen; }); }
  writeFileSync(join(ROOT, "settings-WIFISERIAL001"), "global power_button_long_press 0\nglobal idata_pwr_prev none\n", { flag: "a" });
  await page.click('#wfDock button[data-act=wifiPwrAllow]'); await idle();
  ok((await page.textContent("#wfLog")).includes("เปิดเมนูปุ่มพาวเวอร์คืนแล้ว"), "power menu back over Wi-Fi");
  await page.evaluate(() => document.querySelector('button[data-act=wifiNone]').click());
}
await page.evaluate(() => { document.querySelector('button[data-act=wifiAll]').click(); document.querySelector('button[data-act=wifiAwakeOn]').click(); });
await page.waitForFunction(() => window.__awake === 1, null, { timeout: 5000 });
await page.evaluate(() => document.querySelector('button[data-act=wifiAwakeOff]').click());
await page.waitForFunction(() => window.__awake === 0, null, { timeout: 5000 });
ok(true, "keep-awake on and off reach the connected devices");
// a device that was never on a cable is not locked over Wi-Fi; after one plug it is
await page.evaluate(() => { document.querySelector('button[data-act=wifiAll]').click(); document.querySelector('button[data-act=wifiLock]').click(); });
await page.waitForFunction(() => document.getElementById("log").textContent.includes("ยังไม่เคยเสียบสาย"), null, { timeout: 8000 });
ok(await page.isHidden("#dlg"), "never cabled: locking over Wi-Fi is refused, nothing is asked or sent");
await page.evaluate(() => { const r = JSON.parse(localStorage.getItem("k3s-tool:registry")); r.WIFISERIAL001.usbAt = Date.now(); localStorage.setItem("k3s-tool:registry", JSON.stringify(r)); document.querySelector('button[data-act=wifiNone]').click(); });
await page.click('#wfList .wfdev[data-serial="WIFISERIAL001"]');
await page.evaluate(() => document.querySelector('button[data-act=wifiLock]').click());
await page.waitForSelector("#dlg:not([hidden])", { timeout: 8000 });
ok((await page.textContent("#dlgText")).includes("ล็อกออกงาน"), "cabled once: locking over Wi-Fi is offered");
await page.click("#dlgNo");
await page.evaluate(() => document.querySelector('button[data-act=wifiNone]').click());
ok((await page.$$("#wfList .wfdev .wfbd span.s")).length >= 1 && (await page.$$("#wfList .wfdev .wfb.map")).length >= 1, "each Wi-Fi device row shows S/T/F counts and a map pin");
await click("wifiViewAll");
await page.click("#wfChips button:has-text('ทั้งหมด')");
ok((await page.$$("#wfTb .wfpin")).length >= 1 && (await page.textContent("#wfTb")).includes("AA:BB:CC:00:00:07"), "all-devices view shows the last known place with a map pin");
await click("wifiViewLive");

console.log("Wireless with the hub's shared key: straight to the devices, added only from the Wi-Fi page");
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=tools]").click());
await page.waitForSelector("#dlg:not([hidden])"); await page.click("#dlgOk"); await page.waitForTimeout(500);
const stopped0 = await page.evaluate(() => { window.__hub = { mon: true, key: false }; window.__wopen = {}; window.__direct = { "10.0.0.9:5555": "HELD:TESTSERIAL001" }; return window.__stopped || 0; });
await page.evaluate(() => [...document.querySelectorAll('.satw[data-serial="TESTSERIAL001"] .sat-tag.warn')].find((b) => b.textContent.includes("ยังไม่ได้ต่อ")).click());
await page.waitForFunction(() => !!document.querySelector("#wfAdd .wfac.ok"), null, { timeout: 25000 });
ok(await page.evaluate(() => window.__forced) && /มีคอม 10\.0\.0\.77 จับอยู่/.test(await page.textContent("#log")), "adding a device another computer holds: says who, restarts the port, goes on by itself");
ok(/ตั้งไม่ให้ Wi-Fi หลับตอนจอดับ/.test(await page.textContent("#log")), "adding: Wi-Fi is told not to sleep, and the log says what it was");
{ const why = await page.$eval("#wfAdd .wfac.ok .wfab", (x) => [x.className, x.textContent].join("|")).catch(() => ""); ok(/^wfab bad\|ดับครั้งล่าสุด.*น่าจะถอดแบตหรือไฟขาด.*เปิดกลับมา \d/.test(why), "the card of a device being added says why it was off the last time, and since when it is on: " + why); }
ok(!(await page.textContent("#wfAdd")).includes("null"), "no stray \"null\" text while adding");
ok((await page.evaluate(() => window.__wport)) >= 1 && (await page.evaluate(() => window.__hub.given)) >= 1, "add: opens the port, tries it for real, then says the cable may be pulled; the bridge got the key");
await page.waitForSelector('#wfList .wfdev[data-serial="TESTSERIAL001"]', { timeout: 15000 });
// still on the cable and added before: opening "add a device" again, or picking it, must not sit at step 1
const again = async (go) => { await go(); return page.waitForFunction(() => /TESTSERIAL001|IAL001/.test(document.querySelector("#wfAdd").textContent) && !!document.querySelector("#wfAdd .wfac.ok"), null, { timeout: 12000 }).then(() => true, () => false); };
await page.evaluate(() => { window.__direct["10.0.0.9:5555"] = "TESTSERIAL001"; [...document.querySelectorAll("#wfAdd button")].find((b) => b.textContent === "ปิด").click(); });
const n0 = await page.evaluate(() => window.__wport);
await again(() => page.click("#wfAddBtn"));
ok((await page.evaluate(() => window.__wport)) > n0, "a device added before and still on the cable is taken again");
await page.waitForTimeout(1500); const n1 = await page.evaluate(() => window.__wport);
await page.evaluate(() => { window.__pick = "TESTSERIAL001"; [...document.querySelectorAll("#wfAdd button")].find((b) => b.textContent === "เลือกเครื่อง").click(); }); await page.waitForTimeout(2500);
ok((await page.evaluate(() => window.__wport)) > n1, "picking a device that is on the cable already goes on with it");
// the cable goes dead without a word, and a device in safe mode: it says so instead of standing at step 2 for ever
{ const addAgain = (f) => page.evaluate(f).then(() => page.evaluate(() => { [...document.querySelectorAll("#wfAdd button")].find((b) => b.textContent === "ปิด").click(); document.querySelector("#wfAddBtn").click(); }));
  const says = (t, ms) => page.waitForFunction((t) => document.querySelector("#wfAdd").textContent.includes(t), t, { timeout: ms }).then(() => true, () => false);
  await addAgain(() => { window.__noIp = 1; window.__ssid = "HubNet5G"; }); ok(await says("เกาะ Wi-Fi HubNet5G แล้วแต่ยังไม่ได้ IP", 5000) && await says("ลงทะเบียน MAC นี้แล้วหรือยัง: ", 1000), "adding: on the Wi-Fi without an address says so, with the MAC for IT");
  await addAgain(() => { window.__noIp = 0; window.__direct["10.0.0.9:5555"] = ""; }); ok(await says("ไปไม่ถึงเครื่อง (10.0.0.9) · ใช้ MAC สุ่ม DA:00:00:00:00:01", 20000), "adding: a device that is not reached: the made-up MAC is named");
  await page.evaluate(() => { window.__ssid = ""; window.__direct["10.0.0.9:5555"] = "TESTSERIAL001"; });
  await addAgain(() => { window.__safe = 1; }); { const t0 = Date.now(), y = await says("Safe mode", 15000); ok(y, "adding: a device in safe mode is to be restarted first (" + (Date.now() - t0) + " ms)" + (y ? "" : " " + await page.textContent("#wfAdd") + (await page.textContent("#wfLog")).slice(0, 900))); }
  await addAgain(() => { window.__safe = 0; window.__noAnswer = 1; }); ok(await says("เครื่องไม่ตอบทางสาย", 14000), "adding: no answer over the cable ends after 10 s and says what to do");
  await addAgain(() => { window.__noAnswer = 0; }); ok(await says("✓ ถอดสายได้", 12000), "and it goes on once the device answers");
  // a 95W: everything is answered at once, only the long Wi-Fi report never comes. That is no dead cable: added without it, and the log says what was left out
  await addAgain(() => { window.__slowWifi = 1; }); ok(await says("กำลังเช็ก Wi-Fi", 3000) && await says("✓ ถอดสายได้", 14000) && /อ่านชื่อ Wi-Fi ช้าเกิน 6 วิ · ข้ามไปก่อน/.test(await page.textContent("#log")), "adding: a device slow with its Wi-Fi report (95W) is added all the same");
  await page.evaluate(() => { window.__slowWifi = 0; });
  ok(await page.waitForFunction(() => document.querySelectorAll("#wfAdd .wfac").length >= 2, null, { timeout: 5000 }).then(() => true, () => false), "two devices on the cable: each has its own card");
  // a device this browser knows but that was never allowed, plugged in while adding: asked here, in the box, without "choose device"
  const card = () => page.textContent("#wfAdd"), asks0 = await page.evaluate(() => { window.__opens = 0; window.__authDelay = 3000; window.__direct["10.0.0.9:5555"] = "FAKECABLE1"; window.__known = ["FAKECABLE1"]; navigator.usb.dispatchEvent(new Event("connect")); return 1; });
  ok(asks0 && await says("รอกด Allow ที่เครื่อง", 6000) && (await card()).includes("ยกเลิกการรอ"), "plugged in while adding: the box on the Wi-Fi page asks for Allow and has a way to stop waiting");
  await page.evaluate(() => { window.__pick = "FAKECABLE1"; [...document.querySelectorAll("#wfAdd button")].find((b) => b.textContent === "เลือกเครื่อง").click(); });
  ok(await page.waitForFunction(() => !!document.querySelector('#wfAdd .wfac.ok[data-serial="FAKECABLE1"]'), null, { timeout: 25000 }).then(() => true, () => false) && !(await card()).includes("รอกด Allow"), "allowed: works by cable and wireless, the waiting line is gone");
  ok((await page.evaluate(() => window.__opens)) === 1, "choosing it meanwhile does not open the same cable twice (" + await page.evaluate(() => window.__opens) + ")");
  // three more at the same moment: one works, one has no Wi-Fi address that answers, one waits for Allow that is called off. No card takes over another's words
  writeFileSync(join(ROOT, "boot-FAKECABLE2"), "shutdown,userrequested\n"); writeFileSync(join(ROOT, "boot-FAKECABLE3"), "reboot,userrequested\n");
  await page.evaluate(() => { window.__authDelay = 0; window.__ips = { FAKECABLE2: "10.0.0.42", FAKECABLE3: "10.0.0.43" }; window.__direct["10.0.0.42:5555"] = "FAKECABLE2"; window.__known = ["FAKECABLE1", "FAKECABLE2", "FAKECABLE3"]; navigator.usb.dispatchEvent(new Event("connect")); });
  const kinds = (o, ms) => page.waitForFunction((o) => Object.entries(o).every(([s, k]) => { const c = document.querySelector(`#wfAdd .wfac[data-serial="${s}"]`); return k ? c && c.classList.contains(k) : !c; }), o, { timeout: ms }).then(() => true, () => false);
  ok(await kinds({ FAKECABLE2: "ok", FAKECABLE3: "now" }, 15000), "several at once: one is done while the other still says do not pull");
  ok(await kinds({ FAKECABLE2: "ok", FAKECABLE3: "bad" }, 30000) && /ไปไม่ถึงเครื่อง \(10\.0\.0\.43\)/.test(await page.textContent('#wfAdd .wfac[data-serial="FAKECABLE3"]')) && !/ไปไม่ถึง/.test(await page.textContent('#wfAdd .wfac[data-serial="FAKECABLE2"]')) && (await page.textContent("#wfAdd .wfasum")).includes("ต้องแก้ " + (await page.$$("#wfAdd .wfac.bad")).length), "several at once: the one that fails says why on its own card, and is counted");
  { const why = (s) => page.$eval(`#wfAdd .wfac[data-serial="${s}"] .wfab`, (x) => x.className + "|" + x.querySelector("b").textContent).catch(() => ""), a = [await why("FAKECABLE1"), await why("FAKECABLE2"), await why("FAKECABLE3")].join(" / "); ok(a === "wfab bad|ไม่มีบันทึกการปิด · น่าจะถอดแบตหรือไฟขาด / wfab warn|มีคนกดปิดเครื่อง / wfab re|มีคนกดรีสตาร์ต", "several at once: each card has its own reason in its own colour, the one that failed too: " + a); }
  if (process.env.SHOT) { await page.locator("#wfAdd").screenshot({ path: process.env.SHOT + "/add.png" }); }
  await page.evaluate(() => { window.__authDelay = 9000; window.__known.push("FAKECABLE4"); navigator.usb.dispatchEvent(new Event("connect")); });
  await page.waitForSelector('#wfAdd .wfac[data-serial="FAKECABLE4"] button', { timeout: 8000 }); await page.click('#wfAdd .wfac[data-serial="FAKECABLE4"] button');
  ok(await kinds({ FAKECABLE4: "", FAKECABLE2: "ok", FAKECABLE3: "bad" }, 5000), "waiting for Allow is called off for that device only");
  await page.evaluate(() => { window.__known = ["FAKECABLE1", "FAKECABLE3"]; const e = new Event("disconnect"); e.device = { serialNumber: "FAKECABLE2" }; navigator.usb.dispatchEvent(e); });
  ok(await kinds({ FAKECABLE2: "", FAKECABLE1: "ok", FAKECABLE3: "bad" }, 6000) && /ถอดสายแล้ว \d+ เครื่อง: .*CABLE2/.test(await card()), "cable pulled after it was done: its card goes, the name moves to the list below"); ok((await card()).includes("CABLE2 (กดปิด)"), "with the reason in a few words");
  if (process.env.SHOT) { await page.locator("#wfAdd").screenshot({ path: process.env.SHOT + "/add2.png" }); }
  await page.evaluate(() => { const e = new Event("disconnect"); e.device = { serialNumber: "FAKECABLE3" }; navigator.usb.dispatchEvent(e); window.__ips = {}; delete window.__direct["10.0.0.42:5555"]; });
  // nothing chosen in the browser's window: said here too
  await page.evaluate(() => { window.__authDelay = 0; window.__known = []; window.__pick = "none"; [...document.querySelectorAll("#wfAdd button")].find((b) => b.textContent === "เลือกเครื่อง").click(); });
  ok(await says("ยังไม่ได้เลือกเครื่อง", 5000), "nothing chosen: the box says what to check");
  for (let i = errors.length - 1; i >= 0; i--) if (errors[i].includes("NO_DEVICE_SELECTED")) errors.splice(i, 1);
  await page.evaluate(() => { window.__direct["10.0.0.9:5555"] = "TESTSERIAL001"; window.__devs([]); const k = "k3s-tool:registry", r = JSON.parse(localStorage[k]); delete r.FAKECABLE1; delete r.FAKECABLE2; delete r.FAKECABLE3; localStorage[k] = JSON.stringify(r); document.getElementById("help").hidden = true; }); }
ok(!!(await page.$('#wfList .wfdev[data-serial="TESTSERIAL001"] .wfnew')) && !!(await page.$('#wfList .wfdev[data-serial="TESTSERIAL001"] .wfb.cable')), "still on the cable: stays on the Wi-Fi page, marked NEW and with the cable sign");
const zapNow = () => page.evaluate(() => { const c = document.querySelector('#wfList .wfdev[data-serial="TESTSERIAL001"]'); return [!!c && c.classList.contains("zap"), document.querySelectorAll('#wfNet path.zl.bolt[data-s="TESTSERIAL001"]').length].join(); });
ok((await zapNow()) === "true,1", "on the cable: a yellow line runs to it (" + (await zapNow()) + ")");
// the pretend cable device was taken away just above: on a busy computer the page needs a moment to drop its tile
await page.waitForFunction(() => (document.querySelector("#wfList .wfdev") || { dataset: {} }).dataset.serial === "TESTSERIAL001", null, { timeout: 10000 }).catch(() => {});
ok((await page.getAttribute("#wfList .wfdev", "data-serial")) === "TESTSERIAL001", "new devices come first (" + (await page.$$eval("#wfList .wfdev", (l) => l.map((x) => x.dataset.serial).join())) + ")");
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=tools]").click());
await page.waitForTimeout(700);
ok((await page.evaluate(() => window.__stopped || 0)) === stopped0, "leaving the page: nothing to let go, adb is not touched");
ok(!!(await page.$('.satw[data-serial="TESTSERIAL001"]')) && !(await page.$('.satw[data-serial="TESTSERIAL001"] .sat-tag:has-text("ยังไม่ได้ต่อ")')), "cable page: the device works as before and the notice is gone");
// "search" makes the page look at once instead of at its next 6 s round (pressed again in case a round was just running)
const look = async () => { for (let i = 0; i < 3; i++) { await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("ค้นหาเครื่อง")).click()); await page.waitForTimeout(500); } };
// one device that hangs while connecting must not keep another from coming back
await page.evaluate(() => {
  window.__hub.fast = true; window.__direct["10.0.0.21:5555"] = "HANG"; window.__direct["10.0.0.23:5555"] = "WIFISERIAL002";
  const k = Object.keys(localStorage).find((x) => { try { return JSON.parse(localStorage[x]).TESTSERIAL001; } catch (e) { return false; } }), r = JSON.parse(localStorage[k]);
  r.WHANG1 = { serial: "WHANG1", model: "K3S", wifiAddr: "10.0.0.21:5555", wifiAddrAt: Date.now() }; r.WIFISERIAL002 = { ...(r.WIFISERIAL002 || {}), serial: "WIFISERIAL002", model: "K3S", wifiAddr: "", wifiAddrAt: 1 }; localStorage[k] = JSON.stringify(r);
  document.querySelector("#modeSw button[data-mode=wifi]").click();
});
await page.waitForTimeout(7000);
await page.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => { try { return JSON.parse(localStorage[x]).TESTSERIAL001; } catch (e) { return false; } }), r = JSON.parse(localStorage[k]);
  r.WIFISERIAL002 = { ...r.WIFISERIAL002, wifiAddr: "10.0.0.23:5555", wifiAddrAt: Date.now() }; localStorage[k] = JSON.stringify(r);
});
ok(!!(await page.waitForSelector('#wfList .wfdev[data-serial="WIFISERIAL002"]:not(.off)', { timeout: 15000 }).catch(() => null)), "a device that hangs while connecting does not keep the others away");
// just opened: a device that is still being called is "connecting", not "dropped"
await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องทั้งหมด")).click());
{ const row = await page.waitForFunction(() => { const x = [...document.querySelectorAll("#wfTb tr")].find((q) => q.textContent.includes("WHANG1")); return x && x.className.trim() + "|" + x.querySelector(".wst").textContent; }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => "");
  ok(row === "found|กำลังต่อ ..." || row === "lost|เคยต่อ · ตอนนี้ต่อไม่ได้", "a device still being called: connecting, or not reached once that was tried: " + row);
  await page.evaluate(() => window.__fresh("WHANG1"));
  ok(await page.evaluate(() => [...document.querySelectorAll("#wfTb tr")].find((q) => q.textContent.includes("WHANG1")).querySelector(".wst").textContent) === "กำลังต่อ ...", "the page was opened a moment ago: connecting, never dropped"); }
await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องที่ใช้งาน")).click());
// the program does not answer in time (busy line): nothing changes, and it is not called the old one
await page.evaluate(() => { window.__hub0 = window.__hub; window.__hub = "late"; }); await look();
ok(await page.isHidden("#wfOldBridge"), "a late answer from the program is not taken for the old program");
// the program is closed or fails to answer: this computer had the new one, so adb must not start calling the devices (they would ask "Allow")
await page.evaluate(() => { window.__hub = null; window.__connected = ""; }); await look();
ok(await page.isHidden("#wfOldBridge") && !(await page.evaluate(() => window.__connected)), "the new program stops answering: never back to adb");
await page.evaluate(() => { window.__hub = { ...window.__hub0, fast: false }; }); await look();
ok(await page.isVisible("#wfUpd") && await page.isHidden("#wfOldBridge"), "a program that can leave a device taken: the page asks to install it again");
// the cable is pulled while the device does not answer over Wi-Fi yet: the log says why, and it is tried again soon (not after 30 s)
await page.evaluate(() => { delete window.__direct["10.0.0.9:5555"]; const e = new Event("disconnect"); e.device = { serialNumber: "TESTSERIAL001" }; navigator.usb.dispatchEvent(e); });
ok(await page.waitForFunction(() => /ต่อไร้สายยังไม่ได้ · โหมดไร้สายที่เครื่องปิดอยู่/.test(document.querySelector("#log").textContent), null, { timeout: 20000 }).then(() => true, () => false), "cable pulled, no answer over Wi-Fi: the reason is in the log");      // an old program calls one device at a time: a silent one holds the line for 12 s
// the list says why, and "try now" answers at once
await page.evaluate(() => { [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องทั้งหมด")).click(); });
await page.waitForFunction(() => [...document.querySelectorAll("#wfTb tr")].some((r) => r.textContent.includes("TESTSERIAL001") && /โหมดไร้สายปิดอยู่.*ถอดแบต/.test(r.textContent) && r.classList.contains("cable") && r.querySelector(".wftry")), null, { timeout: 8000 }).catch(() => {});
await page.evaluate(() => { const r = [...document.querySelectorAll("#wfTb tr")].find((x) => x.textContent.includes("TESTSERIAL001")); r && r.querySelector(".wftry") && r.querySelector(".wftry").click(); });
ok(await page.waitForFunction(() => /ยังต่อไม่ได้ · โหมดไร้สายที่เครื่องปิดอยู่/.test(document.querySelector("#wfMsg").textContent), null, { timeout: 14000 }).then(() => true, () => false), "the list says why a device is lost, and try now gives the answer");
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-try.png" });
{ // its Wi-Fi sleeps afterwards (no answer for 6 s): the port is still closed, so the list still asks for the cable
  const tryIt = async (v) => { await page.evaluate((v) => { window.__direct["10.0.0.9:5555"] = v; const r = [...document.querySelectorAll("#wfTb tr")].find((x) => x.textContent.includes("TESTSERIAL001")); document.querySelector("#wfMsg").textContent = ""; r.querySelector(".wftry").click(); }, v);
      await page.waitForFunction(() => /ยังต่อไม่ได้/.test(document.querySelector("#wfMsg").textContent), null, { timeout: 14000 }).catch(() => {}); await page.waitForTimeout(700);
      return page.evaluate(() => { const r = [...document.querySelectorAll("#wfTb tr")].find((x) => x.textContent.includes("TESTSERIAL001")); return r.className.trim() + "|" + r.querySelector(".wst").textContent + "|" + (r.querySelector(".wst + .sub") || {}).textContent; }); };
  const s1 = await tryIt("MS:6010"); ok(s1.startsWith("cable|ต้องเสียบสายใหม่ · โหมดไร้สายปิดอยู่|"), "restarted, then asleep: still needs the cable: " + s1);
  // never said no, just no answer: off, no battery or no Wi-Fi. Nobody is sent to it with a cable
  await page.evaluate(() => window.__fresh("TESTSERIAL001")); const s2 = await tryIt("MS:6010"); ok(s2 === "lost|เคยต่อ · ตอนนี้ต่อไม่ได้|ติดต่อไม่ได้เลย · เครื่องปิดอยู่ แบตหมด หรือ Wi-Fi หลุด", "no answer at all: the list says off, no battery or no Wi-Fi: " + s2);
  await page.evaluate(() => { delete window.__direct["10.0.0.9:5555"]; }); }
// taken out of the list (asks first), and put back
const rowOf = (t, b) => page.waitForFunction(([t, b]) => { const r = [...document.querySelectorAll("#wfTb tr")].find((x) => x.textContent.includes("TESTSERIAL001")); return !!r && r.textContent.includes(t) && r.textContent.includes(b); }, [t, b], { timeout: 6000 }).then(() => true, () => false);
const outBtn = () => page.evaluate(() => [...document.querySelectorAll("#wfTb tr")].find((x) => x.textContent.includes("TESTSERIAL001")).querySelector(".wfout").click());
await outBtn(); await page.waitForSelector("#dlg:not([hidden])", { timeout: 5000 }); const outAsk = await page.textContent("#dlgText"); await page.click("#dlgOk");
ok(/ประวัติไม่ถูกลบ/.test(outAsk) && await rowOf("เอาออกแล้ว", "เอากลับ"), "a lost device can be taken out of the wireless list, after asking");
if (process.env.SHOT_OUT) await page.screenshot({ path: process.env.SHOT_OUT });
await outBtn(); ok(await page.waitForFunction(() => /กำลังต่อ|ต้องเสียบสายใหม่/.test(([...document.querySelectorAll("#wfTb tr")].find((x) => x.textContent.includes("TESTSERIAL001")) || document).querySelector(".wst").textContent), null, { timeout: 6000 }).then(() => true, () => false), "and put back with one press");
await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องที่ใช้งาน")).click());
await page.evaluate(() => { window.__direct["10.0.0.9:5555"] = "TESTSERIAL001"; });
ok(!!(await page.waitForSelector('#wfList .wfdev[data-serial="TESTSERIAL001"]:not(.off)', { timeout: 25000 }).catch(() => null)), "and it comes back by itself within seconds");
ok((await zapNow()) === "false,0", "cable out and Wi-Fi back: the usual line again (" + (await zapNow()) + ")");
// the link breaks for a moment: "being called again", not "lost", and it is back without anybody pressing
await page.evaluate(() => { [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องทั้งหมด")).click(); delete window.__direct["10.0.0.9:5555"]; window.__wdevs.TESTSERIAL001.close(); });
ok(await rowOf("กำลังต่อ ...", "ลองต่อเลย"), "a link that just broke says that it is being called again, not lost");
await page.evaluate(() => { window.__direct["10.0.0.9:5555"] = "TESTSERIAL001"; });
ok(await page.waitForFunction(() => [...document.querySelectorAll("#wfTb tr")].some((r) => r.textContent.includes("TESTSERIAL001") && r.textContent.includes("Wi-Fi ต่ออยู่")), null, { timeout: 14000 }).then(() => true, () => false), "and it is back within seconds");
await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องที่ใช้งาน")).click());
await page.waitForTimeout(500);
ok((await zapNow()) === "true,1" && (await page.textContent('#wfList .wfdev[data-serial="TESTSERIAL001"] .nm')).match(/กลับมา|NEW/), "back after a dropped link: the yellow line again (" + (await zapNow()) + ")");
await page.waitForTimeout(8500);
ok((await zapNow()) === "false,0", "and after a few seconds it is the usual line (" + (await zapNow()) + ")");
await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องทั้งหมด")).click());
// a device that answers late (screen off) is not cut by the page itself, however many rounds go by; one that never answers is
await page.evaluate(() => { const d = window.__wdevs.TESTSERIAL001, sh = d.sh.bind(d), now = Date.now.bind(Date); window.__asked = 0; window.__late = []; window.__skip = 0; Date.now = () => now() + window.__skip;
  d.sh = (c) => (/grep -m1 mWakefulness/.test(c) ? (window.__asked++, new Promise((r) => window.__late.push(() => sh(c).then(r)))) : sh(c)); });
await page.waitForTimeout(2500); await page.waitForFunction(() => window.__wdevs.TESTSERIAL001._ask, null, { timeout: 9000 });      // (connecting asks once by itself)
await page.evaluate(() => { window.__n = window.__asked; window.__skip = 60000; window.__direct["10.0.0.9:5555"] = "HANG"; }); await page.waitForTimeout(9000);
ok(await page.evaluate(() => window.__asked === window.__n && !window.__wdevs.TESTSERIAL001.closed), "no answer for a minute: still connected, and not asked again and again");
await page.evaluate(() => window.__late.splice(0).forEach((f) => f())); await page.waitForFunction(() => window.__asked > window.__n, null, { timeout: 9000 });
await page.evaluate(() => { window.__skip = 60000 + 95000; });
ok(await page.waitForFunction(() => window.__wdevs.TESTSERIAL001.closed || /ไม่ตอบสนอง ตัดการเชื่อมต่อเก่าแล้ว/.test(document.querySelector("#log").textContent), null, { timeout: 9000 }).then(() => true, () => false), "after a minute and a half without any answer the page lets go and calls it again");
// silent, but a second call is answered: only that link hangs, so a new one is taken at once
await page.evaluate(() => { window.__direct["10.0.0.9:5555"] = "TESTSERIAL001"; window.__old = window.__wdevs.TESTSERIAL001; });
await page.waitForFunction(() => window.__wdevs.TESTSERIAL001 !== window.__old && !window.__wdevs.TESTSERIAL001.closed, null, { timeout: 25000 }).catch(() => {});
await page.waitForTimeout(3000);
await page.evaluate(() => { const d = window.__old = window.__wdevs.TESTSERIAL001, sh = d.sh.bind(d); d.sh = (c) => (/grep -m1 mWakefulness/.test(c) ? new Promise(() => {}) : sh(c)); });
await page.waitForFunction(() => window.__old._ask, null, { timeout: 9000 }).catch(() => {}); await page.evaluate(() => { window.__skip += 25000; });
ok(await page.waitForFunction(() => window.__old.closed && /สายเดิมค้าง · เครื่องยังอยู่/.test(document.querySelector("#log").textContent) && !window.__wdevs.TESTSERIAL001.closed && window.__wdevs.TESTSERIAL001 !== window.__old, null, { timeout: 15000 }).then(() => true, () => false), "only the link hangs: a new one is taken after 20 s, not after 90");
// back after a short break: nothing is read and counted again, and a sleeping device is asked seldom
await page.evaluate(() => { localStorage.setItem("k3s-tool:askGap", "[30000,120000]"); const real = window.__sh; window.__cmds = []; window.__sh = (s, c) => { if (s === "TESTSERIAL001") window.__cmds.push(c); return real(s, c); }; window.__old = window.__wdevs.TESTSERIAL001; window.__old.close(); });
await page.waitForFunction(() => window.__wdevs.TESTSERIAL001 !== window.__old && !window.__wdevs.TESTSERIAL001.closed, null, { timeout: 25000 }).catch(() => {});
await page.waitForTimeout(6000); const cmds = await page.evaluate(() => window.__cmds);
ok(cmds.length <= 2 && await page.evaluate(() => window.__wdevs.TESTSERIAL001 !== window.__old && !window.__wdevs.TESTSERIAL001.closed), "back after a break: not read and counted all over again (" + cmds.length + " questions)" + (cmds.length > 2 ? " " + cmds.join(" ¦ ").slice(0, 600) : ""));
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=tools]").click()); await page.waitForTimeout(500);
ok(await page.isHidden("#dlg"), "the new bridge keeps its devices: no warning on the way to the cable page" + (await page.isHidden("#dlg") ? "" : " " + await page.textContent("#dlgText")));

// one press: the log of the last days and every device in a file, without e-mail addresses or login names
await page.evaluate(() => { const l = document.querySelector("#modeSw button[data-mode=wifi]"); l.click(); }); await page.waitForTimeout(500);
if (!(await page.isHidden("#dlg"))) await page.click("#dlgOk");
{ const [f] = await Promise.all([page.waitForEvent("download"), page.click('#wifiApp button[data-act="logSave"]')]), t = readFileSync(await f.path(), "utf8");
  ok(/^idata-log-.*\.txt$/.test(f.suggestedFilename()) && t.includes("TESTSERIAL001") && t.includes("== Log 3 วันล่าสุด") && t.includes("== สาเหตุที่หลุดบนคอมนี้") && /# .*หลุด · คนตัด: เว็บ \(สายค้าง\)/.test(t) && /# .*กลับมา · หลุดไป \d+ วิ/.test(t) && /เทียบเครื่องที่ต่ออยู่กับเครื่องที่ต่อไม่ได้ ==\r\n.+ต่ออยู่ \d+ · ต่อไม่ได้ \d+/.test(t) && /MAC ที่ใช้ [0-9A-F:]{17}/.test(t) && /\d\d:\d\d:\d\d  \S/.test(t), "log file: every device, why links broke, and the log with date and time");
  const kept = () => page.evaluate(() => new Promise((r) => { const q = indexedDB.open("idata-tools", 1); q.onsuccess = () => { const g = q.result.transaction("kv").objectStore("kv").get("runLog"); g.onsuccess = () => { r((g.result || []).length); q.result.close(); }; }; }));
  ok((await kept()) > 5, "the log is kept on the computer, so closing the page does not lose it"); }

console.log("Wireless: a 95W is let go when idle, devices are asked in turns, the background is noted");
await page.evaluate(() => { localStorage.setItem("k3s-tool:askGap", "[0,0]"); window.__hub = { mon: true, key: true, fast: true, clear: true, calm: true, w95: true }; window.__direct = { "10.0.0.9:5555": "TESTSERIAL001" };
  const r = JSON.parse(localStorage.getItem("k3s-tool:registry")); r.TESTSERIAL001 = { ...r.TESTSERIAL001, wifiAddr: "10.0.0.9:5555", wifiAddrAt: Date.now() }; localStorage.setItem("k3s-tool:registry", JSON.stringify(r));
  document.querySelector("#modeSw button[data-mode=wifi]").click(); const e = new Event("disconnect"); e.device = { serialNumber: "TESTSERIAL001" }; navigator.usb.dispatchEvent(e); });
await page.waitForFunction(() => window.__wdevs && window.__wdevs.TESTSERIAL001 && !window.__wdevs.TESTSERIAL001.closed, null, { timeout: 40000 }).catch(() => {}); await page.waitForTimeout(3000);
ok(await page.isHidden("#wfUpd") && await page.evaluate(() => { const u = document.getElementById("setUpd"); return !u.hidden && !!u.closest("#setApp.owner-only") && u.textContent.includes("หลักหรือสำรองเหมือนเดิม"); }), "the main computer with last version's bridge: nothing on the wireless page, the update waits on the owner's settings page");
await page.evaluate(() => { window.__hub.quick = window.__hub.share = true; }); ok(await page.waitForFunction(() => document.getElementById("setUpd").hidden, null, { timeout: 12000 }).then(() => true, () => false), "updated: the note is gone");
await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องทั้งหมด")).click());
const row95 = (t) => page.waitForFunction((t) => [...document.querySelectorAll("#wfTb tr")].some((x) => x.textContent.includes("TESTSERIAL001") && x.textContent.includes(t)), t, { timeout: 6000 }).then(() => true, () => false);
// a 95W serves one computer at a time: with the main computer at work it is let go when idle, stays on the page, and any command calls it again
const mon1 = (o, d) => page.evaluate(([o, d]) => window.__setMon({ now: Date.now(), silent: false, jobs: [], ...o, devs: [{ s: "TESTSERIAL001", m: "95W Series", up: 1, st: "ok", at: Date.now(), t: Date.now(), ip: "10.0.0.9:5555", ...d }] }), [o, d]);
const rest1 = () => page.waitForFunction(() => window.__wdevs.TESTSERIAL001.resting, null, { timeout: 9000 }).then(() => true, () => false);
await page.evaluate(() => { localStorage.setItem("k3s-tool:restAfter", "1000"); window.__wdevs.TESTSERIAL001.info.model = "95W Series"; });
await page.waitForTimeout(6500); ok(await page.evaluate(() => !window.__wdevs.TESTSERIAL001.resting), "95W, no main computer: the page keeps the link");
await mon1({}, {}); ok(await rest1() && await row95("พักสายให้คอมหลัก", ""), "95W, main computer at work: let go when idle, still listed as ready");
await page.evaluate(() => window.__wdevs.TESTSERIAL001.sh("echo hi")); ok(await page.evaluate(() => window.__wakes === 1 && !window.__wdevs.TESTSERIAL001.closed), "a command calls it again by itself");
await page.evaluate(() => window.__wfPop("TESTSERIAL001")); ok(await rest1(), "let go as well while its card is open: another computer may need it");
await page.evaluate(() => window.__wfPop("")); await mon1({ silent: true }, {});
ok(await page.waitForFunction(() => !window.__wdevs.TESTSERIAL001.resting && !window.__wdevs.TESTSERIAL001.closed, null, { timeout: 9000 }).then(() => true, () => false), "the main computer went silent: the page takes the device back");
await mon1({}, {}); await rest1(); await page.evaluate(() => { window.__dir = window.__direct["10.0.0.9:5555"]; delete window.__direct["10.0.0.9:5555"]; const n = Date.now; window.__now = n; Date.now = () => n() + 200000; }); await mon1({}, { up: 0, st: "lost" });
ok(await page.waitForFunction(() => window.__wdevs.TESTSERIAL001.closed, null, { timeout: 9000 }).then(() => true, () => false), "the main computer lost it and the page does not reach it either: no longer shown as ready");
{ const lf = await page.evaluate(() => window.__logFile());
  ok(/# [^\n]*: เปิดเครื่องมาแล้ว \d+ ชม\. \d+ นาที · รุ่นระบบ [^\n]*ผู้ดูแลเครื่อง com\.mdm\.agent · ข้อห้ามแตะไฟล์ ไม่มี · ดับครั้งล่าสุด: [^\n]*\[[^\n]*cold,powerkey \| power_key\] · เปิดเครื่องครั้งก่อนๆ \d/.test(lf), "the log file says how long each device is on, who manages it and if files are off limits");
  ok(/== ตั้งค่าที่เกี่ยวกับการหลุด \(อ่านมา [1-9]/.test(lf) && /wifi_sleep_policy[:=]/.test(lf), "the log file sets the Wi-Fi / sleep settings of the devices side by side");
  ok(!lf.includes("passphrase") && !lf.includes("12345678") && !lf.includes("wifi_note"), "no password and no free text from the device's settings in the log file"); }
// not reached from here: "the main computer still sees it" only while that computer is really reporting
await page.evaluate(() => { const n = window.__now; Date.now = () => n() + 200000 + 95000; }); await mon1({}, {}); ok(await row95("เครื่องปกติ · หน้านี้กำลังต่อใหม่", ""), "lost here, seen by the main computer: says so");
await mon1({}, { up: 0, st: "lost", e: "ref" }); ok(await row95("ต้องเสียบสายใหม่", ""), "the main computer says the wireless port is closed: a cable is needed");
await mon1({ silent: true }, {}); ok(await row95("เคยต่อ · ตอนนี้ต่อไม่ได้", ""), "the main computer is off: its old report is not believed");
await page.evaluate(() => { window.__direct["10.0.0.9:5555"] = window.__dir; window.__setMon(null); [...document.querySelectorAll("#wfTb tr")].find((x) => x.textContent.includes("TESTSERIAL001")).querySelector(".wftry").click(); }); await page.waitForFunction(() => !window.__wdevs.TESTSERIAL001.closed, null, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => { localStorage.removeItem("k3s-tool:restAfter"); window.__wdevs.TESTSERIAL001.info.model = "K3S"; }); await page.waitForTimeout(2500);
// the page was in the background: noted in the log file, and the devices are asked a few at a time afterwards
await page.evaluate(() => { const set = (v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); };
  const mk = (i) => { const d = Object.assign(Object.create(window.__wdevs.TESTSERIAL001), { serial: "FAKE" + i, via: "wifi", closed: false, busy: null, resting: false, _ask: 0, _okAt: 1, _todo: 0, info: { model: "K3S" } }); d.sh = () => { window.__live = (window.__live || 0) + 1; window.__most = Math.max(window.__most || 0, window.__live); window.__done = (window.__done || new Set()).add(i); return new Promise((r) => setTimeout(() => { window.__live--; r({ out: "mWakefulness=Asleep\n level: 50\n", err: "", code: 0 }); }, 700)); }; return d; };
  set(true); window.__devs(Array.from({ length: 12 }, (_, i) => mk(i))); setTimeout(() => set(false), 1200); });
ok(await page.waitForFunction(() => window.__done && window.__done.size === 12, null, { timeout: 20000 }).then(() => page.evaluate(() => window.__most <= 4), () => false), "12 devices due at the same moment: all asked, never more than 4 at once (" + await page.evaluate(() => window.__most) + ")");
await page.evaluate(() => window.__devs(null)); ok(/# หน้าเว็บถูกพับ[^]*# กลับมาเปิดหน้าเว็บ · พับไป 1 วิ/.test(await page.evaluate(() => window.__logFile())), "the log file says when the page was in the background");

console.log("Wireless: deleting on a device that refuses it inside iLauncher (AREA12, 24 Dec)");
{
  const il = join(ROOT, "il-TESTSERIAL001"), at = () => readFileSync(il, "utf8").trim(), S = "imagePath/success", F = "imagePath/fail";
  const fill = () => { for (let i = 0; i < 5; i++) { put(join(SD, S, `w${i}.jpg`), 10); put(join(SD, F, `w${i}.jpg`), 10); } }, none = (d) => /^(0|missing)$/.test(count(d));
  const mark = (t) => page.waitForFunction((t) => (document.querySelector("#wfDetail .wfil") || { textContent: "" }).textContent.includes(t), t, { timeout: 5000 }).then(() => true, () => false), way = () => page.$eval("#wfDetail .wfsel.wide", (e) => e.value);
  const btn = (t) => page.click(`#wfDetail button:has-text('${t}')`), ask = async () => { await page.waitForSelector("#dlg:not([hidden])"); const t = await page.textContent("#dlgText"); await page.click("#dlgOk"); return t; }, del = async (t) => { await btn(t); return ask(); };
  const help = () => page.textContent("#help"), logT = () => page.textContent("#log"), clear = async (t) => { await page.evaluate(() => { document.getElementById("help").hidden = true; }); for (let i = errors.length - 1; i >= 0; i--) if (errors[i].includes(t)) errors.splice(i, 1); };
  // inside, the company's rule refuses every photo; outside they go
  stub("rm", `case "$(cat "${join(ROOT, "il-")}$SERIAL" 2>/dev/null)" in home|box|menu|apps) for a; do case "$a" in */success/*|*/fail/*) echo "rm: $a: Operation not permitted" >&2; no=1;; esac; done;; esac; [ -n "$no" ] && exit 1; [ -f "${join(ROOT, "rm-slow")}" ] && sleep 4; exec /bin/rm "$@"`);
  // iLauncher is the manager of this device, and it is outside right now (AREA01, 24 Dec): nothing was ever refused on this computer
  writeFileSync(il, "out"); writeFileSync(join(ROOT, "il-do"), ""); let fresh = false;
  const tile = () => page.evaluate(() => { const e = document.querySelector('#wfList .wfdev[data-serial="TESTSERIAL001"] .wfneed'); return e ? e.className.replace("wfneed ", "") : ""; }), tileIs = (t) => page.waitForFunction((t) => { const e = document.querySelector('#wfList .wfdev[data-serial="TESTSERIAL001"] .wfneed'); return (e ? e.className.replace("wfneed ", "") : "") === t; }, t, { timeout: 6000 }).then(() => true, () => false);
  // as its own part of the page test: the device first goes from the cable to wireless, as the section above does it
  if (!(await page.evaluate(() => window.__wdevs && window.__wdevs.TESTSERIAL001 && window.__wdevs.TESTSERIAL001.via === "wifi" && !window.__wdevs.TESTSERIAL001.closed))) {
    fresh = true; await page.evaluate(() => { localStorage.setItem("k3s-tool:askGap", "[0,0]"); window.__hub = { mon: true, key: true, fast: true, clear: true, calm: true, w95: true, quick: true, share: true }; window.__direct = { "10.0.0.9:5555": "TESTSERIAL001" };
      const r = JSON.parse(localStorage.getItem("k3s-tool:registry")); r.TESTSERIAL001 = { ...r.TESTSERIAL001, wifiAddr: "10.0.0.9:5555", wifiAddrAt: Date.now() }; localStorage.setItem("k3s-tool:registry", JSON.stringify(r));
      document.querySelector("#modeSw button[data-mode=wifi]").click(); const e = new Event("disconnect"); e.device = { serialNumber: "TESTSERIAL001" }; navigator.usb.dispatchEvent(e); });
    await page.waitForFunction(() => window.__wdevs && window.__wdevs.TESTSERIAL001 && window.__wdevs.TESTSERIAL001.via === "wifi" && !window.__wdevs.TESTSERIAL001.closed, null, { timeout: 40000 }); await page.waitForTimeout(3000);
  }
  await page.evaluate(() => { window.__wdevs.TESTSERIAL001.info.il = ["com.android.app.ilauncher"]; localStorage.removeItem("k3s-tool:ilPw"); [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("เครื่องที่ใช้งาน")).click(); });
  if (fresh) ok(await tileIs("out"), "outside: its frame in the list says so by itself, as soon as the device was read");
  await page.click('#wfList .wfdev[data-serial="TESTSERIAL001"]'); await page.waitForSelector("#wfDetail .wfsel.wide");
  ok(await mark("ออก iLauncher อยู่") && await tileIs("out") && await way() === "" && (await page.textContent("#wfIl")).includes("ก่อนลบ 0 · ออกอยู่ 1"), "outside: green mark in the card and the list, plain deleting is chosen, counted at the top");
  await btn("↩ กลับเข้า"); await ask(); await idle();
  ok(await mark("ต้องออก iLauncher ก่อนลบ") && await way() === "out", "inside: the frame in the head of the card says that it has to leave first, and that way is chosen");
  ok(await tileIs("in") && (await page.textContent("#wfIl")).includes("ก่อนลบ 1"), "the same on its frame in the list, and in the count");
  await page.click("#wfDetail .wfx2");      // the big card lies over the page: closed for a look at the count
  await page.click("#wfIl"); const found = await page.evaluate(() => [document.querySelectorAll("#wfList .hit").length, document.getElementById("wfFindN").textContent].join());
  await page.click("#wfIl"); ok(found === "1,ต้องออกก่อนลบ 1 เครื่อง" && await page.inputValue("#wfFind") === "" && !(await page.$("#wfList .hit")), "the count shows which ones, pressed again it lets go (" + found + ")");
  await page.click('#wfList .wfdev[data-serial="TESTSERIAL001"]'); await page.waitForSelector("#wfDetail .wfsel.wide");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-list.png" });
  if (process.env.SHOT) {      // the card on its own, sharp
    const cdp = await page.context().newCDPSession(page);
    await page.evaluate(() => { const x = window.__wdevs.TESTSERIAL001.info.storage; Object.assign(x, { success: [1245, 312000], trash: [86, 41000], fail: [3, 900] }); });
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1500, deviceScaleFactor: 2, mobile: false }); await page.waitForTimeout(900);
    await page.evaluate(() => { const p = document.querySelector("#wfDetail"); p.style.maxHeight = "none"; p.scrollTop = 0; p.querySelector("h3 span").textContent = "AREA12"; }); await page.locator("#wfDetail").screenshot({ path: process.env.SHOT + "-card.png" });
    await cdp.send("Emulation.clearDeviceMetricsOverride"); await page.waitForTimeout(500);
  }
  await page.selectOption("#wfDetail .wfsel.wide", ""); fill(); await del("ลบรูปที่ส่งแล้ว"); await idle(); await page.waitForTimeout(700);
  ok(count(S) === "5" && at() === "home" && (await help()).includes("ออก iLauncher ก่อนลบ") && await way() === "", "the plain way is refused and says what to choose; the choice stays"); await clear("DEL_DENIED");
  // one press: the question, today's code (asked once), out, delete, back in
  await page.selectOption("#wfDetail .wfsel.wide", "out"); const q1 = await del("ลบรูปที่ส่งแล้ว");
  await page.waitForSelector("#dlgInput", { state: "visible" }); await page.fill("#dlgInput", "765432"); await page.click("#dlgOk"); await idle();
  ok(q1.includes("ออก iLauncher → ลบ → กลับเข้า") && none(S) && count(F) === "5" && at() === "home" && !(await page.isVisible("#help")), "out, delete, back in: only what was asked for is gone");
  ok(/กลับเข้า iLauncher แล้ว[\s\S]*ลบ 5 ไฟล์[\s\S]*ออกจาก iLauncher แล้ว · เริ่มลบ/.test(await logT()) && !(await logT()).includes("765432"), "in this order (newest line first), the code is not in the log");
  ok(await mark("ต้องออก iLauncher ก่อนลบ"), "back inside: marked again");
  // Stop in the middle: the deleting ends, the way back does not
  fill(); writeFileSync(join(ROOT, "rm-slow"), ""); const begun = () => page.evaluate(() => document.getElementById("log").textContent.split("· เริ่มลบ").length), n0 = await begun(); await del("ลบทั้งหมด"); for (let i = 0; i < 300 && await begun() === n0; i++) await page.waitForTimeout(100); await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector(".busy-stop").click()); await idle(); rmSync(join(ROOT, "rm-slow"));
  ok(at() === "home" && (await logT()).includes("หยุดลบทั้งหมด"), "stopped while deleting: it goes back into iLauncher all the same");
  // the way out fails: nothing is deleted
  fill(); writeFileSync(join(ROOT, "il-stuck"), ""); await del("ลบทั้งหมด"); await idle(); rmSync(join(ROOT, "il-stuck"));
  ok(count(S) === "5" && count(F) === "5" && (await help()).includes("จึงยังไม่ได้ลบ"), "cannot get out: nothing is deleted, and it says why"); await clear("จึงยังไม่ได้ลบ");
  // the way back fails: said clearly, not hidden behind "done"
  writeFileSync(il, "home"); writeFileSync(join(ROOT, "il-noback"), ""); await del("ลบทั้งหมด"); await idle(); rmSync(join(ROOT, "il-noback"));
  ok(at() === "out" && none(S) && none(F) && (await page.textContent("#wfMsg")).includes("ยังไม่กลับเข้า iLauncher") && (await help()).includes("ลบเสร็จแล้ว แต่ยังไม่กลับเข้า iLauncher"), "cannot go back in: says so on the page and in the box"); await clear("ยังไม่กลับเข้า iLauncher");
  ok(await mark("ออก iLauncher อยู่"), "and the frame turns green: outside right now, deletes as it is");
  // outside: the four buttons delete as always and leave the device where it is
  ok(await way() === "" && await page.$eval("#wfDetail .wfsel.wide option[value=out]", (o) => o.disabled), "nothing to leave: only the plain way can be chosen");
  fill(); put(join(SD, "DCIM", ".trashed-1-a.jpg"), 10); const q2 = await del("ลบ fail"); await idle(); ok(!q2.includes("กลับเข้า iLauncher") && none(F) && count(S) === "5" && trashCount() === "1", "fail only");
  await del("ล้างถังขยะ"); await idle(); ok(trashCount() === "0" && count(S) === "5", "trash only"); await del("ลบรูปที่ส่งแล้ว"); await idle(); ok(none(S) && at() === "out", "sent photos only, and it stays outside");
  // today's code from the wireless page itself: asked for in a box, kept for the day, never in the log; the card shows that it is there
  await page.evaluate(() => { localStorage.removeItem("k3s-tool:ilPw"); window.__il(); }); ok((await page.textContent("#wfCodeB")).includes("ใส่รหัส"), "no code for today: the button on the wireless page says so");
  const codeIs = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("k3s-tool:ilPw") || "{}")).join());
  await page.click("#wfDetail .wfx2");
  await page.click("#wfCodeB"); await page.waitForSelector("#dlg:not([hidden])"); await page.fill("#dlgInput", "a b"); await page.click("#dlgOk"); await page.waitForTimeout(300); ok(await codeIs() === "", "a code that cannot be one is not kept");
  await page.click("#wfCodeB"); await page.waitForSelector("#dlg:not([hidden])"); await page.fill("#dlgInput", "778899"); await page.click("#dlgOk"); await page.waitForTimeout(400);
  const spot = () => page.evaluate(() => [document.getElementById("wfCodeV").textContent, document.getElementById("wfCodeShow").textContent].join()), sp = [await spot()]; await page.click("#wfCodeShow"); sp.push(await spot()); await page.click("#wfCodeShow"); sp.push(await spot());
  ok(sp.join(" > ") === "●●●●●●,แสดง > 778899,ซ่อน > ●●●●●●,แสดง", "the code has its place above the cards: hidden at first, one press shows it, the next hides it");
  await page.click('#wfList .wfdev[data-serial="TESTSERIAL001"]'); await page.waitForSelector("#wfDetail .wfcode");
  ok(await codeIs() === "778899" && (await page.textContent("#wfCodeB")).includes("✓") && (await page.textContent("#wfDetail .wfcode")).includes("●●●●●●") && !(await page.textContent("#wfDetail .wfcode")).includes("778899") && !(await logT()).includes("778899"), "typed on the wireless page: kept, hidden on the card, not in the log");
  await page.click("#wfDetail .wfcode button"); ok((await page.textContent("#wfDetail .wfcode b")) === "778899", "shown when asked for"); await page.click("#wfDetail .wfcode button");
  // settings page: a line per day
  const day = (n, v) => page.evaluate(([n, v]) => { const i = document.querySelectorAll("#setIlRows input")[n]; i.value = v; i.dispatchEvent(new Event("change")); return i.className; }, [n, v]);
  ok(await page.evaluate(() => document.querySelectorAll("#setIlRows input").length === 7 && document.querySelector("#setIlRows input").value === "778899" && !!document.querySelector("#setIl").closest("#setApp.owner-only")), "settings: seven days, today's code is there, for the owner only");
  await day(1, "445566"); await page.waitForTimeout(200); const two = await codeIs(), red = await day(2, "ก1"); await page.waitForTimeout(200); await day(0, ""); await page.waitForTimeout(200);
  ok(two === "778899,445566" && red === "bad" && await codeIs() === "445566" && (await page.textContent("#wfCodeB")).includes("ใส่รหัส"), "settings: a day is kept as soon as it is typed, a wrong one is not, an emptied one goes: " + two);
  await page.evaluate(() => { const t = document.getElementById("setIlText"), d = new Date(), e = new Date(Date.now() + 86400000 * 2), f = (x) => [x.getDate(), x.getMonth() + 1, x.getFullYear()].join("/"); t.value = `สำหรับวันที่ ${f(d)} - ${f(e)}\nวันที่ ${d.getDate()}: 101010\nวันที่ ${e.getDate()}: 303030`; document.querySelector("[data-act=ilSetPaste]").click(); }); await page.waitForTimeout(300);
  ok(await codeIs() === "101010,445566,303030" && (await page.textContent("#setIlMsg")).includes("2 วัน"), "settings: the whole list pasted, the other days stay: " + await codeIs());
  // the table on the left and the balls on the right
  const top = () => page.evaluate(() => document.querySelector("#wfRkB span").textContent), pickBy = async (t, w) => { await page.click("#wfRkB"); await page.click(`#wfRkM div:has(> span:text-is("${t}")) button:has-text("${w}")`); };
  await page.evaluate(() => { const i = window.__wdevs.TESTSERIAL001.info; i.battery = { level: "76", temp: "31.0", status: "ไม่ได้ชาร์จ" }; i.bannedFound = []; i.storage = { total: 1000, used: 500, success: [1234, 5], fail: [6, 5], trash: [0, 0] }; }); await page.waitForTimeout(700);
  ok(await top() === "แบตเตอรี่ · น้อยสุด" && (await page.textContent('#wfRkT tr[data-serial="TESTSERIAL001"]')).includes("76%") && await page.isHidden("#wfRkM"), "ranking: starts with the lowest battery, the list to choose from is closed");
  await pickBy("รูปส่งแล้ว", "มากสุด"); const rk = [await top(), await page.textContent('#wfRkT tr[data-serial="TESTSERIAL001"] td:last-child'), await page.isHidden("#wfRkM"), await page.evaluate(() => localStorage.getItem("k3s-tool:wfRank"))].join("|");
  ok(rk === 'รูปส่งแล้ว · มากสุด|1,234|true|{"k":"success","dir":"max"}', "one press chooses what and which way, and it is remembered: " + rk);
  await page.click("#wfRkB"); ok(await page.evaluate(() => [...document.querySelectorAll("#wfRkM [aria-checked=true]")].map((b) => b.textContent).join()) === "★มากสุด", "the star stands at what is chosen"); await page.keyboard.press("Escape"); ok(await page.isHidden("#wfRkM"), "Esc closes the list");
  await page.click("#wfDetail .wfx2"); await page.click('#wfRkT tr[data-serial="TESTSERIAL001"]'); ok(await page.isVisible("#wfDetail") && !!(await page.$("#wfRkT tr.sel")), "a line of the table opens the card of its device");
  const balls = () => page.evaluate(() => ["wfOrbTop", "wfOrbLow", "wfOrbBad"].map((k) => { const b = document.getElementById(k); return b.className.replace("orb ", "") + ":" + b.querySelector("b").textContent; }).slice(1).join()), b0 = await balls();
  writeFileSync(join(ROOT, "unplugged-TESTSERIAL001"), ""); writeFileSync(join(ROOT, "bat-TESTSERIAL001"), "8");      // the device says so too: the page may read the battery again at this very moment
  await page.evaluate(() => { const i = window.__wdevs.TESTSERIAL001.info; i.battery = { ...i.battery, level: "8", on: false, status: "ไม่ได้ชาร์จ" }; i.bannedFound = ["com.odd.app"]; }); await page.waitForTimeout(700); const b1 = await balls(); rmSync(join(ROOT, "bat-TESTSERIAL001"));
  ok(b0 === "ok:0,ok:0" && b1 === "bad:1,bad:1", "balls: calm, then a battery running out and an app that does not belong: " + b0 + " -> " + b1);
  // (set again in the same step: the page asks this device for its battery every few seconds)
  const seen = await page.evaluate(() => { const i = window.__wdevs.TESTSERIAL001.info; i.battery = { ...i.battery, level: "8", on: false, status: "ไม่ได้ชาร์จ" }; i.bannedFound = ["com.odd.app"]; document.getElementById("wfOrbBad").click(); return document.querySelector("#wfRkB span").textContent + " | " + document.querySelector("#wfRkT").textContent; });
  ok(seen.startsWith("⚠ ต้องเฝ้าระวัง") && seen.includes("แอปแปลก 1 · แบต 8%"), "pressing the ball shows who and why in the table: " + seen);
  await page.evaluate(() => { const i = window.__wdevs.TESTSERIAL001.info; i.battery = { ...i.battery, level: "76" }; i.bannedFound = []; });
  rmSync(join(ROOT, "unplugged-TESTSERIAL001"));
  // the other iLauncher manages nothing and refuses nothing: no mark. Opening the card asks the device again
  rmSync(join(ROOT, "il-do")); await page.click("#wfDetail .wfx2"); await page.click('#wfList .wfdev[data-serial="TESTSERIAL001"]'); ok(await tileIs("") && await page.waitForFunction(() => !document.querySelector("#wfDetail .wfil") && document.getElementById("wfIl").hidden, null, { timeout: 6000 }).then(() => true, () => false), "an iLauncher that refuses nothing: no mark anywhere");
  // two devices ticked, one has to leave and the other has no iLauncher: the page tells them apart by itself
  await page.evaluate(() => { const b = document.querySelector("#wfDetail .wfx2"); if (b) b.click(); });
  const S2 = join(ROOT, "sd-AREASERIAL02"), two2 = () => readdirSync(join(S2, S)).length, fill2 = () => { fill(); for (let i = 0; i < 4; i++) put(join(S2, S, `v${i}.jpg`), 10); }; mkdirSync(join(S2, F), { recursive: true }); fill2();
  await page.evaluate(() => { window.__direct["10.0.0.33:5555"] = "AREASERIAL02"; const r = JSON.parse(localStorage.getItem("k3s-tool:registry")); r.AREASERIAL02 = { serial: "AREASERIAL02", model: "K3S", wifiAddr: "10.0.0.33:5555", wifiAddrAt: Date.now() }; localStorage.setItem("k3s-tool:registry", JSON.stringify(r)); });
  for (let i = 0; i < 3; i++) { await page.evaluate(() => [...document.querySelectorAll("#wifiApp button")].find((b) => b.textContent.includes("ค้นหาเครื่อง")).click()); await page.waitForTimeout(500); }
  ok(!!(await page.waitForSelector('#wfList .wfdev[data-serial="AREASERIAL02"]:not(.off) .wfbd span.s', { timeout: 20000 }).catch(() => null)), "a second device joins"); await idle();
  const row = () => page.evaluate(() => { const r = document.getElementById("wfOutRow"); return r.hidden || r.offsetParent === null ? "" : document.getElementById("wfOutN").textContent; }), rowIs = (t) => page.waitForFunction((t) => { const r = document.getElementById("wfOutRow"); return (r.hidden ? "" : document.getElementById("wfOutN").textContent) === t; }, t, { timeout: 6000 }).then(() => true, () => false);
  await page.evaluate(() => document.querySelector("[data-act=wifiAll]").click());
  ok(await rowIs(""), "nobody has to leave: the bar at the bottom does not ask");
  await day(0, "765432"); await page.waitForTimeout(200);
  // somebody puts the first one back into iLauncher at the device: what the page read before is old now, pressing asks again
  writeFileSync(join(ROOT, "il-do"), ""); writeFileSync(il, "home"); await page.evaluate(() => { const i = window.__wdevs.TESTSERIAL001.info; i.kiosk = false; delete i.ban; i.ilOwner = false; i.delNo = false; });
  const asked = async (act) => { await page.click(`#wfDock [data-act=${act}]`); return ask(); };
  const p1 = await asked("wifiDelSuccess"); await idle();
  ok(p1.includes("แล้วกลับเข้าให้เอง 1 เครื่อง") && p1.includes("ไม่ต้องออก 1 เครื่อง") && p1.includes("จะทำกับทุกเครื่อง 2 เครื่อง"), "asked before deleting: who has to leave, who does not: " + p1.replace(/\s+/g, " ").slice(0, 230));
  ok(none(S) && two2() === 0 && at() === "home" && !existsSync(join(ROOT, "il-AREASERIAL02")) && !(await page.isVisible("#help")), "both are empty, the first one is back in iLauncher, the other one was never touched for it");
  const lg = (await logT()).split("ลบรูป success ...")[0];
  ok(/RIAL02: ลบ 4 ไฟล์/.test(lg) && /IAL001: ลบ 5 ไฟล์/.test(lg) && /IAL001: กลับเข้า iLauncher แล้ว/.test(lg) && !/RIAL02: [^:]*iLauncher/.test(lg), "the log says the same: each one's own files, and only the first one left and went back");
  ok(await rowIs("🚪 ต้องออก iLauncher ก่อนลบ 1 เครื่อง · ลบได้เลย 1 เครื่อง"), "the bar now says how many of each: " + await row());
  ok(await page.evaluate(() => { const n = document.querySelector('#wfList .wfdev[data-serial="TESTSERIAL001"] .wfneed'), a = n.getBoundingClientRect(), t = n.closest(".wfdev"), c = t.getBoundingClientRect(), o = document.querySelector('#wfList .wfdev[data-serial="AREASERIAL02"]'); return a.width >= 17 && a.left > c.left && a.right < c.right && a.top > c.top && a.bottom < c.bottom && n.title.includes("ต้องออก iLauncher") && getComputedStyle(t).borderTopColor === getComputedStyle(o).borderTopColor; }), "the padlock is whole inside its card, and the card has the same frame as one without it");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-many.png" });
  // the plain way for all: the other one is deleted, the first one refuses, and the box says exactly that
  fill2(); await page.selectOption("#wfOutWay", "plain"); const p2 = await asked("wifiDelSuccess"); await idle();
  ok(p2.includes("1 เครื่องอยู่ใน iLauncher จะลบไม่ได้") && count(S) === "5" && two2() === 0 && at() === "home", "plain for all: said beforehand who will refuse");
  ok((await help()).includes("ลบเสร็จบางเครื่อง") && (await help()).includes("ลบเสร็จ 1 เครื่อง · ไม่สำเร็จ 1 เครื่อง") && !(await help()).includes("ยังไม่มีไฟล์ไหนถูกลบ"), "and afterwards how many went through: " + (await help()).slice(0, 160)); await clear("ลบเสร็จ 1 เครื่อง");
  await page.selectOption("#wfOutWay", "each"); await page.evaluate(() => { document.querySelector("[data-act=wifiNone]").click(); window.__wdevs.AREASERIAL02.close(); delete window.__direct["10.0.0.33:5555"]; });
  execFileSync("/bin/rm", ["-f", join(BIN, "rm")]); for (const f of [join(ROOT, "il-do"), il, il + ".n", il + ".pw"]) rmSync(f, { force: true });
}

ok(errors.length === 0, "no JS errors " + errors.join(" | "));
await page.screenshot({ path: join(ROOT, "page.png"), fullPage: true });
console.log(`\n${pass} passed, ${fail} failed · screenshot ${join(ROOT, "page.png")}`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
