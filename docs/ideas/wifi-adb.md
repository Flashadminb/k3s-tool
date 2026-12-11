# แผนต่อเครื่องผ่าน Wi-Fi (Wireless debugging) สำหรับ IDATA TOOLS

> ไฟล์นี้สำหรับเจ้าของงานและ AI ตัวอื่นที่จะช่วยเขียนโค้ดต่อ อ่านให้จบก่อนเริ่ม
> โปรเจกต์: เว็บ IDATA TOOLS (repo `Flashadminb/k3s-tool`) ดูภาพรวมทั้งหมดใน `HANDOFF.md`

## ทำไมต้องทำ

- เครื่องที่มี iLauncher: iLauncher ปิด **USB debugging** เอง ถ้าล็อกปิด Settings ไว้ จะเปิดคืนไม่ได้ ต้องรีเซ็ต
- เจ้าของงานสังเกตว่า **Wireless debugging (Android 11+) ไม่ถูก iLauncher ปิด** → ใช้เป็นทางสำรองเข้าเครื่องได้
- ต้องทดสอบให้แน่ก่อนพึ่งพา (ดูขั้นที่ 1)

## ข้อจำกัดทางเทคนิคที่ต้องรู้ก่อน (สำคัญ)

1. **หน้าเว็บ (เบราว์เซอร์) เปิดการเชื่อมต่อ TCP ไปที่เครื่องเองไม่ได้** WebUSB ใช้ได้แค่สาย USB
   ดังนั้นการต่อผ่าน Wi-Fi ต้องมี **โปรแกรมตัวกลางเล็กๆ บนคอมฮับ** (bridge) เสมอ
2. Wireless debugging ของ Android 11+ ใช้ **การจับคู่ด้วยรหัส 6 หลัก + TLS** ไม่ใช่ปุ่ม Allow แบบสาย USB
   วิธีง่ายสุดคือให้ **โปรแกรม `adb` ของ Google (platform-tools)** บนคอมจัดการการจับคู่และ TLS ให้
3. Wireless debugging ต้องอยู่ **Wi-Fi วงเดียวกับคอม** และมักถูกปิดเมื่อเครื่องเปลี่ยน Wi-Fi หรือรีสตาร์ต (ต้องทดสอบกับ K3S จริง)
4. ต้องเปิด Wireless debugging **ก่อนล็อก Settings** เพราะหลังล็อกเปิดเองไม่ได้

---

## ขั้นที่ 1: ทดสอบมือ (ไม่ต้องเขียนโค้ด) ทำก่อนอย่างอื่น

เครื่องมือ: platform-tools ที่มีอยู่แล้ว (`C:\Users\Flash\Desktop\Best\platform-tools`)

1. ที่เครื่อง: Settings > ตัวเลือกสำหรับนักพัฒนา > **Wireless debugging (การแก้ไขข้อบกพร่องไร้สาย)** เปิด
2. แตะเข้าไป > **Pair device with pairing code** จะเห็น `IP:พอร์ตจับคู่` และรหัส 6 หลัก
3. ที่คอม เปิด cmd:
   ```
   cd C:\Users\Flash\Desktop\Best\platform-tools
   adb pair 192.168.x.x:พอร์ตจับคู่
   ```
   ใส่รหัส 6 หลัก
4. กลับไปหน้า Wireless debugging ดู `IP address & Port` (พอร์ตนี้ต่างจากพอร์ตจับคู่) แล้ว:
   ```
   adb connect 192.168.x.x:พอร์ต
   adb devices
   ```
5. **ทดสอบสิ่งที่ต้องรู้** จดผลไว้:
   - เปิด iLauncher แล้วออกจาก Settings → `adb devices` ยังเห็นเครื่องไหม
   - ปิดจอ 5 นาที → ยังต่อได้ไหม
   - รีสตาร์ตเครื่อง → Wireless debugging ยังเปิดอยู่ไหม พอร์ตเปลี่ยนไหม (ต้อง `adb connect` ใหม่ด้วยพอร์ตใหม่)
   - เปลี่ยน Wi-Fi วงอื่นแล้วกลับมา → ยังเปิดอยู่ไหม
   - คอมอีกเครื่อง ต้อง pair ใหม่ไหม (ใช่: การจับคู่ผูกกับคอมแต่ละเครื่อง)

