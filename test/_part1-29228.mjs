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
stub("getprop", `OLD=; [ "$SERIAL" = TESTSERIAL003 ] && OLD=1
case "$1" in sys.boot_completed) echo 1;; ro.product.model) [ "$SERIAL" = TESTSERIAL002 ] && echo Q9 || { [ -n "$OLD" ] && echo "95W Series" || echo K3S; };; ro.product.manufacturer) echo Urovo;; ro.build.version.release) [ -n "$OLD" ] && echo 6.0 || echo 11;; ro.build.version.sdk) [ -n "$OLD" ] && echo 23 || echo 30;;
 sys.boot.reason.last) [ -n "$OLD" ] || cat "${join(ROOT, "boot-")}$SERIAL" 2>/dev/null || echo cold,powerkey;; sys.boot.reason) [ -n "$OLD" ] || echo cold,powerkey;; ro.boot.bootreason) echo power_key;; persist.sys.boot.reason.history) [ -n "$OLD" ] || printf 'cold,powerkey,1766600000\\nreboot,1766500000\\n';; esac`);
// TESTSERIAL003 plays an Android 6 device: no cmd, no find, no xargs, toolbox df ("11.6G 2.1G ..." and no -k)
stub("find", `[ "$SERIAL" = TESTSERIAL003 ] && { echo "sh: find: not found" >&2; exit 127; }; exec /usr/bin/find "$@"`);
stub("xargs", `[ "$SERIAL" = TESTSERIAL003 ] && { echo "sh: xargs: not found" >&2; exit 127; }; exec /usr/bin/xargs "$@"`);
stub("df", `if [ "$SERIAL" = TESTSERIAL003 ]; then [ "$1" = -k ] && { echo "df: Unknown option 'k'" >&2; exit 1; }; printf 'Filesystem               Size     Used     Free   Blksize\n%s     11.6G     2.1G     9.5G   4096\n' "$1"; else exec /usr/bin/df "$@"; fi`);
stub("dumpsys", `IL=$(cat "${join(ROOT, "il-")}$SERIAL" 2>/dev/null)
case "$1" in
 user) [ -n "$IL" ] && [ "$IL" != out ] && [ "$IL" != open ] && echo "    no_usb_file_transfer";;
 battery) printf '  AC powered: false\\n  USB powered: true\\n  status: 2\\n  health: 2\\n  level: 76\\n  temperature: 312\\n';;
 package) if [ "$2" = com.oem.home ]; then echo "        android.intent.category.HOME"; elif [ "$2" = com.android.settings ]; then printf 'Activity Resolver Table:\\n  Non-Data Actions:\\n      android.intent.action.MAIN:\\n        abc com.android.settings/.Settings filter\\n        abd com.android.settings/.Settings$WifiSettingsActivity filter\\n        abe com.android.settings/.network.NetworkProviderSettings filter\\n        abf com.android.settings/.FallbackHome filter\\n        abg com.android.settings/.SubSettings filter\\n        abh com.android.settings/.Settings$AppInfoActivity filter\\n\\nReceiver Resolver Table:\\n        abi com.android.settings/.SomeReceiver filter\\n'; else echo "    versionName=1.2.$RANDOM"; fi;;
 connectivity) P="${join(ROOT, "p-")}$SERIAL"; ps=$(cat "$P" 2>/dev/null); [ -z "$ps" ] && exit 0; [ "$ps" = done ] && echo "  NetworkAgentInfo{ ni{[type: WIFI[]]} Capabilities: INTERNET&NOT_RESTRICTED&VALIDATED}" || echo "  NetworkAgentInfo{ ni{[type: WIFI[]]} Capabilities: INTERNET&NOT_RESTRICTED&CAPTIVE_PORTAL}";;
 activity) [ -n "$IL" ] && [ "$IL" != out ] && { case "$IL" in app) echo "  mResumedActivity: ActivityRecord{4 u0 com.flashexpress.kit/.Main t4}"; exit 0;; set) echo "  mResumedActivity: ActivityRecord{4 u0 com.android.settings/.Settings t4}"; exit 0;; esac; echo "  mResumedActivity: ActivityRecord{4 u0 com.android.app.ilauncher/.MainActivity t4}"; exit 0; }; case "$(cat "${join(ROOT, "p-")}$SERIAL" 2>/dev/null)" in open|err) echo "  mResumedActivity: ActivityRecord{3 u0 com.android.captiveportallogin/.CaptivePortalLoginActivity t9}"; exit 0;; esac; [ -f "${join(ROOT, "w-")}$SERIAL" ] && echo "  mResumedActivity: ActivityRecord{1 u0 com.android.wallpaper/.CropActivity t5}" || echo "  mResumedActivity: ActivityRecord{2 u0 com.android.launcher3/.Launcher t1}";;
 account) [ "$(cat "${join(ROOT, "g-")}$SERIAL" 2>/dev/null)" = done ] && echo "  Account {name=hub@example.com, type=com.google}";;
 device_policy) [ -n "$IL" ] && [ -f "${join(ROOT, "il-do")}" ] && { echo "  Device Owner: admin=ComponentInfo{com.android.app.ilauncher/.Admin} package=com.android.app.ilauncher"; exit 0; }; echo "  Device Owner: admin=ComponentInfo{com.mdm.agent/com.mdm.agent.Admin} package=com.mdm.agent";;
 wifi) printf '  mFactoryMacAddress: a0:b1:c2:00:00:0%s\\n  mWifiInfo SSID: "Hub", BSSID: 11:22:33:44:55:66, MAC: da:00:00:00:00:01, Supplicant state: COMPLETED\\n' "\${SERIAL#TESTSERIAL00}";;
 power) [ -f "${join(ROOT, "awake-")}$SERIAL" ] && echo "  mWakefulness=Awake" || echo "  mWakefulness=Asleep";;
esac`);
stub("svc", `echo "svc $*" >> "${join(ROOT, "calls.log")}"`);
stub("pm", `S="$PMSTATE"; touch "$S"
case "$1" in
 list) all="com.flashexpress.kit com.zhiliaoapp.musically com.mdm.agent jp.naver.line.android com.idata.iscan"; sys="com.android.settings com.android.chrome com.oem.bloat"; [ -s "${join(ROOT, "il-")}$SERIAL" ] && sys="$sys com.android.app.ilauncher"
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
[ "$2" = resolve-activity ] && [ -n "$IL" ] && { case "$IL" in out|open) false;; *) true;; esac || { echo com.oem.home/.Home; exit 0; }; echo com.android.app.ilauncher/.MainActivity; exit 0; }
[ "$2" = set-home-activity ] && { echo "cmd $*" >> "${join(ROOT, "calls.log")}"; [ -f "${join(ROOT, "il-noback")}" ] && { echo "Error: refused"; exit 1; }; echo home > "${join(ROOT, "il-")}$SERIAL"; echo Success; exit 0; }
if [ "$2" = query-activities ]; then
  case "$*" in *category.HOME*) echo "com.oem.home/.Home"; [ -n "$IL" ] && [ "$IL" != out ] && echo "com.android.app.ilauncher/.MainActivity"; exit 0;; *category.LAUNCHER*) [ -n "$IL" ] && echo "com.android.app.ilauncher/.Entry";; esac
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
stub("am", `echo "$0 $*" >> "${join(ROOT, "calls.log")}"; case "$*" in *com.android.app.ilauncher/.Entry*) [ -f "${join(ROOT, "il-noback")}" ] || echo open > "${join(ROOT, "il-")}$SERIAL";; *CROP_AND_SET_WALLPAPER*) [ "$SERIAL" = TESTSERIAL001 ] && echo set > "${join(ROOT, "w-")}$SERIAL" || echo custom > "${join(ROOT, "w-")}$SERIAL";; esac; true`);
stub("wm", `echo "Physical size: 720x1440"`);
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
   keyevent:app) [ "$2" = 3 ] && echo home > "$I";;
   keyevent:home) [ "$2" = 82 ] && [ -f "${join(ROOT, "il-key")}" ] && echo apps > "$I";;
   tap:home) [ -f "${join(ROOT, "il-old")}" ] && { [ "$2,$3" = 670,70 ] && echo apps > "$I"; exit 0; }; echo t >> "$I.n"; [ "$(wc -l < "$I.n")" -ge "$([ "$SERIAL" = WIFISERIAL001 ] && echo 3 || echo 4)" ] && { echo box > "$I"; rm -f "$I.n"; };;
   text:box) printf '%s' "$2" > "$I.pw";;
   tap:box) [ "$3" = 850 ] && { [ "$(cat "$I.pw" 2>/dev/null)" = 765432 ] && { [ -f "${join(ROOT, "il-old")}" ] && echo out > "$I" || echo menu > "$I"; }; }; [ "$3" -lt 500 ] && echo home > "$I";;
   tap:apps) [ "$3" = 240 ] && echo box > "$I";;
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
case "$1" in text) case "$2" in *@*) echo pass > "$G";; *) [ "$gs" = pass ] && echo agree > "$G";; esac;; tap) [ "$gs" = agree ] && [ "$2" = 200 ] && echo done > "$G"; [ "$ws" = set ] && [ "$3" = 1050 ] && echo both > "$W"; [ "$ws" = both ] && [ "$3" = 650 ] && { rm -f "$W"; echo "$SERIAL" >> "${join(ROOT, "wall-done")}"; }; [ "$ws" = custom ] && [ "$3" = 1250 ] && { rm -f "$W"; echo "$SERIAL" >> "${join(ROOT, "wall-done")}"; };; esac; true`);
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
 home) rm -f "${join(ROOT, "il-")}$SERIAL.n"; gs=ilhome;; box) gs=ilbox;; menu) gs=ilmenu;; apps) gs=ilapps;; esac