### คำสั่งกู้เครื่องที่ล็อกค้าง (ใช้ได้ทันทีหลังต่อ Wi-Fi สำเร็จ)

เท่ากับปุ่ม "ปลดล็อก" ของเว็บ:
```
adb shell pm enable com.android.settings
adb shell pm unsuspend --user 0 com.android.settings
adb shell settings put global adb_enabled 1
adb shell cat /data/local/tmp/idata-tools-locked.txt
```
คำสั่งสุดท้ายแสดงรายชื่อแอปที่เว็บปิดไว้ เปิดคืนทีละตัว:
```
adb shell pm enable ชื่อแอป
```
หรือเปิดคืนทั้งหมดในคำสั่งเดียว:
```
adb shell "for p in $(cat /data/local/tmp/idata-tools-locked.txt); do pm enable $p; done; rm -f /data/local/tmp/idata-tools-locked.txt"
```
หลังจากนั้นเสียบสาย USB แล้วกดปลดล็อกในเว็บอีกครั้งเพื่อให้เว็บจำสถานะใหม่


### ผลทดสอบจริงกับ K3S (2026-12-10 ถึง 12-11)

เครื่องทดสอบ: K3S (Android 11+) · คอม Windows · adb 1.0.41 (platform-tools 37.0.3) · Wi-Fi วงเดียวกัน (10.21.120.x)

| ข้อ | ผล |
|---|---|
| คอมกับเครื่องอยู่วงเดียวกัน ping ผ่าน | ผ่าน |
| `adb pair` ด้วยรหัส 6 หลัก แล้ว `adb connect` สั่งงานได้ | ผ่าน |
| จับคู่ครั้งเดียว ต่อใหม่ไม่ต้องจับคู่ซ้ำ (ทนรีสตาร์ต เพราะ Paired devices ยังอยู่) | ผ่าน |
| iLauncher เป็นหน้าหลักอยู่ Wireless debugging ไม่ถูกปิด | ผ่าน |
| ล็อก/ปิดจอ ไม่หลุด | ผ่าน |
| พอร์ตหลักเปลี่ยนทุกครั้งที่ปิด-เปิดสวิตช์หรือรีสตาร์ต (42243, 37615, 44209, 36943) | ต้องอ่านพอร์ตใหม่ทุกครั้ง · adb เห็นเครื่องเองทาง mDNS (`adb-<serial>._adb-tls-connect._tcp`) |
| ไวไฟของเครื่องหลุด/รีสตาร์ต แล้ว adb ขึ้น `offline` | ต้องเปิดสวิตช์ใหม่ |
| **รีสตาร์ตเครื่อง ปล่อยให้ iLauncher ขึ้นเอง** | **ทั้ง USB debugging และ Wireless debugging ถูกปิดเอง (เกิดซ้ำ 2 ครั้ง)** |
| ต่อจากคอมอีกเครื่อง ต้องจับคู่ใหม่ไหม | ยังไม่ได้ทดสอบ |

ข้อสรุป:
- Wireless debugging ใช้เป็นทางสำรองได้ **เฉพาะตอนที่เครื่องยังไม่รีสตาร์ตและไวไฟไม่หลุด**
- หลังรีสตาร์ต สวิตช์ถูกปิดเอง ต้องมีคนไปเปิดที่เครื่อง จึง**ใช้กู้เครื่องที่รีสตาร์ตแล้วล็อกค้างไม่ได้**
- ยังไม่รู้แน่ว่าใครปิด (iLauncher นโยบายบริษัท หรือ Android เอง) → **ถาม Flash IT** ว่าตั้งให้เปิดค้างตอนบูตได้ไหม · ห้ามข้ามระบบเอง
- ต้องตัดสินใจก่อนทำขั้นที่ 2: ยังคุ้มทำปุ่ม "ต่อผ่าน Wi-Fi" ในเว็บไหม ถ้าทางสำรองใช้ได้แค่ก่อนรีสตาร์ต

### ทดสอบเพิ่ม: จำกัดให้ต่อได้เฉพาะคนมีรหัสเว็บ (ทำพร้อมขั้นที่ 1)