case "$gs" in
 ilhome) [ -f "${join(ROOT, "il-old")}" ] && n='<node text="" resource-id="com.android.app.ilauncher:id/more" class="android.widget.ImageView" clickable="true" bounds="[640,40][700,100]" /><node text="12:45" bounds="[100,200][600,300]" />' || n='<node text="12:45" bounds="[100,200][600,300]" />';;
 ilbox) n='<node text="Please enter the password for advanced settings" bounds="[60,500][660,600]" /><node text="" class="android.widget.EditText" focused="true" bounds="[60,620][660,720]" /><node text="Cancel" bounds="[60,800][300,900]" /><node text="Confirm" bounds="[400,800][660,900]" />';;
 ilapps) n='<node text="Setting" bounds="[420,110][700,190]" /><node text="Exit" bounds="[420,200][700,280]" /><node text="765432" bounds="[60,300][400,350]" />';;
 ilmenu) n='<node text="iLauncher Settings" bounds="[60,800][660,900]" /><node text="Exit iLauncher" bounds="[60,1000][660,1100]" />';;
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

const map = (s) => s.replaceAll("/sdcard", SD).replaceAll("/data/local/tmp", TMP);
const unmap = (s) => s.replaceAll(SD, "/sdcard").replaceAll(TMP, "/data/local/tmp");
const shell = (serial, cmd) => {
  const r = spawnSync("dash", ["-c", map(cmd)], { encoding: "utf8", env: { ...process.env, PATH: BIN + ":" + process.env.PATH, PMSTATE: join(ROOT, "pm-" + serial), SERIAL: serial } });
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
const idle = () => page.waitForFunction(() => document.getElementById("busy").hidden, null, { timeout: 30000 });
const click = async (act) => { await page.click(`button[data-act=${act}]`); };
const accept = async () => { await page.waitForSelector("#dlg:not([hidden])"); await page.click("#dlgOk"); };
const trashCount = () => execFileSync("sh", ["-c", `find -H "${SD}" -type f -name '.trashed-*' | wc -l`]).toString().trim();
const count = (d) => existsSync(join(SD, d)) ? execFileSync("sh", ["-c", `find "${join(SD, d)}" -type f | wc -l`]).toString().trim() : "missing";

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
await page.click("#tab-home .htile:not([hidden])");
ok(await page.isVisible("#tab-apps") && await page.$eval("button[data-act=bootFix]", (b) => b.classList.contains("hflash")), "tile goes to the apps tab and makes the boot fix button glow");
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
await page.check("#fastDelete");
await click("fail"); await page.waitForSelector("#dlg:not([hidden])");
ok(await page.isHidden("#dlgInput"), "no DELETE text box");
await page.click("#dlgOk"); await idle();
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
  // power menu try-out: off, then back to what it was (nothing set before = the line is removed again)
  const held = () => readFileSync(join(ROOT, "settings-TESTSERIAL001"), "utf8");
  await click("pwrBlock"); await accept(); await idle();
  ok(held().includes("global power_button_long_press 0") && held().includes("global idata_pwr_prev none"), "power menu off: setting written, the old value kept on the device");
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
  const quiet = () => { for (let i = errors.length - 1; i >= 0; i--) if (/iLauncher|กด Exit แล้ว/.test(errors[i])) errors.splice(i, 1); };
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
  writeFileSync(join(ROOT, "il-old"), ""); const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const person = async (fast) => {
    writeFileSync(il, "home"); execFileSync("mkfifo", [join(ROOT, "touch")]);
    const f = await open(join(ROOT, "touch"), "w"); let t = 100;
    const ev = (type, code, val) => { const b = Buffer.alloc(16); b.writeInt32LE(Math.floor(t), 0); b.writeInt32LE(Math.round((t % 1) * 1e6), 4); b.writeUInt16LE(type, 8); b.writeUInt16LE(code, 10); b.writeInt32LE(val, 12); return b; };
    const tap = (x, y, gap) => { t += gap; const down = [ev(3, 57, 1), ev(3, 53, x), ev(3, 54, y)]; t += 0.05; return f.write(Buffer.concat([...down, ev(3, 57, -1)])); };
    const next = async (x, y, state) => { await wait(3000); await tap(x, y, 3); writeFileSync(il, state); };
    if (fast) { await wait(3000); await tap(670, 70, 3); await tap(560, 240, 0.7); writeFileSync(il, "box"); }      // the menu is gone again before the screen was read
    else { await next(670, 70, "apps"); await next(560, 240, "box"); }
    // typing: the keyboard is switched to numbers first, and one key lies where Confirm was
    await wait(3000); for (const [x, y] of [[61, 1381], [111, 1111], [530, 850], [222, 1222], [333, 1133]]) await tap(x, y, 0.4);
    await next(530, 850, "out");
    await wait(4000); await f.close(); rmSync(join(ROOT, "touch"), { force: true });
  };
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

ok(errors.length === 0, "no JS errors " + errors.join(" | "));
await page.screenshot({ path: join(ROOT, "page.png"), fullPage: true });
console.log(`\n${pass} passed, ${fail} failed · screenshot ${join(ROOT, "page.png")}`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