เป้าหมาย: ต่อเครื่องเดียวแล้วใช้ได้จากทุกคอมแบบ USB (ไม่ต้องจับคู่/กด Allow ใหม่)

1. **`adb tcpip 5555`:** เสียบสาย USB สั่ง `adb tcpip 5555` แล้ว `adb connect IP:5555` จากอีกคอมที่ใช้กุญแจชุดเดียวกัน
   ต้องกด Allow ใหม่ไหม · ทำงานบนเครื่องที่ติด iLauncher ไหม · รีสตาร์ตแล้วกลับเป็นปิด (ต้องเสียบสายใหม่) จริงไหม
2. **Wireless debugging + กุญแจที่คัดลอก:** คัดลอกกุญแจชุดเดียวกันไปคอมอีกเครื่อง ต้อง `adb pair` ใหม่ไหม (ยังไม่ยืนยัน ต้องลองจริง)
3. จดผลลงไฟล์นี้ ถ้าไม่ผ่าน ให้ถือว่าต้องจับคู่ทีละคู่ (คอม + เครื่อง) ตามเดิม

**ถ้าขั้นที่ 1 ผ่าน (iLauncher ไม่ปิด Wireless debugging และต่อได้หลังรีสตาร์ต) ค่อยทำขั้นที่ 2**

---

## ขั้นที่ 2: ให้เว็บใช้เครื่องที่ต่อผ่าน Wi-Fi ได้ (ต้องเขียนโค้ด)

### ภาพรวม

```
เครื่อง K3S ──Wi-Fi/TLS──> adb server บนคอม (platform-tools, จัดการ pair/TLS)
                                 ↑ TCP 127.0.0.1:5037
                     bridge (Node.js, ไฟล์เดียว) ws://127.0.0.1:15037
                                 ↑ WebSocket
                     หน้าเว็บ IDATA TOOLS (เบราว์เซอร์)
```

- หน้าเว็บคุยกับ **adb server** ของคอม ผ่าน bridge ที่แปลง WebSocket ↔ TCP
- adb server เห็นทั้งเครื่องที่ต่อสาย USB และ Wi-Fi เว็บจึงใช้ได้ทั้งสองแบบ
- ไลบรารีที่เว็บใช้อยู่ (`@yume-chan/adb` 2.6.4) มี `AdbServerClient` คุยกับ adb server ได้อยู่แล้ว ต้องเขียนแค่ "connector" ที่ส่งผ่าน WebSocket

### Prompt สำหรับให้ AI อีกตัวเขียน (คัดลอกทั้งก้อน)

```
Project: IDATA TOOLS, repo Flashadminb/k3s-tool (branch main). Browser app that manages Android PDAs over ADB
using @yume-chan/adb 2.6.4 (WebUSB today). Read HANDOFF.md and src/adb.js first. Do not change existing USB behaviour.

Goal: also use devices that the computer's own adb server can reach (Wi-Fi "wireless debugging" devices paired with
`adb pair` / `adb connect`, and USB devices adb sees), through a local bridge.

1. tools/adb-bridge.mjs (Node 18+, no dependencies except `ws`): WebSocket server on 127.0.0.1:15037 only.
   - Accept a connection only if the Origin header is https://idata-tools.flashbplbhub.workers.dev or
     http://localhost (configurable list). Reject everything else.
   - For each WebSocket connection open one TCP socket to 127.0.0.1:5037 (adb server) and pipe bytes both ways
     (binary frames). Close one side when the other closes.
   - Print a short Thai line on start: "ตัวกลาง ADB พร้อม · เปิดหน้าเว็บแล้วกด ต่อผ่าน Wi-Fi".
   - Add tools/adb-bridge.cmd that runs it with node, and a README section on how to start it (Windows).

2. src/adb.js: add `serverDevices()` and `openServer(serial)`:
   - Build an AdbServerClient (from @yume-chan/adb) with a connector whose connect() opens
     new WebSocket("ws://127.0.0.1:15037"), binaryType "arraybuffer", and returns a ReadableWritablePair of
     Uint8Array (wrap the WebSocket in a ReadableStream / WritableStream; close both on ws close/error).
   - serverDevices(): client.getDevices() → [{ serial, state, transportId }]; only state "device".
   - openServer(serial): client.createTransport({ serial }) → new Adb(transport) → return the same Device wrapper
     class used for USB (sh, shStream, push, pull, reboot, close, disconnected, stop must behave the same).
   - Throw Error("NO_BRIDGE") if the WebSocket cannot open within 2 s.

3. src/app.js / src/index.html: a button "ต่อผ่าน Wi-Fi" next to "+ เพิ่มเครื่อง":
   - Calls serverDevices(); if NO_BRIDGE, show help text: start tools/adb-bridge.cmd and pair the device with
     `adb pair` / `adb connect` (steps from docs/WIFI-ADB-PLAN.md step 1).
   - Lists devices not already connected; picking one calls openServer() then the existing addDevice(d).
   - Mark these devices with d.via = "wifi" and show a small "Wi-Fi" tag on their circle.
   - A device can appear both on USB and via the server with the same serial: never open it twice
     (if already connected, just select it).

4. Tests: add a fake adb-server mode to test/mock-adb.js or a unit test for the WebSocket connector; run
   `npm test` and `npm run test:worker` and keep them all passing. Commit on main; CI deploys.

Constraints: keep code comments in English, UI text in Thai. Never send device data anywhere except the bridge on
127.0.0.1. Do not bypass company MDM/iLauncher; this only uses Android's own Wireless debugging that the hub
switched on.
```

### ข้อบังคับ: ใช้ได้เฉพาะคนล็อกอินเว็บ (ห้ามละเมิด)

- กุญแจ ADB ของฮับเก็บที่ระบบล็อกอินเท่านั้น (`/api/adbkeys`) **ห้ามคัดลอกเป็นไฟล์บนคอม** (เช่น `~/.android/adbkey`) เพราะคนเปิดคอมได้จะข้ามรหัสเว็บ
- เว็บส่งกุญแจให้ bridge ตอนต่อเท่านั้น bridge ห้ามเก็บกุญแจลงดิสก์ ให้อยู่ในหน่วยความจำและทิ้งเมื่อปิด
- ปุ่ม "ต่อผ่าน Wi-Fi" เห็นเฉพาะคนที่ล็อกอินแล้ว
- คำสั่งอันตราย (ลบข้อมูล/รีเซ็ต/ปลดล็อก) ยังต้องใส่รหัสยืนยันเหมือนเดิม
- ถ้าใช้ `adb` ของ Google บนคอมโดยตรง จะใช้กุญแจของคอมนั้น ซึ่งเครื่องไม่ไว้ใจ ต้องกด Allow บนเครื่องก่อน (กันได้ระดับหนึ่ง)
- ความเสี่ยงของ `adb tcpip 5555`: พอร์ตเปิดค้างใน Wi-Fi ฮับ ใช้เมื่อทดสอบแล้วผ่านและเจ้าของอนุมัติเท่านั้น

### ข้อควรระวังด้านความปลอดภัย

- bridge ต้องฟังเฉพาะ `127.0.0.1` และเช็ก Origin ไม่งั้นเว็บอื่นที่เปิดในคอมจะสั่งเครื่องได้
- การจับคู่ Wireless debugging ผูกกับคอมเครื่องนั้น (ไม่ใช่กุญแจกลางของฮับ) คอมใหม่ต้อง `adb pair` ใหม่
- อย่าเปิดพอร์ต adb ออกนอกคอม

## ขั้นที่ 3 (หลังขั้นที่ 2 ใช้ได้): ให้ล็อกปลอดภัยขึ้น

- ตอนกดล็อกออกงาน ถ้าเครื่องเป็น Android 11+ ให้เว็บเช็ก `settings get global adb_wifi_enabled`
  ถ้าเป็น 1 (Wireless debugging เปิดอยู่) ค่อยยอมให้พัก/ปิด Settings บนเครื่องที่มี iLauncher
- ลองให้เว็บเปิด Wireless debugging เองผ่านสาย: `settings put global adb_wifi_enabled 1`
  (ไม่แน่ใจว่า Android ยอมจาก shell ทุกรุ่นไหม ต้องทดสอบ)
