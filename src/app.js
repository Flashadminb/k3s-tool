import * as adb from "./adb.js";
import { powerMenuBack } from "./pwr.js";
import * as pwra from "./pwralarm.js";
import * as pwrlive from "./pwrlive.js";
import * as batt from "./battwarn.js";
import * as st from "./store.js";
import * as mon from "./monitor.js";
import * as find from "./find.js";
import { initLive, startLive, stopLive, liveDev, mayLive, capture, drawLiveSet } from "./live.js";
import { initDoctor, startDoctor, mayAi, drawAiSet } from "./doctor.js";
import { watchVersion } from "./newver.js";
import * as wall from "./wall.js";
import { matchAp } from "./apmatch.js";
import * as cards from "./wfcards.js";
import * as wfhist from "./wfhist.js";
import { sky } from "./wfsky.js";
import { findNames, wayTo, round } from "./wffind.js";
import * as wfside from "./wfside.js";
import * as wfzap from "./wfzap.js";
import { whyKind, WHY, SAY } from "./wfwhy.js";
import * as auth from "./auth.js";
import { appName, CRITICAL, APP_NAMES } from "./appnames.js";
import * as home from "./home.js";
import * as ilpw from "./ilpw.js";
import * as applan from "./applan.js";
import { WHY_CMD, readWhy, whyText } from "./dropwhy.js";
import { BOOT_CMD, readBoot, bootText, bootTone, bootShort } from "./bootwhy.js";
import { WALL_JAR } from "./walljar.js";
import { BATT_ASK, readBatt, putBatt, putMain } from "./batt.js";

const q = adb.q;
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && e.append(c));
  return e;
};

/* =====================================================================
   Help guides shown when something goes wrong (code -> title, steps, link)
   ===================================================================== */
const PT = { label: "โหลด Platform-Tools (เพื่อใช้ adb kill-server)", url: "https://developer.android.com/tools/releases/platform-tools" };
const HELP = {
  NO_WEBUSB: ["ใช้เบราว์เซอร์ไม่ถูก", ["เปิดหน้านี้ด้วย Google Chrome หรือ Microsoft Edge บนคอม (Firefox/Safari ใช้ไม่ได้)", "ต้องเปิดจากคอม ไม่ใช่จากมือถือ"]],
  NO_DEVICE_SELECTED: ["ยังไม่ได้เลือกเครื่อง / ไม่เห็นชื่อเครื่อง", ["ถ้าเครื่องขึ้นเป็นดาวกลางจออยู่แล้ว แปลว่าต่ออยู่แล้ว ไม่ต้องกดซ้ำ", "รูดแถบแจ้งเตือนที่เครื่อง ต้องเห็น USB debugging connected ถ้าไม่เห็น ให้เปิด USB debugging ใหม่ (เมนู คู่มือ ส่วน B) หรือเปลี่ยนสาย", "แตะข้อความ USB ในแถบแจ้งเตือน แล้วเลือก File transfer (โอนไฟล์)", "ปิดแท็บอื่นที่เปิดเว็บนี้ซ้ำ ถอดสาย รอ 3 วินาที เสียบใหม่ แล้วกดวงกลมอีกครั้ง", "ดูวิธีเช็กเพิ่ม: เมนู คู่มือ > กดเชื่อมต่อแล้ว ไม่เห็นชื่อเครื่องในหน้าต่าง"]],
  BUSY: ["เครื่องถูกโปรแกรมอื่นใช้อยู่", ["กดปุ่ม Windows พิมพ์ cmd แล้วกด Enter", "พิมพ์ cd C:\\Users\\Flash\\Desktop\\Best\\platform-tools แล้วกด Enter", "พิมพ์ adb kill-server แล้วกด Enter", "ปิดแท็บอื่นที่เปิดหน้านี้ซ้ำ และปิดโปรแกรมอื่นที่ใช้มือถือ เช่น Android Studio, scrcpy", "ถอดสาย USB แล้วเสียบใหม่ แล้วกดเชื่อมต่ออีกครั้ง"], PT],
  USB_MUTE: ["เครื่องไม่ตอบทางสาย", ["ถอดสายจากเครื่อง รอ 3 วินาที แล้วเสียบใหม่ เว็บจะต่อให้เอง ไม่ต้องกดเพิ่มเครื่องซ้ำ", "ถ้ายังไม่ได้ ปิดแล้วเปิด USB debugging ที่เครื่อง หรือรีสตาร์ตเครื่อง", "ปิดแท็บอื่นที่เปิดเว็บนี้ค้างไว้"]],
  UNPLUGGED: ["สาย USB หลุด หรือเครื่องถูกถอด", ["เสียบสายกลับเข้าไป รอ 3 วินาที เว็บจะเชื่อมต่อให้เอง (ถ้าไม่ต่อ ให้กด + เชื่อมต่อเครื่อง)", "กดปุ่มเดิมอีกครั้งได้เลย ลบซ้ำได้ ไม่มีอะไรเสีย", "ถ้าหลุดบ่อย: เปลี่ยนสาย หรือเสียบเข้าคอมตรงๆ ไม่ผ่านสายต่อพ่วง"]],
  NOT_CONNECTED: ["ยังไม่ได้เชื่อมต่อ", ["กดปุ่ม + เชื่อมต่อเครื่อง ก่อน", "ถ้าเพิ่งถอดสาย ให้เสียบใหม่"]],
  AUTH: ["เครื่องยังไม่อนุญาต", ["ปลดล็อกหน้าจอเครื่อง จะมีหน้าต่าง Allow USB debugging? ให้ติ๊ก Always allow from this computer (อนุญาตเสมอ) แล้วกด Allow (อนุญาต)", "ถ้าไม่เห็นหน้าต่าง ให้ถอดสายแล้วเสียบใหม่", "ถ้าเคยกด Deny (ปฏิเสธ): Settings > System > Developer options > Revoke USB debugging authorizations แล้วลองใหม่"]],
  INSTALL: ["ติดตั้ง APK ไม่ได้", ["พื้นที่เครื่องอาจเต็ม: กด ลบขยะ และ ลบรูป success ก่อน", "ถ้าขึ้น INSTALL_FAILED_UPDATE_INCOMPATIBLE: ไฟล์มาจากคนละที่กับแอปเดิม ต้องถอนแอปเดิมก่อน (แท็บ แอป)", "ถ้าขึ้น INSTALL_FAILED_VERSION_DOWNGRADE: ไฟล์เก่ากว่าแอปที่มีอยู่", "ถ้าขึ้น USER_RESTRICTED หรือ blocked: ระบบบริษัทบล็อกการติดตั้ง ให้แจ้งไอที Flash"]],
  UNINSTALL: ["ถอนแอปไม่ได้", ["ถ้าขึ้น DEVICE_POLICY_MANAGER หรือ blocked: แอปนี้ระบบบริษัทล็อกไว้ ห้ามหาทางเลี่ยง ให้แจ้งไอที Flash", "ลองโหลดรายชื่อแอปใหม่ แล้วกดอีกครั้ง"]],
  RESET: ["สั่งรีเซ็ตผ่านโปรแกรมไม่ได้", ["ทำมือที่เครื่อง: Settings > System > Reset options > Erase all data (factory reset) (ลบข้อมูลทั้งหมด)", "บางรุ่นเมนูชื่อไม่เหมือนกัน ลองพิมพ์ reset ในช่อง Search ของ Settings", "ถ้าไม่มีเมนูนี้ ระบบบริษัทอาจล็อกไว้ ให้แจ้งไอที"]],
  WALLPAPER: ["บางเครื่องตั้งภาพหน้าจอไม่ได้", ["ขึ้นว่า บริษัทไม่ให้เปลี่ยนภาพ: ถาม Flash IT", "เครื่องหลุดกลางทาง: เสียบสายใหม่แล้วตั้งอีกครั้ง", "เครื่องรุ่นเก่าที่เปิดหน้าตั้งวอลเปเปอร์ไม่ได้: รูปอยู่ในเครื่องแล้ว เปิดแอป Gallery หรือ Files > เปิดรูป > เมนู 3 จุด > Set as wallpaper (ตั้งเป็นวอลเปเปอร์)"]],
  NO_FLASH: ["ไม่เจอแอป Flash ในเครื่อง", ["เช็กว่าเครื่องนี้ติดตั้ง Flash Kit แล้ว", "ดูชื่อแอปในแท็บ แอป แล้วแจ้งผู้ดูแลเว็บให้เพิ่มชื่อ"]],
  NO_FS: ["เบราว์เซอร์นี้บันทึกลงโฟลเดอร์ไม่ได้", ["ใช้ Google Chrome หรือ Microsoft Edge เวอร์ชันล่าสุดบนคอม Windows", "ตอนหน้าต่างเลือกโฟลเดอร์เด้งขึ้น ให้เลือกโฟลเดอร์ แล้วกด อนุญาต/ดูไฟล์ และ บันทึกการเปลี่ยนแปลง"]],
  SETTINGS: ["ตั้งค่าบางข้อไม่สำเร็จ", ["ข้อที่ไม่สำเร็จอาจถูกระบบบริษัทล็อกไว้ ห้ามหาทางเลี่ยง ให้แจ้งไอที Flash", "ข้ออื่นที่สำเร็จแล้วใช้งานได้ตามปกติ"]],
  WIFI: ["ต่อ Wi-Fi ไม่สำเร็จ", ["เช็กชื่อ Wi-Fi ให้ตรงตัวพิมพ์เล็ก/ใหญ่ และรหัสผ่านให้ถูก", "เครื่องต้องอยู่ในระยะสัญญาณ (กด ค้นหา ดูว่าเครื่องเห็น Wi-Fi นี้ไหม)", "ถ้าขึ้นว่าไม่อนุญาต / not allowed: ระบบบริษัทล็อกการตั้ง Wi-Fi ห้ามหาทางเลี่ยง ให้แจ้งไอที Flash"]],
  DROPPED: ["เครื่องหลุดการเชื่อมต่อ", ["ถ้าถอดสายเอง: ไม่ต้องทำอะไร เสียบกลับเมื่อไหร่ เว็บจะต่อให้เอง", "ถ้าเครื่องใช้ iLauncher: iLauncher ปิด USB debugging ทันทีที่ออกจากหน้า Settings ให้เข้า Settings > เปิด USB debugging แล้วค้างไว้ที่หน้า Settings ระหว่างใช้เว็บ (อย่ากด Home/Back) · ห้ามหาทางเลี่ยงระบบบริษัท", "ถ้าหลุดเองบ่อยๆ: เปลี่ยนสาย หรือเสียบเข้าคอมตรงๆ"]],
  PORTAL: ["ล็อกอิน Wi-Fi ไม่สำเร็จ", ["เครื่องต้องต่อ Wi-Fi ตัวที่มีหน้าล็อกอินอยู่ก่อน (ดูแถบแจ้งเตือนว่ามี ลงชื่อเข้าใช้เครือข่าย ไหม)", "หาหน้าล็อกอินไม่เจอ: ลองเปิดหน้าล็อกอินเองที่เครื่อง (แตะแจ้งเตือน หรือแตะใต้ชื่อ Wi-Fi) แล้วกดปุ่มอีกครั้ง เว็บจะใส่รหัสในหน้าที่เปิดอยู่ให้", "รหัสไม่ผ่าน / เกินจำนวน: ตั้งเป็น อัตโนมัติ เว็บจะลองรหัสถัดไปให้ หรือเพิ่มรหัสใหม่ในรายการ", "ระหว่างเว็บพิมพ์ อย่าแตะหน้าจอเครื่อง"]],
  WIFI_MANUAL: ["เครื่องรุ่นนี้ต้องแตะเลือก Wi-Fi เอง 1 ครั้ง", ["Android ของเครื่องนี้ไม่ให้คอมสั่งต่อ Wi-Fi (ใช้ได้กับ Android 12 ขึ้นไป เช่น K3S) ไม่ใช่ระบบบริษัทบล็อก", "เว็บเปิดหน้า Wi-Fi ที่เครื่องให้แล้ว: แตะชื่อ Wi-Fi ที่ต้องการ (ถ้าเครื่องล็อกอยู่ ให้ปลดล็อกก่อน)", "พอขึ้นช่องใส่รหัส กดปุ่ม พิมพ์รหัส... ด้านล่าง เว็บจะพิมพ์รหัสที่บันทึกไว้และกด Enter ให้", "ไม่อยากจับเครื่อง: ใช้ เครื่อง > ดู/คุมหน้าจอสด แล้วคลิกชื่อ Wi-Fi จากคอม"]],
  TYPE: ["ส่งข้อความไม่ได้", ["พิมพ์ได้เฉพาะภาษาอังกฤษ ตัวเลข และสัญลักษณ์บนคีย์บอร์ด (ภาษาไทยส่งไม่ได้)", "ที่เครื่องต้องเปิดช่องใส่รหัสค้างไว้ก่อน แล้วค่อยกดส่ง", "ดูหน้าจอเครื่องผ่าน เครื่อง > ดู/คุมหน้าจอสด ได้"]],
  SCREEN: ["จับภาพ/อัดหน้าจอไม่ได้", ["ปลดล็อกหน้าจอเครื่องแล้วลองใหม่", "บางแอปห้ามจับภาพหน้าจอ (จะได้ภาพดำ)", "ถ้ายังไม่ได้ ระบบบริษัทอาจล็อกการจับหน้าจอ ให้แจ้งไอที"]],
  WALL_TAP: ["เครื่องนี้ต้องกดยืนยันที่เครื่อง 1 ครั้ง (ครั้งแรกของรุ่นนี้)", ["หน้าตั้งวอลเปเปอร์ของรุ่นนี้เว็บยังไม่รู้จัก: แตะที่เครื่องตามปกติ เว็บจะดูแล้วจำไว้ ครั้งหน้ากดเองทุกเครื่องรุ่นนี้","ที่หน้าจอเครื่อง จะขึ้นหน้าตั้งวอลเปเปอร์พร้อมรูปที่เลือก (ถ้าเครื่องล็อกอยู่ ให้ปลดล็อกก่อน)", "กด ตั้งวอลเปเปอร์ (Set wallpaper)", "เลือก หน้าจอหลักและหน้าจอล็อก (Home and lock screens)", "ถ้าไม่อยากจับเครื่อง: แท็บ เครื่อง > ดู/คุมหน้าจอสด แล้วคลิกจากคอมแทนได้", "ถ้าเครื่องถามว่าจะเปิดด้วยแอปไหน ให้เลือก วอลเปเปอร์ หรือ Wallpaper"]],
  WALL_AIR: ["บางเครื่องตั้งภาพหน้าจอผ่าน Wi-Fi ไม่ได้", ["ขึ้นว่า ยังไม่รู้จักหน้าตั้งภาพของรุ่นนี้: เสียบสายเครื่องรุ่นนั้น 1 เครื่อง แล้วกด ตั้งภาพหน้าจอ (หน้าเสียบสาย > แท็บ เครื่อง) แตะที่เครื่องตามปกติ 1 ครั้ง เว็บจำให้ทั้งรุ่นทุกคอม แล้วกลับมาตั้งผ่าน Wi-Fi ได้", "ขึ้นว่า อยู่ใน iLauncher: กดที่เครื่อง > 🚪 ออก แล้วตั้งใหม่ เสร็จแล้วกด ↩ กลับเข้า", "เครื่องติดรหัสล็อกจอ: ปลดล็อกที่เครื่องก่อน แล้วตั้งใหม่"]],
  WALL_PIC: ["เปิดรูปนี้ไม่ได้", ["ใช้ไฟล์ JPG หรือ PNG (รูปจาก iPhone ที่ลงท้าย .heic ต้องแปลงเป็น JPG ก่อน)"]],
  FLASH_DL: ["โหลด Flash Kit อัตโนมัติไม่สำเร็จ", ["ตรวจว่าคอมต่อเน็ตอยู่ และลิงก์ใน ตั้งค่า > Flash Kit ถูกต้อง", "ถ้าเว็บให้เลือกไฟล์: คลิกไฟล์ Flash Kit .apk ที่ใหม่สุดในโฟลเดอร์ Downloads แล้วกด Open", "ทางสำรอง: กดปุ่ม Flash Kit มุมขวาบนเพื่อโหลดเอง แล้วใช้ เครื่อง > ติดตั้ง / อัปเดต APK"]],
  DEV_BUSY: ["เครื่องนี้กำลังทำงานอื่นอยู่", ["รอให้งานเดิมเสร็จก่อน (ดูแถบด้านล่างจอ)", "ระหว่างนี้สั่งงานเครื่องอื่นได้ตามปกติ: คลิกดาวเครื่องอื่นก่อน แล้วค่อยกดปุ่ม", "ถ้าเลือกกลุ่มไว้ และมีเครื่องในกลุ่มที่ยังทำงานอยู่ ให้รอ หรือเอาเครื่องนั้นออกจากกลุ่มก่อน"]],
  HOME_FIXED: ["เปิดหน้าหลักของเครื่องคืนให้แล้ว", ["เครื่องนี้ขึ้นแต่ภาพพื้นหลัง เพราะแอปหน้าหลักถูกปิดไว้ตอนล็อกออกงาน (เว็บรุ่นก่อน)", "เว็บเปิดคืนให้เองแล้ว และกดปุ่ม Home ให้ ถ้ายังไม่ขึ้นไอคอน ให้กด ⌂ ที่เครื่อง", "ถ้าเครื่องถามว่าจะใช้แอปไหนเป็นหน้าหลัก ให้เลือกตัวเดิม แล้วกด Always (ทุกครั้ง)", "เครื่องยังล็อกออกงานส่วนอื่นอยู่ตามเดิม"]],
  LOCK_LOST: ["เครื่องนี้เคยล็อกออกงานไว้ แต่ตอนนี้ไม่ล็อกแล้ว", ["อาจถูกรีเซ็ตเครื่อง (Factory reset) หรือมีคนปลดล็อกจากคอมเครื่องอื่น", "ถามคนที่ใช้เครื่องล่าสุดว่าเกิดอะไรขึ้น", "ตั้งกลับให้ครบในคลิกเดียว: แท็บ เครื่อง > ตั้งเครื่องใหม่ทั้งหมด (Flash Kit, ตั้งค่า, Wi-Fi, ล็อก)"]],
  GOOGLE: ["ใส่บัญชี Google ไม่สำเร็จ", ["ดูหน้าจอเครื่อง: ถ้าค้างที่หน้าล็อกอิน ทำต่อเองที่เครื่องได้เลย", "เช็กว่าเครื่องต่อ Wi-Fi อยู่ และอีเมล/รหัสถูก", "ถ้าบัญชีเปิดยืนยัน 2 ขั้นตอน: กดยืนยันที่มือถือ hub แล้วลองใหม่", "เครื่องที่ไม่มีบริการ Google จะเปิดหน้าล็อกอินไม่ได้"]],
  UNLOCK_DENIED: ["เครื่องไม่ยอมให้ปลดล็อก", ["แอปที่ล็อกยังปิดอยู่ เว็บเก็บรายชื่อไว้ให้แล้ว กดปลดล็อกอีกครั้งได้", "ถ้ายังไม่ได้ เสียบสาย USB แล้วกดปลดล็อก", "ยังไม่ได้อีก กด 💾 บันทึก Log ที่หน้าไร้สาย ส่งให้ผู้ดูแล (มีข้อความที่เครื่องตอบอยู่ในนั้น)"]],
  DEL_DENIED: ["เครื่องไม่ยอมให้ลบไฟล์ · ยังไม่มีไฟล์ไหนถูกลบ", ["ไฟล์ไม่ได้เด้งกลับมา เครื่องปฏิเสธคำสั่งลบตั้งแต่ไฟล์แรก เว็บจึงหยุดให้ ไม่ต้องกดซ้ำ", "ถ้าเครื่องใช้ iLauncher: หน้าไร้สาย กดที่เครื่อง › ช่อง ลบไฟล์ เลือก \"ออก iLauncher ก่อนลบ\" แล้วกดลบใหม่ (เว็บออก ลบ แล้วกลับเข้าให้เอง)", "กด 💾 บันทึก Log ที่หน้าไร้สาย ส่งให้ผู้ดูแล (เว็บจดสาเหตุจากเครื่องไว้แล้ว)"]],
  DEL_SOME: ["ลบเสร็จบางเครื่อง · บางเครื่องยังไม่สำเร็จ", ["เครื่องที่ลบเสร็จแล้วไม่ต้องทำซ้ำ ดูชื่อเครื่องที่เหลือที่บรรทัดรายละเอียดด้านล่าง", "เครื่องที่ไม่ยอมให้ลบ: เลือก \"ออก iLauncher ให้\" ที่แถบล่างของหน้าไร้สาย แล้วลบอีกครั้ง", "ออก iLauncher ไม่ได้ หรือยังไม่กลับเข้า: กดที่เครื่องนั้น แล้วทำต่อที่ช่อง iLauncher ในการ์ด"]],
  UNKNOWN: ["เกิดข้อผิดพลาด", ["ถ่ายภาพหน้าจอส่วน Log ด้านล่างส่งให้ผู้ดูแล", "ลองถอดสายแล้วเชื่อมต่อใหม่"]]
};

/* =====================================================================
   Small UI helpers
   ===================================================================== */
// The log is also kept on this computer for 3 days (IndexedDB, nothing is sent), so that one press gives a file to send.
// E-mail addresses and Wi-Fi login names never get into it.
const LOG_DAYS = 3, LOG_MAX = 12000;
let logNew = [];
const logClean = (m) => String(m).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[อีเมล]").replace(/((?:ด้วยรหัส|ล็อกอิน Wi-Fi|: รหัส) )\S+/g, "$1***");
async function logFlush() {
  if (!logNew.length) return;
  const add = logNew; logNew = [];
  try {
    const db = await idb(), since = Date.now() - LOG_DAYS * 86400000;
    await new Promise((res, bad) => {      // read and write in one go: two tabs may be open
      const t = db.transaction("kv", "readwrite"), o = t.objectStore("kv"), g = o.get("runLog");
      g.onsuccess = () => o.put([...(g.result || []), ...add].filter((x) => x[0] > since).slice(-LOG_MAX), "runLog");
      t.oncomplete = res; t.onerror = t.onabort = () => bad(t.error);
    });
    db.close();
  } catch (e) { logNew = [...add, ...logNew].slice(-LOG_MAX); }      // could not be written: still in the file as long as the page is open
}
setInterval(logFlush, 5000);
let hidAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { hidAt = Date.now(); note("หน้าเว็บถูกพับ/อยู่หลังแท็บอื่น"); logFlush(); }
  else if (hidAt) { note("กลับมาเปิดหน้าเว็บ · พับไป " + Math.round((Date.now() - hidAt) / 1000) + " วิ"); hidAt = 0; }
});
/* Settings that can make a wireless link drop (Wi-Fi, sleep, power saving, ADB), read from every device and set side by side in the log file.
   Reading only, and only numbers and on/off values: names, addresses, passwords and keys are left out */
const setsOf = new Map();      // serial -> { key: value }
const SET_ASK = "(for n in global system secure; do settings list $n 2>/dev/null; done; echo deviceidle_enabled=$(dumpsys deviceidle enabled 2>/dev/null | head -n 1)) | grep -iE '^[a-z0-9_.]*(wifi|wlan|roam|band|sleep|doze|idle|power|battery|standby|screen_off|stay_on|airplane|adb|background)[a-z0-9_.]*='";
function readSets(out) {
  const o = {};
  for (const l of out.split("\n")) { const m = l.trim().match(/^([\w.]+)=(-?\d{1,12}|true|false)$/i); if (m && !/pass|psk|key|token|secret|ssid|mac|addr|name|account|serial|imei|phone/i.test(m[1])) o[m[1]] = m[2]; }
  return o;
}
function setRows() {
  const all = [...setsOf].map(([s, sets]) => ({ n: st.nameOf(s) || s.slice(-6), sets })), same = [], diff = [];
  for (const k of [...new Set(all.flatMap((x) => Object.keys(x.sets)))].sort()) {
    const by = new Map(); for (const x of all) { const v = x.sets[k] ?? "ไม่มีค่า"; by.set(v, [...(by.get(v) || []), x.n]); }
    if (by.size === 1) same.push(k + "=" + [...by.keys()][0]);
    else diff.push(by.size > 8 ? `${k}: ต่างกันแทบทุกเครื่อง (${by.size} ค่า)` : `${k}: ` + [...by].sort((a, b) => b[1].length - a[1].length).map(([v, n]) => `${v} (${n.length}) ${n.join(", ")}`).join(" | "));
  }
  return ["", `== ตั้งค่าที่เกี่ยวกับการหลุด (อ่านมา ${all.length} เครื่อง) ==`, "ต่างกัน:", ...(diff.length ? diff : ["-"]), "เหมือนกันทุกเครื่อง: " + (same.join(" · ") || "-")];
}
/** everything needed to look into a problem, as one text file: this page, every device, why links broke, the log of 3 days */
async function logFile() {
  await logFlush();
  const kept = [...((await kvGet("runLog")) || []), ...logNew], yes = (v) => (v ? "ใช่" : "ไม่"), sec = (t) => isoTime(t) + ":" + String(new Date(t).getSeconds()).padStart(2, "0");
  const rows = wifiAllRows().map((x) => {
    const s = x.r && x.r.serial, d = s && devices.get(s), b = (d && d.info && d.info.battery) || (x.r && x.r.battery), lv = b && typeof b === "object" ? b.level : b;
    return [x.name, x.r && x.r.model, s, x.t, x.addr, x.seen ? sec(x.seen) : "", lv != null && lv !== "" ? "แบต " + lv + "%" : "", s && x.k !== "wifi" && x.k !== "usb" ? x.w : "", d && d._ask ? "รอคำตอบ " + Math.round((Date.now() - d._ask) / 1000) + " วิ" : "",
      x.r && x.r.ssid ? "Wi-Fi " + x.r.ssid + " (" + sec(x.r.ssidAt) + ")" + (x.r.ssidHist || []).map((h) => " ก่อนหน้า " + h.ssid).join("") : "", x.r && x.r.wifiMac ? "MAC จริง " + x.r.wifiMac : "", x.r && x.r.wifiMacUsed ? "MAC ที่ใช้ " + x.r.wifiMacUsed + (macRandom(x.r.wifiMacUsed) ? " (สุ่ม)" : "") : ""].map((v) => v || "-").join(" | ");
  });
  // devices that work next to devices that do not: does the network or the kind of MAC make the difference?
  const cmp = new Map();
  for (const x of wifiAllRows()) {
    if (!x.r || !["wifi", "lost", "cable"].includes(x.k)) continue;
    const m = x.r.wifiMacUsed, k = `${x.r.model || "?"} · ${x.r.ssid || "ไม่รู้ Wi-Fi"} · ${m ? (macRandom(m) ? "MAC สุ่ม" : "MAC จริง") : "ไม่รู้ MAC"}`, c = cmp.get(k) || [0, 0]; c[x.k === "wifi" ? 0 : 1]++; cmp.set(k, c);
  }
  const cmpRows = [...cmp].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]).map(([k, c]) => `${k}: ต่ออยู่ ${c[0]} · ต่อไม่ได้ ${c[1]}`);
  const drops = st.load("dropWhy", []).map((x) => { const { t, s, ms, many, why, ...rest } = x; return [sec(t), st.nameOf(s) || s, "หาย " + Math.round(ms / 1000) + " วิ", "พร้อมกันอีก " + many, why, JSON.stringify(rest)].join(" | "); });
  return logClean(["IDATA TOOLS · ไฟล์ Log", "สร้างเมื่อ: " + sec(Date.now()), "เบราว์เซอร์: " + navigator.userAgent,
    `ตัวกลาง: เปิดอยู่ ${yes(wifi.up)} · รุ่นใหม่ ${yes(wifi.direct)} · ต่อพร้อมกันได้ ${yes(wifi.fast)} · รุ่นล่าสุด ${yes(wifi.calm)}`,
    "", `== เครื่องทั้งหมด (${rows.length}) ==`, ...rows, "", "== เทียบเครื่องที่ต่ออยู่กับเครื่องที่ต่อไม่ได้ ==", ...cmpRows, ...setRows(), "", `== สาเหตุที่หลุดบนคอมนี้ (${drops.length}) ==`, ...drops, "", `== Log ${LOG_DAYS} วันล่าสุด (${kept.length} บรรทัด, ใหม่อยู่ล่าง) ==`, ...kept.map(([t, m]) => sec(t) + "  " + m)].join("\r\n"));
}
/** details for the log file only, never shown on the page: how and when each wireless link broke and came back */
const note = (msg) => { logNew.push([Date.now(), "# " + msg]); };
const trace = (s, msg) => { logNew.push([Date.now(), "# " + (st.nameOf(s) || String(s).slice(-6)) + ": " + msg]); };
function log(msg) {
  logNew.push([Date.now(), logClean(msg)]);
  const t = new Date().toLocaleTimeString("th-TH");
  $("log").textContent = `[${t}] ${msg}\n` + $("log").textContent.slice(0, 20000);
  const w = $("wfLog");   // the Wi-Fi page shows the same log
  if (w) w.textContent = $("log").textContent;
  if ($("setMsg") && document.body.classList.contains("mode-set")) $("setMsg").textContent = msg;   // the settings page shows the newest line
}
// Progress toast at the bottom + tab title. Several jobs can run at once (one per device), one line each.
const TITLE = "IDATA TOOLS";
/*
 * Author mark. Kept in several places on purpose (plain text, base64, a faint label on the page, the build banner,
 * the login page and the device notification), and put back if someone removes the label from the page.
 */
const AUTHOR = (() => { try { return atob("VEhBTkFXQVQgUEhVVFRBUklU"); } catch (e) { return "THANAWAT PHUTTARIT"; } })();
function authorMark() {
  const put = () => {
    if (document.getElementById("wm-a")) return;
    const m = document.createElement("div");
    m.id = "wm-a"; m.setAttribute("aria-hidden", "true"); m.textContent = "made by " + AUTHOR;
    m.style.cssText = "position:fixed;left:10px;bottom:4px;z-index:1;font:500 9px/1 system-ui,sans-serif;letter-spacing:.12em;color:rgba(200,210,235,.16);pointer-events:none;user-select:none;text-transform:uppercase";
    document.body.appendChild(m);
  };
  put();
  new MutationObserver(put).observe(document.body, { childList: true });
  console.info("%cIDATA TOOLS%c · created by " + AUTHOR, "font-weight:700;color:#e8be5a", "color:#8a93ad");
}
const toast = { lines: new Map(), last: null, timer: null, firstStart: 0 };
function busyMsg(t, key) {
  // no key: the detail belongs to the job started most recently
  if (!key) key = toast.last || "misc";
  if (t) {
    const j = toast.lines.get(key);
    if (j) j.text = t; else { toast.lines.set(key, { text: t, start: Date.now() }); if (key.startsWith("job")) toast.last = key; }
    if (!toast.firstStart) toast.firstStart = Date.now();
  } else {
    toast.lines.delete(key);
    if (toast.last === key) toast.last = [...toast.lines.keys()].reverse().find((k) => k.startsWith("job")) || null;
    if (key === "prog") $("busy").classList.remove("prog");
  }
  paintBusy();
}
function paintBusy() {
  const b = $("busy");
  if (toast.lines.size) {
    // one row per line, kept between repaints so its Stop button stays clickable while the seconds tick
    for (const r of [...b.children]) if (!toast.lines.has(r.dataset.k)) r.remove();
    for (const [k, j] of toast.lines) {
      let row = b.querySelector(`[data-k="${k}"]`);
      if (!row) {
        row = el("div", { class: "busy-row", "data-k": k }, el("span"));
        const job = jobs.get(k);
        if (job && job.devs.length) row.append(el("button", { class: "busy-stop", text: "หยุด", title: "หยุดคำสั่งนี้ (ส่วนที่ทำไปแล้วจะไม่ย้อนกลับ)", onclick: () => stopJob(k) }));
        if (k.startsWith("q")) { row.classList.add("queued"); row.append(el("button", { class: "busy-stop", text: "ยกเลิก", title: "เอาออกจากคิว", onclick: () => cancelQueued(k) })); }
        b.append(row);
      }
      const sec = Math.round((Date.now() - j.start) / 1000);
      row.firstChild.textContent = j.text + (sec >= 3 ? ` · ${sec} วิ` : "");
    }
    b.hidden = false; document.title = `⏳ ${TITLE}`;
    if (!toast.timer) toast.timer = setInterval(paintBusy, 1000);
  } else {
    b.hidden = true; b.classList.remove("prog"); clearInterval(toast.timer); toast.timer = null;
    const long = toast.firstStart && Date.now() - toast.firstStart > 8000;
    toast.firstStart = 0;
    document.title = long ? `✅ เสร็จแล้ว · ${TITLE}` : TITLE;
    if (long) setTimeout(() => { if (!toast.lines.size) document.title = TITLE; }, 15000);
  }
}

// Big card while waiting for someone to tap "Allow" on the device; it names every device still waiting
let authTimer = null;
const pending = new Set();   // serials waiting for "Allow"
const ALLOW_TIP = "รอกด Allow ที่เครื่อง · ปลดล็อกจอ ติ๊ก Always allow (อนุญาตเสมอ) แล้วกด Allow · ครั้งเดียว ใช้ได้ทั้งแบบสายและไร้สาย";
function authWait(on, serial) {
  const c = $("authWait"), was = pending.has(serial);
  if (serial) on ? pending.add(serial) : pending.delete(serial);
  else if (!on) pending.clear();
  if (serial && on !== was) on ? addNote(serial, ALLOW_TIP) : addDrop(serial, ALLOW_TIP);
  const show = on || pending.size > 0;
  if ($("authWho")) $("authWho").textContent = pending.size ? "เครื่องที่รอ: " + [...pending].map((s) => "รหัส " + s.slice(-6)).join(", ") : "";
  if (c.hidden === !show) { renderDevicesSoon(); return; }
  clearTimeout(authTimer);
  c.hidden = !show;
  $("authMore").hidden = true;
  if (show) { c.scrollIntoView({ behavior: "smooth", block: "nearest" }); authTimer = setTimeout(() => ($("authMore").hidden = false), 15000); }
  renderDevicesSoon();
}
let rdTimer = 0;
function renderDevicesSoon() { clearTimeout(rdTimer); rdTimer = setTimeout(() => { if (typeof renderDevices === "function") renderDevices(); }, 0); }

function showHelp(code, detail, info) {
  const [title, steps, link] = HELP[HELP[code] ? code : "UNKNOWN"];
  const box = $("help");
  box.classList.toggle("info", !!info);
  box.replaceChildren(
    el("div", { class: "help-title", text: title }),
    el("ol", {}, steps.map((s) => el("li", { text: s })))
  );
  if (link) box.append(el("a", { href: link.url, target: "_blank", rel: "noopener", class: "btn-link", text: link.label }));
  if (detail && detail !== code) box.append(el("div", { class: "help-detail", text: "รายละเอียด: " + detail }));
  box.append(el("div", { class: "row end" }, el("button", { text: "ปิด", onclick: () => (box.hidden = true) })));
  box.hidden = false;
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function codeOf(e) {
  const m = String((e && e.message) || e);
  if (HELP[m]) return m;
  if (/^ลบเสร็จ \d+ เครื่อง · ไม่สำเร็จ/.test(m)) return "DEL_SOME";
  if (/auth|unauthor/i.test(m)) return "AUTH";
  if (/disconnect|closed|transfer|NetworkError|NotFoundError/i.test(m)) return "UNPLUGGED";
  return "UNKNOWN";
}

/*
 * Jobs lock only the devices they work on. While one device is deleting, the others (and the rest of the page)
 * stay usable; a second job on a device that is already busy is refused with a clear message.
 */
let jobSeq = 0;
const jobs = new Map();   // running jobs by toast key, for the Stop buttons
/** Stop button: end the commands running on the job's devices; the job then ends as "หยุดแล้ว" */
async function stopJob(key) {
  const job = jobs.get(key);
  if (!job || job.stopped) return;
  job.stopped = true;
  busyMsg("กำลังหยุด " + job.name + " ...", key);
  await Promise.all(job.devs.map((d) => (d.stop ? d.stop() : null)).filter(Boolean).map((p) => p.catch(() => {})));
}
const anyBusy = () => toast.lines.size > 0;
/*
 * Jobs on a device that is already working: looking and reading (screenshot, files, app list, Wi-Fi scan ...) run
 * at the same time; anything that changes the device waits in a queue and starts by itself when the device is free,
 * in the order it was asked. The queue shows as small "รอคิว" rows in the job bar, each with a cancel button.
 */
const LIGHT_JOBS = ["เปิดไฟล์ในเครื่อง", "เปิดโฟลเดอร์", "ย้อนกลับ", "หาไฟล์ใหญ่", "หารูปอื่นในเครื่อง", "โหลดรายชื่อแอป", "อ่านข้อมูลเครื่อง",
  "อัปเดตตัวเลข", "จับภาพหน้าจอ", "อัดวิดีโอหน้าจอ", "หาเครื่อง", "เปิดหน้าจอ", "เช็ก Wi-Fi", "ค้นหา Wi-Fi", "บันทึก log", "แก้แป้นพิมพ์ไม่ขึ้น", "เปลี่ยนแป้นพิมพ์", "ปิด Autofill"];
const isLight = (name) => LIGHT_JOBS.some((n) => name.startsWith(n));
const queue = [];
let queueSeq = 0;
function queueLine(q) {
  const who = q.devs.length === 1 ? label(q.devs[0]) : `${q.devs.length} เครื่อง`;
  const wait = q.devs.find((d) => d.busy);
  busyMsg(`รอคิว: ${q.name} · ${who}${wait ? ` (หลัง${wait.busy})` : ""}`, q.key);
}
function drainQueue() {
  for (const q of [...queue]) {
    q.devs = q.devs.filter((d) => !d.closed);
    if (!q.devs.length) { queue.splice(queue.indexOf(q), 1); busyMsg("", q.key); log(`ยกเลิกคิว ${q.name}: เครื่องถูกถอดออกแล้ว`); q.resolve(); continue; }
    const earlier = queue.slice(0, queue.indexOf(q));
    if (q.devs.some((d) => d.busy || earlier.some((e) => e.devs.includes(d)))) { queueLine(q); continue; }
    queue.splice(queue.indexOf(q), 1);
    busyMsg("", q.key);
    log(`เริ่มงานในคิว: ${q.name}`);
    runNow(q.name, q.fn, q.helpCode, q.opts, q.devs, q.one && !q.one.closed ? q.one : null).then(q.resolve, q.resolve);
  }
}
function cancelQueued(key) {
  const i = queue.findIndex((q) => q.key === key);
  if (i < 0) return;
  const [q] = queue.splice(i, 1);
  busyMsg("", key); log(`ยกเลิกคิว: ${q.name}`); q.resolve(false);
  drainQueue();
}
/** the status centre on other computers shows what is being done to a device: told at the start and at the end only */
function tellJob(serials, kind) { if (auth.me.role !== "local") for (const serial of serials) auth.apiPost("/api/mon/job", { serial, kind }).catch(() => {}); }
async function run(name, fn, helpCode, opts = {}) {
  let devs = [], one = null;
  if (!opts.free) { try { devs = targets(); } catch (e) {} try { one = cur(); } catch (e) {} }
  const light = isLight(name);
  if (!light && devs.length && (devs.some((d) => d.busy) || queue.some((q) => q.devs.some((d) => devs.includes(d))))) {
    return new Promise((resolve) => {
      const q = { key: "q" + ++queueSeq, name, fn, helpCode, opts, devs, one, resolve };
      queue.push(q); queueLine(q);
      log(`${name}: ${devs.length === 1 ? label(devs[0]) : devs.length + " เครื่อง"} กำลังทำงานอื่นอยู่ เข้าคิวไว้แล้ว จะเริ่มเองเมื่อเครื่องว่าง`);
    });
  }
  return runNow(name, fn, helpCode, opts, devs, one);
}
async function runNow(name, fn, helpCode, opts, devs, one = null) {
  const light = isLight(name);
  const key = "job" + ++jobSeq;
  // the job record lets the Stop button reach every device it touches (fn may add more with job.devs.push)
  const job = { name, devs: [...devs], stopped: false };
  jobs.set(key, job);
  const told = /ติดตั้ง|ลงแอป/.test(name) ? devs.filter((d) => wifiReady(d.serial)).map((d) => d.serial) : [];
  tellJob(told, "install");
  if (!light) devs.forEach((d) => { d.stopped = false; d.busy = name; if (!d.status || d.status.done) setStatus(d, { title: shortJob(name) }); });
  if (devs.length) renderDevicesSoon();
  $("help").hidden = true;
  busyMsg(name + (devs.length === 1 ? " · " + label(devs[0]) : devs.length > 1 ? ` · ${devs.length} เครื่อง` : "") + " ...", key);
  log(name + " ...");
  let outcome = "ok";
  try {
    // a queued job reads its own devices while it sets itself up (until its first wait), then lets go
    pinnedDevs = devs.length ? devs : null; pinnedCur = one;
    let p;
    try { p = fn(job); } finally { pinnedDevs = null; pinnedCur = null; }
    const r = await p;
    if (job.stopped) outcome = "stopped"; else if (r === false) outcome = "cancel"; else { log(name + " เสร็จแล้ว"); noteRecent(name, devs.length); } }
  catch (e) {
    if (job.stopped) outcome = "stopped";
    else { outcome = "err"; console.error(e); log(name + " ล้มเหลว: " + (e && e.message)); showHelp(helpCode && codeOf(e) === "UNKNOWN" ? helpCode : codeOf(e), String((e && e.message) || e)); }
  }
  finally {
    if (outcome === "stopped") log(`หยุด${name}แล้ว (ส่วนที่ทำไปแล้วยังอยู่ ไม่ย้อนกลับ)`);
    new Set(job.devs).forEach((d) => {
      if (light && outcome !== "stopped") return;   // a light job never held the device
      if (d.busy === name) d.busy = null;
      d.stopped = false;
      if (outcome === "stopped") { setStatus(d, { title: "หยุดแล้ว", done: true }); return; }
      // a job that set its own finished status keeps it; otherwise show the generic outcome
      if (d.status && !d.status.done) setStatus(d, outcome === "cancel" ? null : outcome === "err" ? { title: "ไม่สำเร็จ", err: true, done: true } : { title: "เสร็จแล้ว", done: true });
    });
    jobs.delete(key);
    tellJob(told, "");
    busyMsg("", key);
    if (devs.length) renderDevicesSoon();
    drainQueue();
  }
}

/** A dialog with several answers: choices = [[key, label], ...]; resolves to the key, or null when cancelled */
function choiceBox(text, choices) { return oneDialog(() => choiceNow(text, choices)); }
function choiceNow(text, choices) {
  return new Promise((resolve) => {
    let pick = null;
    $("dlgList").replaceChildren(el("div", { class: "choice-list" }, ...choices.map(([k, t], i) => el("button", { class: i ? "" : "blue", text: t, onclick: () => { pick = k; $("dlgOk").click(); } }))));
    $("dlgOk").hidden = true;
    confirmNow(text).then((ok) => { $("dlgOk").hidden = false; $("dlgList").replaceChildren(); resolve(ok ? pick : null); });
  });
}

/** Ask for one line of text; resolves to the text (may be empty) or null when cancelled */
function promptBox(text, value, placeholder, secret) { return oneDialog(() => promptNow(text, value, placeholder, secret)); }
function promptNow(text, value, placeholder, secret) {
  return new Promise((resolve) => {
    $("dlgText").textContent = text;
    const inp = $("dlgInput"); inp.hidden = false; inp.value = value || ""; inp.placeholder = placeholder || ""; inp.type = secret ? "password" : "text";
    $("dlg").hidden = false; inp.focus(); inp.select();
    const done = (v) => { $("dlg").hidden = true; inp.hidden = true; if (secret) { inp.value = ""; inp.type = "text"; } $("dlgOk").onclick = $("dlgNo").onclick = inp.onkeydown = null; resolve(v); };
    $("dlgNo").onclick = () => done(null);
    $("dlgOk").onclick = () => done(inp.value.trim());
    inp.onkeydown = (e) => { if (e.key === "Enter") done(inp.value.trim()); };
  });
}
/*
 * The device's name is also kept on the device itself, so any computer or phone shows it as soon as it is plugged in.
 * The device's copy wins (it is the latest one set anywhere); a name known only here is written to the device.
 */
const NAME_FILE = "/data/local/tmp/idata-tools-name.txt";
async function syncName(d) {
  const onDev = (await d.sh(`cat ${NAME_FILE} 2>/dev/null`)).out.trim().slice(0, 24);
  const here = st.nameOf(d.serial);
  if (onDev && onDev !== here) { st.setName(d.serial, onDev); st.updateRegistry(d.serial, { name: onDev }); }
  else if (!onDev && here) await writeName(d, here);
}
const writeName = (d, name) => d.sh(name ? `printf '%s\n' ${q(name)} > ${NAME_FILE}` : `rm -f ${NAME_FILE}`);

/** Make a device easy to spot on the desk: screen flashes bright/dark 5 times and it vibrates, brightness restored */
// It stops by itself after a few seconds; Stop (or an error) part way still puts the brightness back
async function signalDevice(d) {
  await d.sh("input keyevent 224");
  setStatus(d, { title: "ส่งสัญญาณ", big: "📳" });
  const was = (await d.sh("settings get system screen_brightness_mode; settings get system screen_brightness")).out.trim().split(/\s+/);
  const mode = /^\d+$/.test(was[0] || "") ? was[0] : "1", bright = /^\d+$/.test(was[1] || "") ? was[1] : "150";
  const restore = `settings put system screen_brightness ${bright}; settings put system screen_brightness_mode ${mode}`;
  try {
    await d.sh(["(cmd vibrator vibrate 1500 idata 2>/dev/null || cmd vibrator_manager synced oneshot 1500 2>/dev/null) >/dev/null 2>&1",
      "settings put system screen_brightness_mode 0",
      "for i in 1 2 3 4 5; do settings put system screen_brightness 255; sleep 0.35 2>/dev/null || sleep 1; settings put system screen_brightness 3; sleep 0.35 2>/dev/null || sleep 1; done",
      restore].join("; "));
  } finally {
    const st0 = d.stopped; d.stopped = false;
    try { await d.sh(restore); } catch (e) {} finally { d.stopped = st0; }
  }
  d.info.screenOn = true;
  setStatus(d, { title: "เครื่องนี้", big: "👋", done: true });
}
async function nameDevice(d) {
  // flash + vibrate the device being named, so it is clear which one on the desk gets the name
  signalDevice(d).catch(() => {});
  const v = await promptBox(`ตั้งชื่อเครื่อง ${d.info.model || ""} รหัส ${d.serial}\n(เครื่องที่จอกะพริบและสั่นอยู่ตอนนี้)\nชื่อจะผูกกับรหัสเครื่องนี้ จำไว้ตลอด เสียบครั้งหน้าขึ้นชื่อเอง (เว้นว่าง = ลบชื่อ)`, st.nameOf(d.serial), "เช่น 07 หรือ K3S-07 หรือ ชื่อคนถือ");
  if (v === null) return;
  const taken = Object.entries(st.names()).find(([s, n]) => s !== d.serial && v && n.toLowerCase() === v.toLowerCase());
  if (taken && !(await confirmBox(`ชื่อ "${v}" ใช้กับเครื่อง ${taken[0]} อยู่แล้ว ใช้ซ้ำไหม?`))) return;
  st.setName(d.serial, v);
  st.updateRegistry(d.serial, { name: v });
  await writeName(d, v).catch(() => log("บันทึกชื่อลงเครื่องไม่ได้ (ชื่อยังจำไว้ในคอมนี้)"));
  log(v ? `ตั้งชื่อ ${d.serial} ว่า "${v}"` : `ลบชื่อของ ${d.serial}`);
  renderAll(); renderRegistry();
}

let dlgChain = Promise.resolve();
const oneDialog = (open) => { const p = dlgChain.then(open); dlgChain = p.catch(() => {}); return p; };
// opts.check: a sentence the user must tick before OK · opts.info: only an OK button (a summary, nothing to cancel)
function confirmBox(text, word, opts) { return oneDialog(() => confirmNow(text, word, opts)); }
function confirmNow(text, word, opts = {}) {
  return new Promise((resolve) => {
    $("dlgText").textContent = text;
    const inp = $("dlgInput"); inp.value = ""; inp.hidden = !word; inp.placeholder = word ? `พิมพ์ ${word} เพื่อยืนยัน` : "";
    const chk = $("dlgCheck"); chk.checked = false; $("dlgCheckRow").hidden = !opts.check; $("dlgCheckText").textContent = opts.check || "";
    $("dlgNo").hidden = !!opts.info; $("dlgOk").textContent = opts.info ? "ตกลง" : "ยืนยัน";
    $("dlg").hidden = false;
    (word ? inp : $("dlgOk")).focus();
    const done = (v) => { $("dlg").hidden = true; $("dlgCheckRow").hidden = true; $("dlgNo").hidden = false; $("dlgOk").textContent = "ยืนยัน"; $("dlgOk").onclick = $("dlgNo").onclick = inp.onkeydown = null; resolve(v); };
    const err = $("dlgErr"); err.textContent = "";
    const ok = () => {
      if (opts.check && !chk.checked) { err.textContent = "ติ๊กช่องยืนยันก่อน"; return; }
      if (word && auth.confirmWord(inp.value) !== word) {
        // most often the password was typed here, or the keyboard was still on Thai
        err.textContent = `พิมพ์คำว่า ${word} (ภาษาอังกฤษ ตัวพิมพ์ใหญ่หรือเล็กก็ได้) ไม่ใช่รหัสผ่าน · รหัสผ่านจะถามในขั้นถัดไป`;
        inp.focus(); inp.select(); return;
      }
      done(true);
    };
    $("dlgNo").onclick = () => done(false);
    $("dlgOk").onclick = ok;
    inp.onkeydown = (e) => { if (e.key === "Enter") ok(); };
  });
}

/** Ask which plugged-in devices to use. One device = no question. Returns [] if cancelled */
function pickDevices(title) {
  const g = groupDevs();
  if (g.length) return Promise.resolve(g);
  const ds = all();
  if (ds.length <= 1) return Promise.resolve(ds.length ? [cur()] : []);
  return new Promise((resolve) => {
    $("dlgText").textContent = title + "\nเลือกเครื่องที่ต้องการ:";
    $("dlgInput").hidden = true;
    const boxes = ds.map((d) => { const c = el("input", { type: "checkbox" }); c.checked = d.serial === selected; return [d, c]; });
    const allBox = el("input", { type: "checkbox" });
    allBox.addEventListener("change", () => boxes.forEach(([, c]) => (c.checked = allBox.checked)));
    $("dlgList").replaceChildren(el("label", {}, allBox, el("b", { text: "เลือกทุกเครื่อง" })), ...boxes.map(([d, c]) => el("label", {}, c, label(d))));
    $("dlg").hidden = false;
    const done = (v) => { $("dlg").hidden = true; $("dlgList").replaceChildren(); $("dlgOk").onclick = $("dlgNo").onclick = null; resolve(v); };
    $("dlgNo").onclick = () => done([]);
    $("dlgOk").onclick = () => { const v = boxes.filter(([, c]) => c.checked).map(([d]) => d); if (v.length) done(v); };
  });
}

function human(kb) {
  kb = Math.max(0, Math.round(kb || 0));
  if (kb >= 1048576) return (kb / 1048576).toFixed(1) + " GB";
  if (kb >= 1024) return (kb / 1024).toFixed(0) + " MB";
  return kb + " KB";
}
const fmtTime = (ts) => new Date(ts).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
const isoTime = (ts) => { const d = new Date(ts); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const stamp = () => isoTime(Date.now()).replace(/[- :]/g, "").replace(/^(\d{8})/, "$1-");

function download(data, name, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = el("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/* =====================================================================
   Devices (several can be plugged in at once)
   ===================================================================== */
const devices = new Map();   // serial -> Device
let selected = null;

// While a queued job starts, the devices it was asked for (not whatever is selected by then)
let pinnedDevs = null, pinnedCur = null;
function cur() {
  if (pinnedCur) return pinnedCur;
  const d = devices.get(selected);
  if (!d || d.closed) throw new Error("NOT_CONNECTED");
  return d;
}
const all = () => [...devices.values()].filter((d) => !d.closed);
// the home page shows only devices on the cable; Wi-Fi ones live on the Wi-Fi page
const usbAll = () => all().filter((d) => d.via !== "wifi");
const targets = () => {
  if (pinnedDevs) return pinnedDevs;
  const g = groupDevs();
  if (g.length) return g;
  const ad = $("allDev");
  return ad && ad.checked && devices.size > 1 ? all() : [cur()];
};
// A named device shows its name first ("เครื่อง 07 · 294734"), otherwise model + last 6 of the serial
const label = (d) => { const n = st.nameOf(d.serial); return (n || d.info.model || "เครื่อง") + " · " + d.serial.slice(-6); };
const shortName = (d) => st.nameOf(d.serial) || d.serial.slice(-6);

// has this device ever been reached over Wi-Fi from this hub (so no setup is needed any more)?
// Locking over Wi-Fi is only for a device that has been on a cable at least once (someone had it in hand and pressed Allow):
// usbAt = plugged in, wifiSince = added with the cable through "＋ เพิ่มเครื่อง". Unlocking is never held back.
const cabled = (serial) => !!registryRows().find((x) => x.serial === serial && (x.usbAt || x.wifiSince));
const NO_CABLE = "ยังไม่เคยเสียบสาย ล็อกผ่าน Wi-Fi ไม่ได้ · เสียบสาย USB กับเว็บ 1 ครั้งก่อน";
const wifiReady = (serial) => { try { const r = registryRows().find((x) => x.serial === serial); return !!(r && (r.wifiAddr || r.wifiOkAt)); } catch (e) { return false; } };
// the "not in the wireless system yet" tag on the cable page: over to the Wi-Fi page, which adds the plugged device
function wifiGuide(d) { setMode("wifi"); wifiAddMode(true); wifiAddStep(d); }
// read which access point each connected device is on and keep it in the register (so a device that drops still has its last place)
/* Which Wi-Fi a device is on and with which MAC: IT lets registered MACs in, so a device on another network or with a made-up MAC
   can look "gone". Nothing is changed on the device; the page only writes it down and says what differs from the devices that work. */
const ssidOf = (t) => { const m = /(?:^|[^B])SSID: ?"?([^",\n]+)"?/.exec(String(t || "")), s = m ? m[1].trim() : ""; return /^<|unknown ssid/i.test(s) ? "" : s; };
const ssidBase = (s) => String(s || "").replace(/[\s_-]*(2\.4|5)\s*G(Hz)?$/i, "");      // the 2.4G and 5G names are one network
function ssidSeen(s, ssid) {
  if (!ssid || /^<|unknown ssid/i.test(ssid)) return;
  const r = st.registry()[s] || {}, now = Date.now(), upd = { ssid, ssidAt: now };
  if (r.ssid && r.ssid !== ssid) {
    upd.ssidHist = [{ ssid: r.ssid, until: now }, ...(r.ssidHist || [])].slice(0, 5);
    log(`${st.nameOf(s) || s.slice(-6)}: เปลี่ยน Wi-Fi จาก ${r.ssid} เป็น ${ssid}`);
  }
  st.updateRegistry(s, upd);
}
/** the network most devices that work over the air are on right now (3 or more, else nobody can tell) */
function ssidUsual() {
  const n = new Map(), reg = st.registry();
  for (const d of wifiDevs()) if (d.via === "wifi") { const b = ssidBase((reg[d.serial] || {}).ssid); if (b) n.set(b, (n.get(b) || 0) + 1); }
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 3 ? top[0] : "";
}
/** what is different about this device's Wi-Fi, in words; "" = nothing that is known */
function wifiOdd(s) {
  const r = registryRows().find((x) => x.serial === s) || {}, u = ssidUsual(), out = [];
  if (r.ssid && u && ssidBase(r.ssid) !== u) out.push(`เกาะ Wi-Fi ${r.ssid} แต่เครื่องที่ต่อได้ส่วนใหญ่อยู่ ${u}`);
  if (r.wifiMacUsed && macRandom(r.wifiMacUsed)) out.push("ใช้ MAC สุ่ม " + r.wifiMacUsed + (r.wifiMac ? " (MAC จริง " + r.wifiMac + ")" : "") + " อาจไม่ตรงกับที่ลงทะเบียนกับ IT");
  return out.join(" · ");
}
async function wifiReadAps(ds, quiet) {
  let n = 0;
  for (const d of ds) {
    if (quiet && d._ask) continue;      // it owes an answer already
    try {
      const r = await adb.wifiAp(d);
      if (r) ssidSeen(d.serial, r.ssid);
      if (!r) { if (!quiet) log(label(d) + ": ไม่ได้ต่อ Wi-Fi หรืออ่าน AP ไม่ได้"); continue; }
      st.updateRegistry(d.serial, { apBssid: r.bssid, apRssi: r.rssi, apAt: Date.now() });
      if (!quiet) { const m = trkAp(r.bssid); log(label(d) + ": อยู่ " + (m ? m.ap.name + " · " + zoneName(trkZ(m.ap.zone)) : "AP ที่ไม่อยู่ในตาราง (" + r.bssid + ")") + (r.rssi != null ? " · สัญญาณ " + r.rssi + " dBm" : "")); }
      n++;
    } catch (e) { if (!quiet) log(label(d) + ": ถามตำแหน่งไม่ได้: " + (e.message || e)); }
  }
  return n;
}
async function trkMapLoad() {
  if (trkMap || trkEdit || auth.me.role === "local") return;
  try { const m = await auth.apiGet("/api/tracker/map"); if (m && Array.isArray(m.zones) && !trkEdit) trkMap = m; } catch (e) { /* tracker map not loaded */ }
}
// the "where is it" jump: read the current place of the connected ones, then open the Tracker map and make them blink
async function wifiLocate(serials) {
  if (!serials.length) return wfSay("ยังไม่มีเครื่องที่ต่ออยู่ให้ถามตำแหน่ง", true);
  const ds = serials.map((s) => devices.get(s)).filter((d) => d && !d.closed);
  if (ds.length) { wfSay("กำลังถามเครื่อง " + ds.length + " เครื่องว่าอยู่ AP ไหน..."); await wifiReadAps(ds, false); }
  if (auth.me.role === "local") return wfSay("อ่านตำแหน่งแล้ว (ดูที่บันทึก) · บัญชีนี้ใช้หน้า Tracker ไม่ได้", true);
  await trkMapLoad();
  const rows = (trkAt = 0, trkAll());
  const known = serials.filter((s) => rows.some((x) => x.serial === s));
  if (!known.length) return wfSay("ยังไม่รู้ตำแหน่งของเครื่องที่เลือก (ไม่ได้ต่อ Wi-Fi และไม่เคยอ่าน AP)", true);
  wfSay("อ่านตำแหน่งแล้ว " + known.length + " เครื่อง · เปิดแผนที่ Tracker ให้");
  setMode("trk");
  await trkLoad(true);
  trkPaneShow("map");
  trkUi.blink = new Set(known); setTimeout(() => { trkUi.blink = null; if (document.body.classList.contains("mode-trk")) trkRender(); }, 60000);
  // right side follows the zone of the picked devices (biggest group first); picked ones blink there
  const cnt = new Map(); for (const s of known) { const z = trkZoneOf(rows.find((x) => x.serial === s)); if (z) cnt.set(z.n, (cnt.get(z.n) || 0) + 1); }
  const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!top) return trkSelect(known[0]);
  trkUi.pick = new Set(known); trkUi.serial = ""; trkUi.zone = top[0]; trkUi.apHot = ""; trkUi.q = ""; trkUi.matches = null; trkUi.route = false; syncRouteChip(); $("tQ").value = ""; trkRender();
}
setInterval(() => {
  const reg = st.registry(), ds = wifiDevs().filter((d) => !d.busy && !d.resting && !restable(d) && (d.info.screenOn !== false || Date.now() - ((reg[d.serial] || {}).apAt || 0) > 600000));      // asleep: seldom, see askGap
  if (ds.length && !document.hidden) wifiReadAps(ds, true);
}, 60000);
/* A wireless device back after a short break is the same device: what was read before is kept, not read again. Reading it all (over 20
   questions and a file count) on a device that sleeps with its screen off broke the new link too, round and round. */
const wifiKeep = new Map();      // serial -> { info, caps, at, full, todo }
const KEEP_MS = 30 * 60000, TODO_MS = 10 * 60000;
function keepInfo(d) {
  if (d.info.model) wifiKeep.set(d.serial, { info: d.info, caps: d.caps, at: Date.now(), full: !!d._full, todo: d._todo || Date.now() });
}
/** quick facts (battery, screen, Flash Kit) and the slower file counts, side by side */
async function readDetails(d) {
  d._todo = Date.now();
  await Promise.all([
    (async () => {
      await checkBoot(d).catch((e) => log(`${label(d)}: ตรวจการเปิดเครื่องไม่สำเร็จ: ${e.message}`));
      await loadInfo(d).catch((e) => log("อ่านข้อมูลเครื่องไม่ครบ: " + e.message));
      await pollStatus(d).catch(() => {});
      renderDevices(); renderCard();
      await checkBanned(d).catch(() => {});
    })(),
    recentCount(d) ? null : refreshStorage(d)
  ]);
  if (!d.closed && d.info.sdk && !(d.info.storage && d.info.storage.counting)) { d._full = true; d._todo = 0; }
}
async function addDevice(d) {
  const old = devices.get(d.serial);
  if (old && !old.closed) {
    if (old.via !== "wifi" || d.via === "wifi" || old.busy) {
      await d.close();
      if (d.via !== "wifi") old.via === "wifi" ? addNote(d.serial, "เครื่องกำลังทำงานอื่นผ่าน Wi-Fi อยู่ · รอให้เสร็จ แล้วเสียบใหม่", true) : wifi.add.on && wifiAddStep(old);
      return old;
    }
    old.released = true; await old.close(); dropDevice(old);   // the cable came in: work goes through it, the device stays in the wireless system
  }
  const kept = d.via === "wifi" ? wifiKeep.get(d.serial) : null, back = !!kept && Date.now() - kept.at < KEEP_MS;
  if (back) { d.info = kept.info; d.caps = kept.caps; d._full = kept.full; d._todo = kept.full ? 0 : kept.todo; d._okAt = Date.now(); d.info.profile = st.profileFor(d.info.model); }
  else {
    d.info.model = (await d.sh("getprop ro.product.model")).out.trim();
    await probeCaps(d).catch(() => {});
    await syncName(d).catch(() => {});
    d.info.profile = st.profileFor(d.info.model);
    await learnProfile(d).catch(() => {});
  }
  if (d.closed) throw new Error("UNPLUGGED");
  devices.set(d.serial, d);
  try { st.updateRegistry(d.serial, Object.assign({ via: d.via || "usb", viaAt: Date.now(), addr: d.addr || "" }, d.via === "wifi" ? { wifiOkAt: Date.now() } : { usbAt: Date.now() })); } catch (e) {}
  if (typeof wifi !== "undefined") { if (d.via === "wifi" && wifi.lost.has(d.serial)) wfzap.cameBack(d.serial); else wfzap.forget(d.serial); cards.returned(d.serial); wifi.lost.delete(d.serial); wifi.released.delete(d.serial); }
  pwrlive.follow(d);
  let adding = null;
  if (d.via !== "wifi") { d.wifiPort = await adb.wifiPortOpen(d).catch(() => null); if (wifi.add.on && !addedNow(d.serial)) adding = wifiAddStep(d); }
  if (d.usbIds) {
    const ids = st.load("usbIds", []), key = d.usbIds.vid + ":" + d.usbIds.pid;
    if (!ids.includes(key)) st.save("usbIds", [...ids, key]);
  }
  if (!selected || !devices.get(selected) || devices.get(selected).closed) selected = d.serial;
  log("เชื่อมต่อ " + label(d) + " (ใช้ที่เก็บรูปแบบ " + d.info.profile.name + ")");
  d.disconnected.then(() => {
    if (d.dropped) return;
    if (d.released) { dropDevice(d); return; }   // let go on purpose (cable mode), not a drop
    log("หลุดการเชื่อมต่อ: " + label(d));
    if (d.via === "wifi") {
      keepInfo(d);
      const m = mon.seesNow(d.serial), ago = (t) => (t ? Math.round((Date.now() - t) / 1000) + " วิก่อน" : "-");
      trace(d.serial, `หลุด · คนตัด: ${d.endBy || "ตัวกลาง/เครื่อง"} · ตอบล่าสุด ${ago(d._okAt)} · คำถามค้าง ${ago(d._ask)} · จอ ${d.info.screenOn === undefined ? "-" : d.info.screenOn ? "เปิด" : "ปิด"} · คอมหลักเห็นว่า ${m === null ? "- (คอมหลักเงียบหรือไม่รู้จัก)" : m ? "ต่ออยู่" : "หลุด"}`);
      const p = !d.alive && pwrlive.pressOf(d.serial); let o;
      { const b = d.info.battery; cards.unwatch(d.serial);
        o = cards.dropped(d.serial, { press: p ? p.at : 0, how: p ? p.how : "", guard: pwrlive.guards(d.serial), quiet: /เงียบ/.test(d.endBy || "") || (!d.endBy && !!d._ask && Date.now() - d._ask > 8000), batt: b && b.level !== "" ? +b.level : null, chg: !!b && CHG.test(b.status || ""), boot: !!d.rebooting, up: !!m }); }
      wifi.drops = [...wifi.drops.filter((x) => Date.now() - x[1] < 86400e3), [d.serial, Date.now()]].slice(-300); wifi.lost.set(d.serial, { at: Date.now(), addr: d.addr }); // switched off from its menu: it may still answer while it goes down, so it is left alone for a while instead of being called again at once
      if (wifi.direct && o.h) wifi.tried.set(d.addr, Date.now());
      else if (wifi.direct) { wifi.soon.set(d.serial, Date.now() + BLIP_MS); wifi.tried.delete(d.addr); setTimeout(wifiNext, 500); }
      if (o.p) wfSay(`⏻ ${label(d)}: ${cards.shutText(o)} เมื่อ ${new Date(o.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.`, true);
      else if (wifi.direct) wfSay(`${label(d)}: สายของหน้านี้ขาด · กำลังต่อใหม่ให้เอง${m ? " (เครื่องปกติ คอมหลักยังเห็นอยู่)" : ""}`);
      else wfSay("Wi-Fi หลุด: " + label(d) + " · ไปเปิด Wireless debugging ที่เครื่องใหม่", true); }
    // The page cannot tell a pulled cable from a device that switched USB debugging off (e.g. entering iLauncher)
    if (!d.rebooting && !d.unplugged && !(d.via === "wifi" && wifi.direct)) showHelp("DROPPED", label(d), true);
    dropDevice(d);
  });
  try { st.save("everConnected", true); } catch (e) {}
  if (d.via === "wifi") { if (!back) wifiReadAps([d], true); setTimeout(() => wifiResume(d), 1500); }
  // First visit opens the guide; once a device is connected, jump to the main delete tab
  if (document.querySelector(".tabs .on").dataset.tab === "guide") showTab($("tab-home") ? "home" : "data");
  renderAll();
  // being added to the wireless system: that goes first, not at the same time as reading details and counting files
  if (adding) { await Promise.race([adding, d.disconnected, sleep(12000)]); if (d.closed) return d; }
  if (!back) await readDetails(d);      // back after a break: the rest is read when its screen is on (pollAll)
  renderAll();
  return d;
}

/**
 * A model seen for the first time is learned: find where Flash Kit keeps its photos (imagePath) on that device
 * and save it as a model profile (visible and editable in Settings > models).
 */
/*
 * Older devices (Android 6 and the like) lack tools newer ones have: `cmd` arrived in Android 7, and some builds have
 * no find, no find -H or no xargs -0. Each is tried once at connect; the commands below pick what works per device.
 * Anything not probed (probe failed) is assumed present, i.e. the modern path.
 */
async function probeCaps(d) {
  const r = await d.sh([
    "getprop ro.build.version.sdk",
    "find /sdcard/ -maxdepth 0 >/dev/null 2>&1 && echo has:find",
    "find -H /sdcard -maxdepth 0 >/dev/null 2>&1 && echo has:findH",
    "echo x | xargs -0 echo >/dev/null 2>&1 && echo has:x0",
    "echo x | awk '{print}' >/dev/null 2>&1 && echo has:awk",
    "cmd -l >/dev/null 2>&1 && echo has:cmd",
    "cmd package help >/dev/null 2>&1 && echo has:cmd"
  ].join("; "));
  const has = new Set([...r.out.matchAll(/has:(\w+)/g)].map((m) => m[1]));
  const sdk = parseInt(r.out, 10) || 0;
  d.caps = { sdk, find: has.has("find"), findH: has.has("findH"), x0: has.has("x0"), awk: has.has("awk"), cmd: has.has("cmd") };
  const miss = ["find", "x0", "awk", "cmd"].filter((k) => !d.caps[k]);
  if (sdk && sdk < 24) log(`${label(d)}: Android รุ่นเก่า (API ${sdk}) ใช้วิธีสำรองที่เครื่องรุ่นนี้รองรับ${miss.length ? " (ไม่มี " + miss.join(", ") + ")" : ""}`);
}
const caps = (d) => d.caps || {};
const hasCap = (d, k) => caps(d)[k] !== false;
// `find` over a folder that may be a symlink (/sdcard is one): -H follows it; without -H a trailing slash does the same
const findIn = (d, dir) => (hasCap(d, "findH") ? `find -H ${q(dir)}` : `find ${q(dir.replace(/\/?$/, "/"))}`);
// Trash (.trashed-*) is Android 11+ only: older devices have none, so skip the whole-storage search
const noTrash = (d) => caps(d).sdk > 0 && caps(d).sdk < 30;

async function learnProfile(d) {
  const model = (d.info.model || "").trim();
  if (!model || st.profileFor(model) !== st.DEFAULT_PROFILE) return;
  let base = "/sdcard/imagePath";
  const here = (await d.sh(`[ -d ${q(base)} ] && echo yes`)).out.includes("yes");
  if (!here) {
    const found = (await d.sh(hasCap(d, "find") ? `${findIn(d, "/sdcard")} -maxdepth 4 -path /sdcard/Android -prune -o -type d -name imagePath -print 2>/dev/null` : "for x in /sdcard/*/imagePath /sdcard/*/*/imagePath; do [ -d \"$x\" ] && echo \"$x\"; done")).out.trim().split("\n")[0].trim().replace(/\/+$/, "").replace("/sdcard//", "/sdcard/");
    if (!found) { log(`${label(d)}: รุ่นใหม่ (${model}) ยังไม่เจอโฟลเดอร์รูปของ Flash Kit อาจยังไม่เคยถ่ายรูปงาน ใช้แบบ K3S ไปก่อน แล้วจะเรียนรู้ใหม่ครั้งหน้า`); return; }
    base = found;
  }
  st.saveProfiles([...st.profiles(), { name: model, match: model, success: base + "/success", fail: base + "/fail" }]);
  profDraft = st.profiles(); renderProfTable();
  d.info.profile = st.profileFor(model);
  log(`เรียนรู้รุ่นใหม่: ${model} เก็บรูป Flash Kit ที่ ${base}`);
}

// USB busy usually means adb on this computer (started by the Wi-Fi page) still holds the cable: ask the bridge to stop it and try once more
async function openUsbFree(usb, onAllow, opts) {
  try { return await adb.openUsb(usb, onAllow, opts); }
  catch (e) {
    if (e.message !== "BUSY") throw e;
    log("สายถูก adb บนคอมนี้จับอยู่ · กำลังปล่อยให้อัตโนมัติ ...");
    await adb.stopServer(); await sleep(1500);
    return adb.openUsb(usb, onAllow, opts);
  }
}
/** added a moment ago: the cable only came back after the port was opened. The card goes on saying "done" */
const addedNow = (s) => { const c = wifi.add.cards.get(s); return !!c && c.step === 3 && !c.out && Date.now() - c.at < 20000; };
/** what "add a device" on the Wi-Fi page says about a device before it is in (the cable page with its own messages is hidden there) */
const addNote = (s, msg, bad) => { if (wifi.add.on && !addedNow(s)) wifiAddSay(s, 1, msg, bad); };
const READ_TIP = "ต่อสายแล้ว · กำลังอ่านข้อมูลเครื่อง";
const MUTE_TIP = "เครื่องไม่ตอบทางสาย · ถอดสาย รอ 3 วิ แล้วเสียบใหม่ เว็บต่อให้เอง ไม่ต้องกดเลือกเครื่องซ้ำ";
const cableMute = (s) => { log(`เครื่องรหัส ${s.slice(-6)} ยังไม่ตอบทางสาย · กำลังเปิดสายใหม่ให้ ไม่ต้องกดซ้ำ`); addNote(s, "เครื่องยังไม่ตอบทางสาย · กำลังลองใหม่ให้ อย่าเพิ่งถอด"); };
// One job per cable, from opening it until the device is on the page: the page connecting by itself and "choose device" pressed at the
// same moment cut each other off (log 2026-12-24)
const cabling = new Map(), missed = new Set();   // serial -> { job, opened }; missed = plugged in again while its job was still running
function cableJob(s, fn) {
  const c = { opened: false };
  cabling.set(s, c);
  return (c.job = (async () => {
    try { return await fn(c); }
    finally { if (cabling.get(s) === c) { cabling.delete(s); if (missed.delete(s) && !onCable(s)) setTimeout(autoConnect, 300); } }
  })());
}
async function connectNew() {
  log("รอเลือกเครื่องในหน้าต่างของเบราว์เซอร์ ...");
  let usb;
  try { usb = await adb.requestUsb(); }
  catch (e) { if (wifi.add.on) { wifi.add.hint = "ยังไม่ได้เลือกเครื่อง · ถ้าในหน้าต่างไม่มีชื่อเครื่อง: เปิด USB debugging ที่เครื่อง แล้วถอด-เสียบสายใหม่ (หรือเปลี่ยนสาย)"; wifiAddDraw(); } throw e; }
  const s = usb.serial, id = s.slice(-6);
  addNote(s, "เห็นเครื่องแล้ว กำลังต่อสาย ...");
  await Promise.race([keysReady, sleep(8000)]);   // the hub's shared key must be in hand before talking to the device
  const waits = () => pending.has(s) && (log(`รหัส ${id} กำลังรอกด Allow อยู่แล้ว ดูที่หน้าจอเครื่อง`), addNote(s, ALLOW_TIP), true);
  if (waits()) return false;
  const auto = cabling.get(s);
  if (auto) {      // the page is on this cable by itself already: let it finish, and take over only when it gets nowhere
    const end = auto.job.catch(() => {});
    await Promise.race([end, sleep(4000)]);
    if (cabling.get(s) === auto && auto.opened) await Promise.race([end, sleep(15000)]);
    if (waits()) return false;
  }
  // Picked a device that is already on the stage: just select it, never ask for "Allow" again
  let have = devices.get(s);
  if (have && have.via === "wifi" && !have.busy) have = null;   // reached over Wi-Fi until now: the cable takes over
  if (have && !have.closed) {
    // still answering? (after iLauncher the old link can look alive but be dead)
    const alive = await Promise.race([have.sh("echo ok").then((r) => r.out.includes("ok")).catch(() => false), sleep(3000).then(() => false)]);
    if (!alive) { log(`${label(have)}: การเชื่อมต่อเก่าค้าง ล้างแล้วเชื่อมใหม่`); await have.close(); devices.delete(s); have = null; }
  }
  if (have && !have.closed) {
    if (wifi.add.on && have.via !== "wifi") { wifiAddStep(have); return false; }      // "add a device": on the cable already, so go on with it
    selected = s; groupPin = group.has(s) ? s : groupPin;
    renderAll();
    log(`${label(have)} เชื่อมต่ออยู่แล้ว (เลือกเครื่องนี้ให้แล้ว)`);
    setStatus(have, { title: "ต่ออยู่แล้ว", done: true });
    return false;
  }
  return cableJob(s, async (c) => {
    let d;
    // if the device still asks for "Allow" after a moment, say which keys it refused (helps tracing a missed key move)
    const why = setTimeout(() => {
      const t = adb.authTrace.get(s) || { local: 0, shared: 0 };
      if (auth.me.role !== "local" && t.shared + t.local) log(`เครื่องรหัส ${id} ยังไม่รู้จักกุญแจของฮับ (ลองแล้ว: จากระบบ ${t.shared} ชุด + ของคอมนี้ ${t.local} ชุด) กด Allow และติ๊ก "อนุญาตเสมอ" ครั้งเดียว แล้วเครื่องนี้จะใช้ได้กับทุกคอม`);
    }, 4000);
    try { d = await openUsbFree(usb, (x) => { busyMsg(`รอกด Allow ที่เครื่องรหัส ${String(x || "").slice(-6)}`); authWait(true, x); }, { onMute: () => cableMute(s) }); addNote(s, READ_TIP); }
    catch (e) {
      if (e.message === "CANCELLED") { addDrop(s); log(`ยกเลิกการรอเครื่องรหัส ${id}`); return false; }
      if (e.message === "TAKEN") return false;      // picked once more: that one goes on
      addNote(s, e.message === "USB_MUTE" ? MUTE_TIP : e.message === "BUSY" ? "สายถูกโปรแกรมอื่นหรือแท็บอื่นใช้อยู่ · ปิดแท็บอื่นของเว็บนี้ แล้วเสียบใหม่" : "ต่อสายไม่สำเร็จ · ถอดสายแล้วเสียบใหม่", true);
      throw e;
    } finally { authWait(false, s); clearTimeout(why); }
    c.opened = true;
    needsAllow.delete(s);
    d.hubKey = keyNote(s);
    busyMsg("กำลังอ่านข้อมูลเครื่อง");
    try { await addDevice(d); } catch (e) { addNote(s, "ต่อสายไม่สำเร็จ · ถอดสายแล้วเสียบใหม่", true); throw e; }
  });
}

// Reconnect devices this browser was already allowed to use (no popup). Called on page load, on plug-in and by the
// button "ต่อทุกเครื่องที่เคยอนุญาต". All devices connect side by side: a slow one, or one just pulled out, holds up nobody.
const onCable = (s) => { const d = devices.get(s); return !!d && !d.closed && (d.via !== "wifi" || !!d.busy); };
let autoRuns = 0;
const needsAllow = new Set();   // took no key without a prompt: only "+ เพิ่มเครื่อง" (Allow on the device) helps
async function autoConnect(manual) {
  autoRuns++;
  try {
    await Promise.race([keysReady, sleep(8000)]);   // shared hub keys first, or the device is asked with this computer's own key
    const list = (await adb.knownDevices()).filter((u) => !onCable(u.serial) && !pending.has(u.serial));
    if (manual && !list.length) log("ไม่มีเครื่องที่เคยอนุญาตรอต่ออยู่ · เครื่องที่ยังไม่ขึ้น: เสียบสายใหม่ หรือกด + เพิ่มเครื่อง");
    for (const u of list) if (cabling.has(u.serial)) missed.add(u.serial);
    await Promise.all(list.filter((u) => !cabling.has(u.serial)).map((u) => cableJob(u.serial, (c) => autoOne(u, c))));
  } finally { autoRuns--; renderKnown(); }
}
async function autoOne(usb, c) {
  const s = usb.serial, id = s.slice(-6);
  // Right after plug-in or reboot the device may not be ready yet: try a few times
  for (let tryNo = 1; tryNo <= 5; tryNo++) {
    try {
      log("พบเครื่องที่เคยอนุญาต " + id + " กำลังเชื่อมต่อ ...");
      addNote(s, "เห็นเครื่องแล้ว กำลังต่อสาย ...");
      // a new device is not asked for "Allow" by itself, except while devices are being added: somebody stands there with it in hand
      const ask = auth.me.role === "local" || (wifi.add.on && adb.sharedKeyCount() > 0);
      const d0 = await openUsbFree(usb, () => authWait(true, s), { noPrompt: !ask, onMute: () => cableMute(s) });
      c.opened = true;
      addNote(s, READ_TIP);
      authWait(false, s);   // in: no longer waiting for "Allow" while the device info loads
      d0.hubKey = keyNote(s);
      needsAllow.delete(s);
      await addDevice(d0);
      return;
    } catch (e) {
      c.opened = false;
      if (cabling.get(s) !== c || e.message === "TAKEN") return;      // "choose device" was pressed for it: that one goes on
      if (e.message === "BUSY") { showHelp("BUSY"); addNote(s, "สายถูกโปรแกรมอื่นหรือแท็บอื่นใช้อยู่ · ปิดแท็บอื่นของเว็บนี้ แล้วเสียบใหม่", true); return; }
      if (e.message === "CANCELLED") { addDrop(s); log(`ยกเลิกการรอเครื่องรหัส ${id}`); return; }
      if (e.message === "USB_MUTE") { log(`เครื่องรหัส ${id}: ${MUTE_TIP}`); addNote(s, MUTE_TIP, true); return; }
      if (e.message === "NEEDS_ALLOW") { needsAllow.add(s); log(`เครื่องใหม่รหัส ${id} ยังไม่เคยกด Allow: กด + เพิ่มเครื่อง แล้วกด Allow ที่เครื่อง (ครั้งเดียว ใช้ได้ทุกคอม)`); addNote(s, "เครื่องนี้ยังไม่เคยกด Allow · กด เลือกเครื่อง แล้วกด Allow ที่เครื่อง", true); return; }
      if (tryNo === 5) { log(`เครื่องรหัส ${id} เชื่อมต่ออัตโนมัติไม่สำเร็จ (${e.message || e}) กด ต่อทุกเครื่องที่เคยอนุญาต อีกครั้ง หรือ + เพิ่มเครื่อง`); addNote(s, "ต่อสายไม่สำเร็จ · ถอดสายแล้วเสียบใหม่", true); return; }
      await sleep(tryNo === 1 ? 1000 : 3000);
      if (cabling.get(s) !== c || onCable(s)) return;
      // pulled out meanwhile: its old handle never works again. Go on with the new one, or leave it to the next plug-in
      usb = (await adb.knownDevices()).find((u) => u.serial === s);
      if (!usb) { if (wifi.add.on) addDrop(s); return; }
    } finally { authWait(false, s); }
  }
}
/** "ต่อทุกเครื่องที่เคยอนุญาต (N)" under the hub: shown while devices this browser knows are plugged in but not on screen */
async function renderKnown() {
  const b = $("knownAll");
  if (!b) return;
  const list = (await adb.knownDevices()).filter((u) => !onCable(u.serial) && !pending.has(u.serial) && !needsAllow.has(u.serial));
  b.hidden = !list.length || autoRuns > 0;
  $("knownAllN").textContent = list.length;
}

/* ---------- Group selection: actions apply to every linked device until the group is cleared ---------- */
const group = new Set();
const draining = new Set();   // devices deleting right now (files are drawn flowing into the hub)
let selectMode = false, hoverSerial = null, groupPin = null, cardDev = null;
const groupDevs = () => [...group].map((s) => devices.get(s)).filter((d) => d && !d.closed);

/** Names stay on one line: a long one gets smaller letters until it fits inside its circle */
function fitNames(root) {
  (root || document).querySelectorAll(".sat-id.named").forEach((e) => {
    e.style.fontSize = "";
    let size = parseFloat(getComputedStyle(e).fontSize) || 12;
    const room = e.clientWidth;
    if (!room || e.scrollWidth <= room + 1) return;
    size = Math.max(6, size * (room / e.scrollWidth) - 0.2); e.style.fontSize = size + "px";
    while (e.scrollWidth > room + 1 && size > 6) { size -= 0.5; e.style.fontSize = size + "px"; }
  });
}
// the Thai web font can arrive after the first measure and is wider: measure again then
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitNames());
if (document.fonts) document.fonts.addEventListener && document.fonts.addEventListener("loadingdone", () => fitNames());
function renderDevices() {
  const box = $("devices");
  const n = usbAll().length;
  document.body.classList.toggle("has-dev", !!n);
  document.body.classList.toggle("selecting", selectMode);
  renderHubTools(); // before layout: the select bar and hub tools are areas the devices must avoid
  if (box.classList.contains("orbit")) { renderOrbit(box); requestAnimationFrame(() => fitNames(box)); setTimeout(() => fitNames(box), 400); }
  else box.replaceChildren(...usbAll().map((d) => {
    const s = d.info.storage;
    const pct = s && s.total ? Math.round((s.used / s.total) * 100) + "%" : "";
    const ban = d.info.bannedFound && d.info.bannedFound.length ? " · 🚫" + d.info.bannedFound.length : "";
    return el("button", { class: "dev" + (d.serial === selected ? " sel" : ""), onclick: () => { selected = d.serial; renderAll(); } },
      el("b", { text: d.info.model || "เครื่อง" }), el("small", { text: "รหัส " + d.serial.slice(-6) + (pct ? " · ใช้ " + pct : "") + ban }));
  }));
  const g = groupDevs().length;
  $("status").textContent = !n ? "ยังไม่เชื่อมต่อ" : g ? `กลุ่ม ${g} จาก ${n} เครื่อง` : `เชื่อมต่อ ${n} เครื่อง`;
  $("status").className = n ? "pill ok" : "pill";
  if ($("allDevWrap")) { $("allDevWrap").hidden = n < 2; $("devCount").textContent = n; }
  if ($("stdAll")) $("stdAll").parentElement.hidden = n < 2;
  document.querySelectorAll(".need-dev").forEach((e) => (e.hidden = !n));
  const tab = document.querySelector(".tabs .on").dataset.tab;
  // In the space layout the empty-state note lives on the stage, so it shows on every tab
  $("nodev").hidden = !!n || (!box.classList.contains("orbit") && !["home", "data", "device", "apps", "setup"].includes(tab));
  renderWifiSaved(); renderPortal();
}

/* ---------- Space layout: devices float on orbits around the connect hub ---------- */
const TINTS = ["#5b8cff", "#3cc6b4", "#c98bff", "#ff9d6b", "#6fd49a", "#ffd36b"];
function tintOf(serial) { let h = 0; for (const c of serial) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TINTS[h % TINTS.length]; }
const satSizeFor = (n, narrow) => Math.min(narrow ? 104 : 999, n <= 4 ? 132 : n <= 8 ? 112 : n <= 12 ? 96 : 86);

/**
 * Free spots around the hub. A honeycomb of cells (wide enough for the floating motion, tall enough for the
 * tags under a device) is laid over the stage, cells that touch the hub, the device card or the edges are
 * dropped, and the cells nearest the hub win. A small fixed jitter keeps neighbours from reading as rows.
 */
function orbitSlots(box, n, size, tagRows) {
  const W = box.clientWidth || 800, H = box.clientHeight || 500;
  const cs = getComputedStyle(box);
  const cx = W * (parseFloat(cs.getPropertyValue("--cx")) || 50) / 100, cy = H * (parseFloat(cs.getPropertyValue("--cy")) || 50) / 100;
  const br = box.getBoundingClientRect();
  const avoid = [];
  const addRect = (e, pad) => { if (!e || e.hidden || !e.offsetParent) return; const r = e.getBoundingClientRect(); if (r.width) avoid.push({ x1: r.left - br.left - pad, y1: r.top - br.top - pad, x2: r.right - br.left + pad, y2: r.bottom - br.top + pad }); };
  addRect($("devCard"), 12); addRect(document.querySelector(".hubwrap"), 10); addRect($("selBar"), 6); addRect($("flashNeed"), 6);
  const tagH = tagRows * 24;
  const sx = size * 1.3, sy = size + tagH + 22;
  const R = size / 2 + 8;
  const fits = (x, y) => x - R >= 0 && x + R <= W && y - R >= 0 && y + R + tagH <= H &&
    !avoid.some((a) => x + R > a.x1 && x - R < a.x2 && y + R + tagH > a.y1 && y - R < a.y2);
  const cells = [];
  const rows = Math.ceil(H / sy) + 1, cols = Math.ceil(W / sx) + 1;
  for (let r = -rows; r <= rows; r++) for (let k = -cols; k <= cols; k++) {
    const j = ((r * 7 + k * 13) % 5 + 5) % 5 - 2, jy = ((r * 11 + k * 5) % 5 + 5) % 5 - 2;
    const x = cx + (k + (r & 1) * 0.5) * sx + j * size * 0.06, y = cy + r * sy + jy * size * 0.05;
    if (fits(x, y)) cells.push({ x, y, d: ((x - cx) / W) ** 2 + ((y - cy) / H) ** 2 });
  }
  cells.sort((a, b) => a.d - b.d);
  // keep a stable, pleasant order: nearest ring first, then clockwise from the top
  const slots = cells.slice(0, n).sort((a, b) => Math.atan2(a.x - cx, cy - a.y) - Math.atan2(b.x - cx, cy - b.y));
  return { slots, cx, cy };
}

function batteryIcon(level) {
  const lv = Math.max(0, Math.min(100, +level || 0));
  const col = lv < 20 ? "var(--bad)" : lv < 50 ? "var(--warn)" : "var(--ok)";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 26 13"); svg.setAttribute("class", "bat"); svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<rect x="0.75" y="0.75" width="21.5" height="11.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="23" y="4" width="2.2" height="5" rx="1" fill="currentColor"/><rect x="2.5" y="2.5" width="${(18 * lv / 100).toFixed(1)}" height="8" rx="1.2" fill="${col}"/>`;
  return svg;
}

const flashMain = (d) => { const f = d.info.flash || []; return f.find((x) => /courier/.test(x.pkg)) || f[0] || null; };
/**
 * The Flash Kit link always serves the newest build, so "latest" is learned: the highest version seen on any
 * device (connected now or recorded in the device registry), or the number typed in Settings if that is higher.
 */
function latestFlash() {
  let best = st.flashCfg().latest || "0", from = "ตั้งค่า";
  const consider = (v, src) => { if (v && verLess(best, v)) { best = v; from = src; } };
  all().forEach((d) => { const m = flashMain(d); if (m) consider(m.ver, label(d)); });
  Object.values(st.registry()).forEach((r) => consider(r.flashMain, "รหัส " + String(r.serial).slice(-6)));
  return { ver: best, from };
}
function flashState(d) {
  const f = d.info.flash;
  if (!f) return "";
  if (!f.length) return "missing";
  return verLess(flashMain(d).ver, latestFlash().ver) ? "old" : "ok";
}
function verLess(a, b) {
  const pa = String(a || "0").split(/[^\d]+/).map(Number), pb = String(b || "0").split(/[^\d]+/).map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const x = pa[i] || 0, y = pb[i] || 0; if (x !== y) return x < y; }
  return false;
}

function renderOrbit(box) {
  const ds = usbAll();
  // devices plugged in but still waiting for "Allow" get a faint placeholder so it is clear which one to look at
  const ghosts = [...pending].filter((s) => !devices.has(s));
  const narrow = innerWidth <= 980;
  const nAll = ds.length + ghosts.length;
  // rows of tags under the busiest device (same rules as the tags drawn below: at most two)
  const tagCount = (d) => Math.min(2, (d.info.screenOn === false ? 1 : 0) + (["missing", "old"].includes(flashState(d)) ? 1 : 0) + ((d.info.bannedFound || []).length ? 1 : 0) + ((d.info.locked || []).length || d.info.settingsLocked ? 1 : 0));
  const tagRows = Math.max(0, ...ds.map(tagCount));
  const fit = (rows) => {
    let s = satSizeFor(nAll, narrow), l;
    for (;;) { l = orbitSlots(box, nAll, s, rows); if (l.slots.length >= nAll || s <= 56) return [s, l]; s = Math.round(s * 0.92); }
  };
  // With many devices the tags shrink into short labels on the ring itself, which frees a whole row of space
  let [size, lay] = fit(tagRows);
  const compact = tagRows > 0 && (size < 92 || lay.slots.length < nAll);
  if (compact) [size, lay] = fit(0.75); // short labels still hang a little below the ring
  box.style.setProperty("--s", size + "px");
  const pos = new Map();
  box.replaceChildren(...ds.map((d, i) => {
    const p = lay.slots[i] || { x: lay.cx + (i - ds.length / 2) * 20, y: lay.cy + 140 };
    pos.set(d.serial, p);
    const s = d.info.storage, b = d.info.battery;
    const pct = s && s.total ? Math.round((s.used / s.total) * 100) : 0;
    const inGroup = group.has(d.serial), off = d.info.screenOn === false, fs = flashState(d);
    const ban = d.info.bannedFound && d.info.bannedFound.length;
    const isSel = group.size ? groupPin === d.serial : d.serial === selected;
    const sat = el("button", {
      class: "sat" + (isSel ? " sel" : "") + (pct > 85 ? " full" : "") + (off ? " off" : ""),
      // tapping a device always shows it, and it stays shown after the mouse leaves; adding it to or removing it
      // from a group is the small round button beside it while choosing a group
      title: label(d) + " · กดเพื่อดูข้อมูลเครื่องนี้", "aria-pressed": String(isSel),
      onclick: () => { selected = d.serial; if (group.size) groupPin = d.serial; hoverSerial = null; renderAll(); }
    },
      el("span", { class: "sat-ring" }),
      el("span", { class: "sat-body" }, ...satBody(d)),
      inGroup && !selectMode ? el("span", { class: "sat-check", "aria-hidden": "true" }) : null);
    const pick = selectMode ? el("button", { class: "sat-pick" + (inGroup ? " on" : ""), "aria-pressed": String(inGroup), "aria-label": (inGroup ? "เอาออกจากกลุ่ม: " : "ใส่ในกลุ่ม: ") + label(d), title: inGroup ? "เอาออกจากกลุ่ม" : "ใส่ในกลุ่ม",
      onclick: (e) => { e.stopPropagation(); inGroup ? group.delete(d.serial) : group.add(d.serial); if (!group.has(groupPin)) groupPin = group.has(selected) ? selected : [...group][0] || null; renderAll(); } }) : null;
    const tags = [];
    if (off) tags.push(el("button", { class: "sat-tag wake", text: compact ? "จอดับ" : "จอดับ · แตะเพื่อเปิด", title: "แตะเพื่อเปิดหน้าจอ", onclick: () => wakeScreen(d) }));
    if (d.info.resetSuspect) tags.push(el("span", { class: "sat-tag bad", text: compact ? "หลุดล็อก" : "หลุดล็อก · อาจรีเซ็ต", title: "เคยล็อกออกงานไว้ ตอนนี้ไม่ล็อกแล้ว" }));
    if (fs === "missing") tags.push(el("span", { class: "sat-tag bad", text: compact ? "ไม่มี Flash" : "ไม่มี Flash Kit" }));
    else if (fs === "old") tags.push(el("span", { class: "sat-tag warn", text: compact ? "Flash เก่า" : "Flash Kit เก่า" }));
    if (ban && tags.length < 2) tags.push(el("span", { class: "sat-tag bad", text: compact ? "แอปห้าม" : "แอปต้องห้าม " + ban }));
    if (((d.info.locked || []).length || d.info.settingsLocked) && tags.length < 2) tags.push(el("span", { class: "sat-tag lock", text: compact ? "ล็อก" : "ล็อกออกงาน" }));
    if (d.via !== "wifi" && (!wifiReady(d.serial) || d.wifiPort === false) && tags.length < 3) tags.push(el("button", { class: "sat-tag warn", text: compact ? "📶 ยังไม่ได้ต่อ" : "📶 ยังไม่ได้ต่อระบบไร้สาย", title: "กดเพื่อเพิ่มเครื่องนี้เข้าระบบไร้สาย", onclick: (e) => { e.stopPropagation(); wifiGuide(d); } }));
    const drain = draining.has(d.serial);
    const w = el("div", {
      class: "satw" + (inGroup ? " in-group" : "") + (drain ? " draining" : d.busy ? " working" : "") + statusClass(d), "data-serial": d.serial, title: d.busy ? "กำลัง" + d.busy : "",
      style: `left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px;--p:${ringPct(d)};--tint:${tintOf(d.serial)};--delay:${(i * -2.3).toFixed(1)}s;--dx:${(lay.cx - p.x).toFixed(0)}px;--dy:${(lay.cy - p.y).toFixed(0)}px`
    }, drain ? el("div", { class: "drops", "aria-hidden": "true" }, [0, 1, 2, 3, 4, 5].map((k) => el("i", { style: `--k:${k}` }))) : null,
      sat, pick, d.via === "wifi" ? el("span", { class: "sat-wifi", text: "📶", title: "ต่อผ่าน Wi-Fi " + (d.addr || "") }) : null, tags.length ? el("div", { class: "sat-tags" + (compact ? " compact" : "") }, tags) : null);
    return w;
  }), ...ghosts.map((serial, j) => {
    const p = lay.slots[ds.length + j] || { x: lay.cx, y: lay.cy + 160 };
    return el("div", { class: "satw ghost", style: `left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px;--p:0;--tint:#556` },
      el("div", { class: "sat" }, el("span", { class: "sat-ring" }),
        el("span", { class: "sat-body" }, el("b", { class: "sat-wait", text: "รอ Allow" }), el("span", { class: "sat-id", text: serial.slice(-6) }))));
  }));
  drawLinks(lay, pos);
  renderCard();
}

/*
 * What a device is doing right now, shown inside its circle instead of the usual numbers:
 * { title: "ลบ success", big: "12,340", unit: "ไฟล์ที่เหลือ", ring: 0-100, done, err }. The id stays, small.
 * A finished status ("เสร็จแล้ว") stays 5 s, then the circle goes back to storage % and battery.
 */
function setStatus(d, s) {
  clearTimeout(d._stTimer);
  d.status = s || null;
  if (s && s.done) d._stTimer = setTimeout(() => { if (d.status === s) { d.status = null; paintStatus(d); } }, 5000);
  paintStatus(d);
}
function storagePct(d) { const s = d.info.storage; return s && s.total ? Math.round((s.used / s.total) * 100) : 0; }
const ringPct = (d) => (d.status && d.status.ring != null ? Math.max(0, Math.min(100, Math.round(d.status.ring))) : storagePct(d));
const statusClass = (d) => (d.status ? " has-status" + (d.status.err ? " st-err" : d.status.done ? " st-done" : "") : "");
function satBody(d) {
  const nm = st.nameOf(d.serial);
  const id = el("span", { class: "sat-id" + (nm ? " named" : ""), text: nm || d.serial.slice(-6), title: nm ? nm + " · " + d.serial : d.serial });
  const s0 = d.status;
  if (s0) return [el("span", { class: "sat-st", text: s0.title }), s0.big != null ? el("b", { class: "sat-big", text: s0.big }) : null,
    s0.unit ? el("span", { class: "sat-unit", text: s0.unit }) : null, id].filter(Boolean);
  const s = d.info.storage, b = d.info.battery;
  return [el("b", { class: "sat-pct", text: s ? storagePct(d) + "%" : "…" }),
    el("span", { class: "sat-bat" }, batteryIcon(b && b.level), el("span", { text: b && b.level !== "" ? b.level + "%" : "" })), id];
}
/** Update one circle in place (cheap enough to call many times a second while deleting) */
function paintStatus(d) {
  const w = document.querySelector(`.satw[data-serial="${CSS.escape(d.serial)}"]`);
  if (!w) return;
  w.style.setProperty("--p", ringPct(d));
  w.classList.remove("has-status", "st-done", "st-err");
  statusClass(d).trim().split(" ").filter(Boolean).forEach((c) => w.classList.add(c));
  const body = w.querySelector(".sat-body");
  if (body) { body.replaceChildren(...satBody(d)); fitNames(body); }
}
const shortJob = (name) => name.replace(/ · .*$/, "").replace(/\.\.\.$/, "").slice(0, 18);

/** Gold lines joining the grouped devices (ordered around the hub) */
function drawLinks(lay, pos) {
  const svg = $("links");
  if (!svg) return;
  const pts = groupDevs().map((d) => pos.get(d.serial)).filter(Boolean)
    .sort((a, b) => Math.atan2(a.y - lay.cy, a.x - lay.cx) - Math.atan2(b.y - lay.cy, b.x - lay.cx));
  svg.innerHTML = "";
  if (pts.length < 2) return;
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pts.map((p, i) => (i ? "L" : "M") + p.x.toFixed(0) + " " + p.y.toFixed(0)).join(" ") + (pts.length > 2 ? " Z" : ""));
  path.setAttribute("class", "link");
  svg.append(path);
}

function renderHubTools() {
  const tools = $("hubTools");
  if (!tools) return;
  const n = usbAll().length, g = groupDevs().length;
  tools.hidden = n < 1;
  $("selTool").classList.toggle("on", selectMode);
  $("selTool").setAttribute("aria-pressed", String(selectMode));
  $("selBar").hidden = !selectMode && !g;
  $("selInfo").textContent = selectMode ? (g ? `เลือกแล้ว ${g} เครื่อง` : "กดวงกลมเล็กข้างเครื่องเพื่อเลือก") : `กลุ่ม ${g} เครื่อง`;
  $("selDone").hidden = !selectMode;
  $("selAll").hidden = !selectMode;
  const need = all().filter((d) => ["missing", "old"].includes(flashState(d)));
  renderFlashSeen();
  $("flashNeed").hidden = !need.length;
  $("flashNeedN").textContent = need.length;
}

/** Take a device off the screen (cable pulled or connection lost); safe to call twice */
function dropDevice(d) {
  if (d.dropped) return;
  d.dropped = true;
  if (devices.get(d.serial) === d) devices.delete(d.serial);
  setTimeout(renderKnown, 1500);
  group.delete(d.serial);
  if (selected === d.serial) selected = devices.keys().next().value || null;
  if (hoverSerial === d.serial) hoverSerial = null;
  if (liveDev() === d) stopLive("จอสดหยุด: เครื่องหลุด");
  renderAll();
}
/** Left card: the hovered device, else the clicked one; with a group it also lists the group */
function renderCard() {
  const c = $("devCard");
  if (!c) return;
  const gs = groupDevs();
  const open = (x) => (x && !x.closed ? x : null);
  const d = open(devices.get(hoverSerial)) || (gs.length ? open(devices.get(groupPin)) : open(devices.get(selected)));
  c.hidden = !d && !gs.length;
  $("dcGroup").hidden = !gs.length;
  if (gs.length) {
    $("dcGroupTitle").textContent = `กลุ่มที่เลือก ${gs.length} เครื่อง`;
    // one short line per device in the group; tap a line to show that device
    $("dcGroupList").replaceChildren(...gs.map((x) => {
      const s2 = x.info.storage, b2 = x.info.battery, fs2 = flashState(x);
      const pct2 = s2 && s2.total ? Math.round((s2.used / s2.total) * 100) + "%" : "-";
      const bits = [`ใช้ ${pct2}`, b2 ? `แบต ${b2.level}%` : null, fs2 === "missing" ? "ไม่มี Flash Kit" : fs2 === "old" ? "Flash Kit เก่า" : null,
        (x.info.locked || []).length || x.info.settingsLocked ? "ล็อก" : null, x.info.screenOn === false ? "จอดับ" : null].filter(Boolean);
      return el("button", { class: "grow" + (d === x ? " on" : ""), title: "ดูข้อมูลเครื่องนี้", onclick: () => { selected = x.serial; groupPin = x.serial; hoverSerial = null; renderAll(); } },
        el("b", { text: shortName(x) }), el("span", { text: bits.join(" · ") }));
    }));
  }
  $("dcDetail").hidden = !d;
  cardDev = d || null;
  if (!d) return;
  const s = d.info.storage, i = d.info, b = i.battery;
  $("model").textContent = label(d);
  if (s) {
    const pct = s.total ? Math.round((s.used / s.total) * 100) : 0;
    $("used").textContent = human(s.used) + " (" + pct + "%)";
    $("total").textContent = "เหลือว่าง " + human(s.total - s.used) + " จาก " + human(s.total);
    $("bar").style.width = pct + "%"; $("bar").className = pct > 85 ? "bar bad" : pct > 70 ? "bar warn" : "bar";
  } else { $("used").textContent = "-"; $("total").textContent = ""; $("bar").style.width = 0; }
  $("dcBattery").replaceChildren(...(b ? [batteryIcon(b.level), ` ${b.level}%${b.status ? " · " + b.status : ""}`] : ["-"]));
  $("dcHealth").textContent = b ? b.health + (b.temp ? ` · ${b.temp}°C` : "") : "-";
  $("dcAndroid").textContent = i.android ? "Android " + i.android : "-";
  const fs = flashState(d);
  $("dcFlash").textContent = i.flash ? (i.flash.length ? i.flash.map((f) => f.ver || f.pkg).join(", ") + (fs === "old" ? " (เก่า)" : "") : "ไม่มี") : "-";
  $("dcScreen").textContent = i.screenOn === false ? "ดับอยู่" : i.screenOn ? "เปิดอยู่" : "-";
  $("dcSerial").textContent = d.serial;
  if ($("dcName")) $("dcName").textContent = st.nameOf(d.serial) ? "เปลี่ยนชื่อ" : "ตั้งชื่อ";
  if ($("dcKiosk")) $("dcKiosk").hidden = !i.kiosk;
}
/** Commands that bring another app to the front make iLauncher cut USB: warn first on those devices */
async function kioskOk(ds, what) {
  const k = ds.filter((d) => d.info.kiosk);
  if (!k.length) return true;
  return confirmBox(`${k.map(label).join(", ")} ใช้ iLauncher\n${what} จะพาเครื่องออกจากหน้า Settings ทำให้ USB หลุดทันที\n\nทำต่อไหม? (ทำเสร็จแล้วต้องเข้า Settings เปิด USB debugging ใหม่)`);
}
function renderDevCard() { renderCard(); }

/** Bottom dock numbers: the group added up, or the selected device */
function renderDock() {
  if (!$("dockScope")) return;
  const gs = groupDevs();
  const ds = gs.length ? gs : [devices.get(selected)].filter(Boolean);
  $("dockScope").textContent = gs.length ? `รวม ${gs.length} เครื่อง` : ds[0] ? label(ds[0]) : "";
  if (!ds.length || ds.some((d) => !d.info.storage)) { ["cSuccess", "cTrash", "cFail"].forEach((k) => ($(k).textContent = ds.length ? "กำลังนับ..." : "-")); return; }
  const counting = ds.some((d) => d.info.storage.counting);
  const sum = (k) => ds.reduce((a, d) => [a[0] + (d.info.storage[k] || [0])[0], a[1] + (d.info.storage[k] || [0, 0])[1]], [0, 0]);
  const f = (x) => (counting ? "กำลังนับ..." : x[0].toLocaleString() + " ไฟล์ · " + human(x[1]));
  $("cSuccess").textContent = f(sum("success")); $("cTrash").textContent = f(sum("trash")); $("cFail").textContent = f(sum("fail"));
}

/* ---------- Screen off: wake it, then ask (every time) whether to keep it on while on USB ---------- */
async function wakeScreen(d) {
  await run("เปิดหน้าจอ " + label(d), async () => {
    await d.sh("input keyevent 224");
    d.info.screenOn = true; renderDevices();
    if (await confirmBox(`เปิดหน้าจอ ${label(d)} แล้ว\n\nให้หน้าจอเครื่องนี้เปิดค้างไว้ ไม่ดับเอง ตอนเสียบสาย USB อยู่ไหม?\n(ถอดสายแล้วจอจะดับตามปกติ)`)) {
      await d.shOk("svc power stayon usb");
      log(`${label(d)}: ตั้งให้จอเปิดค้างตอนเสียบสาย USB แล้ว`);
    }
  });
}

/* ---------- Light status poll: screen on/off and battery, every 15 s ---------- */
async function pollStatus(d) {
  const r = await d.sh("dumpsys power | grep -m1 mWakefulness=; " + BATT_ASK);
  const wake = (r.out.match(/mWakefulness=(\w+)/) || [])[1];
  let changed = false;
  if (wake) { const on = wake === "Awake"; if (d.info.screenOn !== on) { d.info.screenOn = on; changed = true; } }
  if (d.info.battery && putBatt(d.info.battery, readBatt(r.out))) changed = true;
  return changed;
}
/** the main computer reads every device twice a minute, also those this page asks seldom (screen off, resting): what it read later than this page counts */
function battFromMain() {
  const M = mon.monData(); if (!M || M.silent || mon.monErr()) return;
  let changed = false;
  for (const m of M.devs) { const d = devices.get(m.s); if (d && !d.closed && d.info.battery && m.at && putMain(d.info.battery, m, Date.now() - (M.now - m.at))) changed = true; }
  if (changed) renderDevices();
}
// One question at a time per device, all devices side by side. A device on Wi-Fi with its screen off may answer late: that is not a
// dead link. (Before, the rounds ran into each other and one slow moment counted twice, so the page itself cut devices that were fine)
const SILENT_MS = { usb: 20000, wifi: 90000 };
/* Over Wi-Fi every question to a device with its screen off is a risk: it hears late, and Windows gives the link up after about 20 s without
   an answer (log of 2026-12-23: 126 breaks in 19 minutes, the open question 18 s old in the middle, the Wi-Fi of the devices never broke).
   So ask seldom: every 2 minutes with the screen off, every 30 s with it on. The main computer watches all of them anyway. */
const askGap = (d) => (d.via === "wifi" ? st.load("askGap", [30000, 120000])[d.info.screenOn === false ? 1 : 0] : 0);
function pollAll() {
  if (document.hidden) return;
  // Wi-Fi devices take turns, the longest unasked first: after the page was in the background all are due, and asking all at the same moment
  // broke several links at once (log of 2026-12-24). One that has not answered for 8 s no longer holds a place
  let room = ASK_LANES - all().filter((d) => d.via === "wifi" && d._ask && Date.now() - d._ask < 8000).length, more = false;
  for (const d of all().sort((a, b) => (a._okAt || 0) - (b._okAt || 0))) {
    if (d.busy || d.resting) continue;
    if (d._ask) { const ms = Date.now() - d._ask; if (ms > (d.via === "wifi" ? SILENT_MS.wifi : SILENT_MS.usb)) pollDrop(d); else if (ms > SILENT_MS.usb && d.via === "wifi") pollProbe(d); continue; }
    if (Date.now() - (d._okAt || 0) < askGap(d) || restable(d)) continue;
    if (d.via === "wifi" && room-- <= 0) { more = true; continue; }
    d._ask = Date.now();
    pollStatus(d).then((changed) => { const ms = Date.now() - d._ask; d._fails = 0; d._okAt = Date.now(); if (ms > 8000 && d.via === "wifi") trace(d.serial, "ตอบช้า " + Math.round(ms / 1000) + " วิ"); if (d.via === "wifi" && d._todo && !d._full && !d.busy && (d.info.screenOn ? Date.now() - d._todo > 60000 : Date.now() - d._todo > TODO_MS)) readDetails(d).then(renderAll, () => {}); if (changed) renderDevices(); }, () => { d._fails = (d._fails || 0) + 1; if (!d.closed && d._fails >= 2) pollDrop(d); }).finally(() => { d._ask = 0; if (pollMore) pollSoon(); });
  }
  pollMore = more;
}
const ASK_LANES = 4;
let pollTm = 0, pollMore = false;
const pollSoon = () => { clearTimeout(pollTm); pollTm = setTimeout(pollAll, 1000); };
/* A 95W serves one computer at a time: while this page holds it, the main computer reads nothing and no other page gets in. So it is let go when
   nobody uses it here for 30 s (no job) and the main computer is there to watch it, also while it is picked or its card is open: two
   computers with the page open have to share it (owner, 2027-01-02: a Mac and a PC). It stays on the page, and the
   next command calls it again by itself (Device.rest / _use in adb.js) */
const REST_MS = 30000, REST_CHECK = 10 * 60000;
const restable = (d) => d.via === "wifi" && wifi.direct && !!d._again && /^95W/i.test(d.info.model || "") && !d.busy && !wifi.add.run.size && mon.watches(d.serial);
const isTaken = (d) => Date.now() - (d.taken || 0) < 2 * 60000;
async function restAll() {
  for (const d of wifiDevs()) {
    if (d.via !== "wifi" || d.busy) continue;
    if (!d.resting) {
      if (restable(d) && !d._ask && Date.now() - d.used > st.load("restAfter", REST_MS) && await d.rest()) { trace(d.serial, "พักสายให้คอมหลัก"); wifiDraw(); }
      continue;
    }
    // resting: the main computer answers for it. It went silent, or says the device is gone: look for ourselves, not reached = lost
    const there = mon.watches(d.serial), now = Date.now();
    if (d._waking) continue;
    if (!there || (mon.seesNow(d.serial) === false && now - d.used > 3 * 60000 && now - (d._restCheck || 0) > REST_CHECK)) { if (there) d._restCheck = now; trace(d.serial, !there ? "คอมหลักเงียบ · ต่อสายเอง" : "คอมหลักว่าหลุด · ลองต่อเอง"); d.sh("echo 1").then(() => wifiDraw(), () => { if (!d.closed && d.resting && !mon.watches(d.serial)) d.close(); wifiDraw(); }); }      // in use elsewhere and nobody to watch it: not shown as ready
  }
}
/* Silent for 20 s: is it the device or only this link? Call the device a second time. It answers = the old link hangs, so take a new one
   now instead of waiting out the 90 s. It does not = leave the old one alone, it may still answer. (A 95W takes one computer at a time: not asked) */
async function pollProbe(d) {
  if (!wifi.direct || d._probe || /^95W/i.test(d.info.model || "") || Date.now() - (d._probeAt || 0) < 20000) return;
  d._probe = true; const t0 = Date.now(), quiet = () => Math.round((Date.now() - d._ask) / 1000);
  try {
    const x = await adb.openDirect(d.addr, 8000), same = x.serial === d.serial; await x.close();
    if (!d._ask || d.closed) return;
    trace(d.serial, `สายเดิมเงียบ ${quiet()} วิ แต่โทรใหม่${same ? "ติด" : "เจอเครื่องอื่น"}ใน ${Date.now() - t0} ms`);
    if (same) await pollDrop(d, "สายเดิมค้าง · เครื่องยังอยู่ ต่อสายใหม่ให้");
  } catch (e) { if (d._ask && !d.closed) trace(d.serial, `สายเดิมเงียบ ${quiet()} วิ โทรใหม่ก็ไม่ติด (${e.message}, ${Date.now() - t0} ms)`); }
  finally { d._probe = false; d._probeAt = Date.now(); }
}
/* Somebody holds the power button: does it go off? The usual round hears that after up to a minute and a half, so this one device is asked every
   2 seconds, for 45 seconds only (src/pwrlive.js calls this). Silent for 4 s, and a second call is not answered either = it is off */
const OFF_MS = 45000, OFF_QUIET = 4000;
async function watchOff(d) {
  if (!d || d.via !== "wifi" || d.watching) return;
  d.watching = true;
  try {
    for (let p; !d.closed && !d.resting && (p = pwrlive.pressOf(d.serial)) && Date.now() - p.at < OFF_MS; ) {
      if (await Promise.race([d.sh("echo 1").then(() => true, () => false), sleep(OFF_QUIET).then(() => false)])) { await sleep(2000); continue; }
      if (d.closed || d.stopped) return;
      // chosen in the menu: no doubt left. A 95W takes one computer at a time, so a second call says nothing about it
      if (wifi.direct && !p.how && !/^95W/i.test(d.info.model || "")) { const x = await adb.openDirect(d.addr, 5000).catch(() => null); if (x) { d.alive = x.serial === d.serial; x.close().catch(() => {}); } }
      if (!d.closed) await pollDrop(d, d.alive ? "สายเดิมค้าง · เครื่องยังอยู่ ต่อสายใหม่ให้" : "ดับหลังมีคนกดปุ่มพาวเวอร์");
      return;
    }
  } finally { d.watching = false; }
}
// no answer at all = the link is dead (e.g. the device turned USB debugging off): drop it so it can reconnect
async function pollDrop(d, why) {
  if (d.closed || d._dropping) return;
  d._dropping = true;
  d.endBy = why ? "เว็บ (สายค้าง)" : "เว็บ (เงียบครบเวลา)";
  log(`${label(d)} ${why || "ไม่ตอบสนอง ตัดการเชื่อมต่อเก่าแล้ว เสียบใหม่หรือรอเครื่องกลับมา เว็บจะต่อให้เอง"}`);
  await d.close(); setTimeout(autoConnect, 3000);
}

function renderAll() {
  renderDevices();
  let d = devices.get(selected);
  if (d && d.via === "wifi") d = undefined;
  renderStorage(d);
  renderInfo(d);
  renderApps(d);
  renderProfiles();
  renderBannedFound(d);
  renderLock(d);
  renderToday();
  renderRegistry();
  // on the Files menu, picking another device opens that device's storage
  const on = document.querySelector(".tabs .on");
  if (on && on.dataset.tab === "files" && d && fbSerial !== d.serial) openFilesTab();
}

/* =====================================================================
   Storage + cleanup (the main feature)
   ===================================================================== */
const TRASH = "-name '.trashed-*'";
// Every find uses -H: on Android /sdcard is a symlink, and find does not enter a symlinked start folder without it
// One pass per folder: number of files and total KB. Missing folder -> 0 0
// Fast: list names (readdir only) for the count and one `du -sk` for the size, instead of a stat per file
// "files KB" for one folder. Without find: count with ls -lR (lines starting with "-" are files)
const statCmd = (d, dir) => hasCap(d, "find")
  ? `if [ -d ${q(dir)} ]; then echo $(${findIn(d, dir)} -type f 2>/dev/null | wc -l) $(du -sk ${q(dir + "/")} 2>/dev/null | cut -f1); else echo 0 0; fi`
  : `if [ -d ${q(dir)} ]; then n=$(ls -lR ${q(dir + "/")} 2>/dev/null | grep -c '^-'); set -- $(du -sk ${q(dir + "/")} 2>/dev/null) 0; echo $n $1; else echo 0 0; fi`;
// Trash lives next to the photos; Android/ (every app's private data, huge) is skipped instead of searched
const TRASH_FIND = `find -H /sdcard -path /sdcard/Android -prune -o -type f ${TRASH}`;
const trashStatCmd = (d) => noTrash(d) || !hasCap(d, "find") ? "echo 0 0" : `${TRASH_FIND} -exec du -k {} + 2>/dev/null | awk '{s+=$1;n++} END {print n+0, s+0}'`;
// Delete in batches of 300, several at a time (xargs -P; 4 unless Settings > ลบพร้อมกัน says 8 or 16), and print how
// many each batch removed so the page can show progress. Phones whose xargs has no -P fall back to one batch at a time.
// (the -P check runs before the pipeline: put inside it, it would swallow the file list)
const DEL_PAR = [4, 8, 16];
const delPar = () => { const n = +st.load("delPar", 4); return DEL_PAR.includes(n) ? n : 4; };
// over Wi-Fi at most 2 deletes run side by side (many parallel streams can stall a Wi-Fi link)
const parCheck = (d) => `if echo | xargs -P 2 true 2>/dev/null; then P="-P ${d && d.via === "wifi" ? Math.min(2, delPar()) : delPar()}"; else P=""; fi;`;
const BATCH_DEL = `xargs -0 -n 300 $P sh -c 'if rm -f "$@"; then echo $#; else n=0; for f; do [ -e "$f" ] || n=$((n+1)); done; echo $n; fi' _`;      // a refused file is not counted as deleted
// Photos and videos outside Flash Kit's own folders (camera, screenshots, Pictures, other apps)
const MEDIA = "\\( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' -o -iname '*.webp' -o -iname '*.heic' -o -iname '*.gif' -o -iname '*.mp4' -o -iname '*.3gp' \\)";
const OTHER_MEDIA = (d) => `${findIn(d, "/sdcard")} -type f ${MEDIA} -not -path '/sdcard/Android/*' -not -path '*/imagePath/*' -not -name '.trashed-*'`;

/*
 * Storage size. Newer phones: `df -k` gives plain KB numbers. Android 6 toolbox df has no -k and prints sizes like
 * "11.6G 2.1G 9.5G"; long filesystem names can also push the numbers onto their own line. Every line is tried.
 */
const KB = { "": 1, K: 1, M: 1024, G: 1024 * 1024, T: 1024 * 1024 * 1024 };
function dfSize(tok, plainKb) {
  const m = /^(\d+(?:\.\d+)?)([KMGT]?)i?B?$/i.exec(tok || "");
  if (!m) return null;
  const u = m[2].toUpperCase();
  return Math.round(parseFloat(m[1]) * (u ? KB[u] : plainKb ? 1 : 1 / 1024));
}
function parseDf(text, plainKb) {
  for (const line of text.split("\n").reverse()) {
    const t = line.trim().split(/\s+/);
    for (let i = 0; i + 1 < t.length; i++) {
      const total = dfSize(t[i], plainKb), used = dfSize(t[i + 1], plainKb);
      if (total && used !== null && used <= total) return { total, used };
    }
  }
  return null;
}
async function df(d) {
  const r = await d.sh("df -k /sdcard/ 2>/dev/null; echo @@; df /sdcard/ 2>/dev/null; df /storage/emulated/0 2>/dev/null; df /data 2>/dev/null");
  const [a, b = ""] = r.out.split("@@");
  return parseDf(a, true) || parseDf(b.split("\n").filter((l) => /\d/.test(l)).slice(0, 2).join("\n"), true) || { total: 0, used: 0 };
}

// over Wi-Fi only 2 devices count files at once: many heavy `find` runs together can make a Wi-Fi link stall and drop
let wfCountRun = 0; const wfCountQ = [];
/** back over Wi-Fi within 10 minutes: show the last count instead of going through tens of thousands of files again */
function recentCount(d) {
  const f = d.via === "wifi" && filesOf.get(d.serial);
  if (!f || f.counting || !(Date.now() - f.at < 600000)) return false;
  d.info.storage = f; if (d.serial === selected) renderStorage(d); renderDevices();
  return true;
}
async function refreshStorage(d) {
  if (d.via !== "wifi") return refreshStorageNow(d);
  if (wfCountRun >= 2) await new Promise((res) => wfCountQ.push(res));
  wfCountRun++;
  try { return await refreshStorageNow(d); } finally { wfCountRun--; const n = wfCountQ.shift(); if (n) n(); }
}
const filesOf = new Map();      // serial -> last count made on this computer, kept after the link closes (status centre)
async function refreshStorageNow(d) {
  const p = d.info.profile;
  const s = await df(d);
  d.info.storage = { ...s, counting: true };
  const counting = !d.status || d.status.done;
  if (counting) setStatus(d, { title: "กำลังนับไฟล์" });
  if (d.serial === selected) renderStorage(d);
  // the three counts run side by side over separate ADB streams
  const num = (r) => { const v = r.out.trim().split(/\s+/).map((x) => parseInt(x, 10) || 0); return [v[0] || 0, v[1] || 0]; };
  const t0 = Date.now(), took = {};
  const timed = (k, c) => d.sh(c).then((r) => { took[k] = Math.round((Date.now() - t0) / 1000); return r; });
  const [sc, fc, tc] = await Promise.all([timed("success", statCmd(d, p.success)), timed("fail", statCmd(d, p.fail)), timed("trash", trashStatCmd(d))]);
  if (Date.now() - t0 > 10000) log(`${label(d)}: นับไฟล์ใช้เวลา success ${took.success} วิ · fail ${took.fail} วิ · ถังขยะ ${took.trash} วิ`);
  d.info.storage = { ...s, success: num(sc), fail: num(fc), trash: num(tc), at: Date.now() };
  // a device with no success/fail folders (not a Flash Kit one): count its camera/picture files so the Wi-Fi page still shows something
  if (!d.info.storage.success[0] && !d.info.storage.fail[0]) {
    try { const [p1, p2] = await Promise.all([d.sh(statCmd(d, "/sdcard/DCIM")), d.sh(statCmd(d, "/sdcard/Pictures"))]); const x = num(p1), y = num(p2); d.info.storage.photo = [x[0] + y[0], x[1] + y[1]]; } catch (e) { /* skip */ }
  }
  if (d.serial && s.total) filesOf.set(d.serial, d.info.storage);
  if (counting && d.status && d.status.title === "กำลังนับไฟล์") setStatus(d, null);
  st.updateRegistry(d.serial, { model: d.info.model, storage: `${human(s.used)} / ${human(s.total)}` });
  renderStorage(devices.get(selected)); renderDevices();
}

function renderStorage(d) {
  if ($("devCard")) { renderCard(); renderDock(); return; }
  const s = d && d.info.storage;
  $("model").textContent = d ? label(d) : "-";
  if (!s) { ["used", "total", "cSuccess", "cTrash", "cFail"].forEach((k) => ($(k).textContent = "-")); $("bar").style.width = 0; return; }
  const pct = s.total ? Math.round((s.used / s.total) * 100) : 0;
  $("used").textContent = human(s.used) + " (" + pct + "%)";
  $("total").textContent = "เหลือว่าง " + human(s.total - s.used) + " จาก " + human(s.total);
  $("bar").style.width = pct + "%"; $("bar").className = pct > 85 ? "bar bad" : pct > 70 ? "bar warn" : "bar";
  const f = (x) => (s.counting ? "กำลังนับ..." : x[0].toLocaleString() + " ไฟล์ · " + human(x[1]));
  $("cSuccess").textContent = f(s.success); $("cTrash").textContent = f(s.trash); $("cFail").textContent = f(s.fail);
}

function renderToday() {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const h = st.history().filter((x) => x.time >= start.getTime());
  $("todayFreed").textContent = h.length ? `วันนี้ลบไปแล้ว ${h.length} ครั้ง ได้พื้นที่คืนรวม ${human(h.reduce((a, x) => a + (x.freedKb || 0), 0))} (ทุกเครื่อง)` : "";
}

/*
 * Fast delete (experimental, Android 11+ only, off unless ticked): on those phones every file removed through
 * /sdcard goes through Android's storage layer one by one (about 30 files a second on a K3S). Asking the media
 * store to drop the whole folder in one call lets Android remove the files itself; the normal delete then clears
 * whatever it did not know about (folders hidden from the gallery with .nomedia). The count it prints is how many
 * files went in that one call. Only paths under the exact folder (trailing slash, LIKE wildcards escaped) match.
 */
const fastDelOn = (d) => (parseInt(d.info.sdk, 10) || caps(d).sdk || 0) >= 30 && !!st.load("fastDelete", false) && hasCap(d, "find");
function fastDelCmd(d, dir) {
  const abs = dir.replace(/^\/sdcard(?=\/|$)/, "/storage/emulated/0").replace(/\/+$/, "");
  const like = abs.replace(/[\\%_]/g, (c) => "\\" + c) + "/%";
  const count = `${findIn(d, dir)} -type f 2>/dev/null | wc -l`;
  return `[ -d ${q(dir)} ] || exit 0; b=$(${count}); content delete --uri content://media/external/file --where ${q(`_data LIKE '${like}' ESCAPE '\\'`)} >/dev/null 2>&1; a=$(${count}); echo $((b - a)); `;
}
const folderDel = (d, dir) => (fastDelOn(d) ? fastDelCmd(d, dir) : "") + delCmd(d, dir);
const KIND = {
  success: { label: "รูป success", short: "ลบ success", cmd: (p, d) => folderDel(d, p.success) },
  fail: { label: "รูป fail", short: "ลบ fail", cmd: (p, d) => folderDel(d, p.fail) },
  trash: { label: "ขยะ .trashed", short: "ล้างถังขยะ", cmd: (p, d) => noTrash(d) || !hasCap(d, "find") ? "true" : hasCap(d, "x0") ? `${parCheck(d)} ${TRASH_FIND} -print0 2>/dev/null | ${BATCH_DEL}` : `${TRASH_FIND} 2>/dev/null | ${LOOP_DEL("rm -f")}` }
};
// Files go through find -print0 | xargs (never `rm -rf dir/*`, which fails with "argument list too long").
// Missing folder (fresh device) means nothing to delete, not an error. Each output line = files removed by one batch.
// Older devices without find or xargs -0: a plain shell loop, printing a count every 100 files for the progress bar
const LOOP_DEL = (rm) => `{ n=0; while IFS= read -r f; do ${rm} "$f"; n=$((n+1)); if [ $n -ge 100 ]; then echo $n; n=0; fi; done; echo $n; }`;
function delCmd(d, dir) {
  if (hasCap(d, "find") && hasCap(d, "x0")) return `${parCheck(d)} [ -d ${q(dir)} ] || exit 0; ${findIn(d, dir)} -type f -print0 | ${BATCH_DEL}`;
  if (hasCap(d, "find")) return `[ -d ${q(dir)} ] || exit 0; ${findIn(d, dir)} -type f 2>/dev/null | ${LOOP_DEL("rm -f")}`;
  // no find at all: remove each entry of the folder (subfolders whole), the folder itself stays for Flash Kit
  return `cd ${q(dir + "/")} 2>/dev/null || exit 0; ls -a | grep -vx '\\.\\{1,2\\}' | sed 's|^|./|' | ${LOOP_DEL("rm -rf")}`;
}

/* ---------- File manager: every file and folder in the phone storage, biggest first, delete what is ticked ---------- */
const FB_ROOT = "/sdcard";
let fbPath = FB_ROOT, fbItems = [];
// Android/ holds every app's own data (Flash Kit's included): browsing is fine, deleting there is not offered
const fbLocked = (p) => p === FB_ROOT + "/Android" || p.startsWith(FB_ROOT + "/Android/");
const fbWarn = (p) => /\/imagePath(\/fail)?$/.test(p) || /\/imagePath\/fail\//.test(p);
/*
 * Names first, folder sizes after: adding up a whole big folder (Android 11+ storage is slow to read) could keep
 * the list from showing for half an hour. The list shows at once; each folder's size fills in by itself, one at a
 * time, in the background (stops when another folder is opened or the device is unplugged).
 */
let fbGen = 0;
async function fbList(d, path) {
  busyMsg("กำลังอ่านโฟลเดอร์ · " + (path.replace(FB_ROOT, "") || "/"));
  const r = await d.sh(`cd ${q(path)} || exit 1; ls -A | while IFS= read -r f; do if [ -d "$f" ] && [ ! -L "$f" ]; then printf 'd\\t\\t%s\\n' "$f"; else printf 'f\\t%s\\t%s\\n' "$(du -k "$f" 2>/dev/null | cut -f1)" "$f"; fi; done`);
  if (r.code) throw new Error("เปิดโฟลเดอร์นี้ไม่ได้: " + (r.err || r.out).trim());
  fbPath = path; fbSerial = d.serial;
  fbItems = r.out.split("\n").map((l) => { const [t, kb, ...n] = l.split("\t"); return { dir: t === "d", kb: t === "d" ? null : +kb || 0, name: n.join("\t") }; })
    .filter((x) => x.name).sort((a, b) => (b.dir - a.dir) || (b.kb || 0) - (a.kb || 0) || a.name.localeCompare(b.name));
  renderFb();
  fbSizes(d, path, ++fbGen);
}
async function fbSizes(d, path, gen) {
  const live = () => gen === fbGen && fbPath === path && !d.closed && !d.stopped;
  for (const x of fbItems.filter((i) => i.dir)) {
    if (!live()) return;
    try { x.kb = parseInt((await d.sh(`du -sk ${q(path + "/" + x.name)} 2>/dev/null`)).out, 10) || 0; }
    catch (e) { return; }
    if (!live()) return;
    if (!fbItems.some((i) => i.kb === null)) fbItems.sort((a, b) => b.kb - a.kb);   // all known: biggest first
    renderFb();
  }
}
// The Files menu opens the selected device's storage by itself (and again when another device is picked)
let fbSerial = null;
function openFilesTab() {
  const d = devices.get(selected);
  if (!d || d.closed) return;
  if (fbSerial === d.serial && fbItems.length) return;
  run("เปิดไฟล์ในเครื่อง", () => fbList(d, FB_ROOT));
}
function folderIcon() {
  const s = el("span", { class: "fico", "aria-hidden": "true" });
  s.innerHTML = '<svg class="i"><use href="#i-folder"/></svg>';
  return s;
}
function renderFb() {
  const box = $("fbList");
  if (!box) return;
  $("fbCard").hidden = false;
  if ($("fbIdle")) $("fbIdle").hidden = true;
  const pending = fbItems.some((x) => x.kb === null);
  $("fbPath").textContent = "ที่เก็บในเครื่อง" + (fbPath.replace(FB_ROOT, "") || "") + "  ·  " + (pending ? "กำลังคำนวณขนาด…" : human(fbItems.reduce((s, x) => s + x.kb, 0)));
  $("fbUp").hidden = fbPath === FB_ROOT;
  const locked = fbLocked(fbPath);
  $("fbLockNote").hidden = !locked;
  // sizes fill in while the list is on screen: keep what is ticked
  const ticked = new Set([...box.querySelectorAll("input:checked")].map((c) => c.dataset.path));
  box.replaceChildren(...(fbItems.length ? fbItems.map((x) => {
    const full = fbPath + "/" + x.name;
    const lock = fbLocked(full);
    const c = lock ? el("span", { class: "tag sys", text: "ห้ามลบ" }) : el("input", { type: "checkbox", "data-path": full, "data-kb": x.kb || 0 });
    if (!lock && ticked.has(full)) c.checked = true;
    return el("div", { class: "item" },
      el("label", { class: "row", style: "gap:10px;flex-wrap:nowrap;min-width:0;flex:1" }, c,
        x.dir ? folderIcon() : null,
        el("span", { class: "nm" }, x.name, el("small", { text: (x.kb === null ? "กำลังคำนวณขนาด…" : human(x.kb)) + (x.dir ? " · โฟลเดอร์" : "") + (lock ? " · ข้อมูลของแอปต่างๆ" : fbWarn(full) ? " · รูปที่อาจยังไม่ส่ง" : "") }))),
      x.dir ? el("button", { text: "เปิด", onclick: () => run("เปิดโฟลเดอร์", () => fbList(cur(), full)) }) : null);
  }) : [el("div", { class: "item mut", text: "โฟลเดอร์ว่าง" })]));
}
let otherFolders = [];
async function scanOther(ts) {
  const merged = new Map();
  for (const d of ts) {
    busyMsg("กำลังหารูปอื่นในเครื่อง · " + label(d));
    const out = (await d.sh(`${OTHER_MEDIA(d)} -exec du -k {} + 2>/dev/null | awk '{s=$1; sub(/^[0-9]+[ \\t]+/, ""); p=$0; sub(/\\/[^\\/]*$/, "", p); n[p]++; k[p]+=s} END {for (x in n) print k[x] "\\t" n[x] "\\t" x}'`)).out.replace(/\/\/+/g, "/");
    for (const line of out.split("\n")) {
      const [kb, n, dir] = line.split("\t");
      if (!dir) continue;
      const m = merged.get(dir) || { dir, kb: 0, n: 0, devs: 0 };
      m.kb += +kb || 0; m.n += +n || 0; m.devs++;
      merged.set(dir, m);
    }
  }
  otherFolders = [...merged.values()].sort((a, b) => b.kb - a.kb);
  renderOther(ts.length);
}
function renderOther(nDev) {
  const box = $("otherList");
  if (!box) return;
  $("otherCard").hidden = false;
  if (!otherFolders.length) { box.replaceChildren(el("div", { class: "item mut", text: "ไม่เจอรูปอื่นในเครื่อง" })); $("otherDel").hidden = true; return; }
  $("otherDel").hidden = false;
  box.replaceChildren(...otherFolders.map((f) => {
    const name = f.dir.replace(/^\/(sdcard|storage\/emulated\/0)\/?/, "") || "(โฟลเดอร์หลัก)";
    const c = el("input", { type: "checkbox", "data-dir": f.dir });
    return el("label", { class: "item" }, el("span", { class: "row", style: "gap:10px;flex-wrap:nowrap;min-width:0" }, c,
      el("span", { class: "nm" }, name, el("small", { text: `${f.n.toLocaleString()} ไฟล์ · ${human(f.kb)}` + (nDev > 1 ? ` · ใน ${f.devs} เครื่อง` : "") }))));
  }));
}

/* ---------- Live progress while deleting: shared by every device being cleaned at the same time ---------- */
const prog = { jobs: new Map(), start: 0 };
function progStart() { if (!prog.jobs.size) prog.start = Date.now(); }
// the status centre shows a device whose files are being deleted. It looks only every 30 s, so a short job stays up a moment longer
const delTold = new Map();
function tellDel(serial, on) {
  if (on) { if (delTold.get(serial) === 0 || !wifiReady(serial)) return; if (delTold.has(serial)) clearTimeout(delTold.get(serial)); else tellJob([serial], "del"); delTold.set(serial, 0); }
  else if (delTold.get(serial) === 0) delTold.set(serial, setTimeout(() => { delTold.delete(serial); tellJob([serial], ""); }, 40000));
}
function progEnd(serial) { tellDel(serial, false); prog.jobs.delete(serial); if (!prog.jobs.size) busyMsg("", "prog"); }
/** bulk: this device is in the one-call part of fast delete, where no count comes back: { freed } in KB */
function progUpdate(serial, done, total, what, bulk) {
  if (!prog.jobs.size && !prog.start) prog.start = Date.now();
  if (!prog.jobs.has(serial)) tellDel(serial, true);
  prog.jobs.set(serial, { done, total, what, bulk, start: (prog.jobs.get(serial) || {}).start || Date.now() });
  let D = 0, T = 0, R = 0;
  for (const j of prog.jobs.values()) { D += j.done; T += j.total; const s = (Date.now() - j.start) / 1000; if (s >= 1) R += j.done / s; }
  const rate = Math.round(R);
  const many = prog.jobs.size > 1 ? ` · ${prog.jobs.size} เครื่อง` : "";
  const pct = T ? Math.min(100, Math.round((D / T) * 100)) : 0;
  // say so while the number stands still, or it looks stuck
  const inBulk = [...prog.jobs.values()].filter((j) => j.bulk), freed = inBulk.reduce((a, j) => a + j.bulk.freed, 0);
  const wait = inBulk.length ? ` · ⚡ ${prog.jobs.size > 1 ? inBulk.length + " เครื่อง" : ""}กำลังลบรวดเดียว ตัวเลขจะค้างสักพัก ไม่ต้องกดหยุด${freed >= 1024 ? " · คืนพื้นที่แล้ว " + human(freed) : ""}` : "";
  busyMsg(`กำลังลบ${prog.jobs.size > 1 ? "" : what}${many} · ${D.toLocaleString()}${T ? " / " + T.toLocaleString() : ""} ไฟล์${T ? ` (${pct}%)` : ""}${rate ? ` · ${rate.toLocaleString()} ไฟล์/วิ` : ""}${wait}`, "prog");
  const b = $("busy"); b.classList.toggle("prog", !!T); b.style.setProperty("--pg", pct + "%");
}

/** Files still in each deleted folder: { kind: [files, KB] } */
async function leftAfterDelete(d, kinds) {
  const out = {};
  for (const k of kinds) {
    const r = await d.sh(k === "trash" ? trashStatCmd(d) : statCmd(d, d.info.profile[k]));
    const v = r.out.trim().split(/\s+/).map((x) => parseInt(x, 10) || 0);
    out[k] = [v[0] || 0, v[1] || 0];
  }
  return out;
}
/** Write to the log what is left and what the device said, so a failed delete can be looked into */
async function logDeleteTrouble(d, kinds, left, errs, later = false) {
  const top = ((await topActivity(d).catch(() => "")).match(/([\w.]+)\/[\w.$]+/) || [])[1] || "?";
  const parts = kinds.filter((k) => left[k] && left[k][0]).map((k) => `${KIND[k].label} ${left[k][0].toLocaleString()} ไฟล์`);
  log(`⚠️ ${label(d)}: ${later ? "ผ่านไป 20 วิ ไฟล์กลับมา/ยังอยู่" : "ลบแล้วยังเหลือ"} ${parts.join(", ") || "-"} · หน้าจอตอนนี้: ${top}${d.info.kiosk ? " · ใช้ iLauncher" : ""}`);
  errs.forEach((e) => log(`   ข้อความจากเครื่อง: ${e}`));
  if (parts.length) {
    const dir = d.info.profile[kinds.find((k) => k !== "trash" && left[k] && left[k][0])] || "";
    if (dir) {
      const r = await d.sh(`f=$(${findIn(d, dir)} -type f 2>/dev/null | head -1); [ -n "$f" ] && { ls -l "$f" 2>&1; rm -f "$f" 2>&1 && { [ -e "$f" ] && echo "rm ok but still there" || echo "rm ok"; }; }`).catch(() => ({ out: "" }));
      if (r.out.trim()) log(`   ลองลบ 1 ไฟล์: ${r.out.trim().split("\n").join(" | ").slice(0, 300)}`);
    }
  }
}
/** Before thousands of files: does the device let us delete at all? Tries the first 3 (they are to be deleted anyway). -> { gone, kept, say } */
async function delProbe(d, k) {
  if (!hasCap(d, "find") || (k === "trash" && noTrash(d))) return { gone: 0, kept: 0, say: "" };
  const dir = d.info.profile[k], list = k === "trash" ? `${TRASH_FIND} -print 2>/dev/null` : `[ -d ${q(dir)} ] && ${findIn(d, dir)} -type f 2>/dev/null`;
  const r = await d.sh(`{ ${list}; } | head -n 3 | while IFS= read -r f; do rm -f "$f" 2>&1; if [ -e "$f" ]; then echo @@kept; else echo @@gone; fi; done`);
  const l = r.out.split("\n"), n = (t) => l.filter((x) => x.trim() === t).length;
  return { gone: n("@@gone"), kept: n("@@kept"), say: l.filter((x) => x.trim() && !x.startsWith("@@")).join(" | ").slice(0, 300) };
}
/** Why the device refuses, for the log: what this connection may do with files, who manages the device, and whether a file of our own can be
 *  made and removed in Download. Changes no setting; only that one empty test file, which is removed again */
async function whyDenied(d, k) {
  const dir = k === "trash" ? "/sdcard/DCIM" : d.info.profile[k], t = "/sdcard/Download/.idata-test";   // one fixed name, away from Flash Kit's folders
  const r = await d.sh(["echo \"รุ่นระบบ: $(getprop ro.build.version.release) / $(getprop ro.build.version.security_patch) / $(getprop ro.build.display.id)\"", "echo \"สิทธิ์: $(id)\"",
    "echo \"appops: $(cmd appops get com.android.shell 2>&1 | grep -i -E 'storage|media|legacy' | tr '\\n' ' ')\"",
    "echo \"permission: $(dumpsys package com.android.shell 2>/dev/null | grep -E 'STORAGE.*granted|MEDIA.*granted' | sort -u | tr -s ' \\n' ' ')\"",
    "echo \"ผู้จัดการเครื่อง: $(dumpsys device_policy 2>/dev/null | grep -i -E 'owner|admin=|package=' | head -n 6 | tr -s ' \\n' ' ')\"",
    "echo \"ข้อห้าม: $(dumpsys user 2>/dev/null | grep -E 'no_[a-z_]+' | sort -u | head -n 12 | tr -s ' \\n' ' ')\"",
    `echo "ไฟล์ทดสอบ (Download): $({ touch ${t} 2>&1 && { echo สร้างได้; rm -f ${t} 2>&1; [ -e ${t} ] && echo ลบไม่ได้ || echo ลบได้; }; } | tr '\\n' ' ')"`,
    `echo "โฟลเดอร์: $(ls -ld ${q(dir)} 2>&1)"`].join("; ")).catch((e) => ({ out: "อ่านสาเหตุไม่ได้: " + e.message }));
  r.out.split("\n").map((x) => x.trim()).filter(Boolean).forEach((x) => log("   " + x.slice(0, 500)));
}
/** Delete the given kinds on one device, record history, return KB freed */
async function cleanup(d, kinds, how = "กดเอง") {
  const before = (await df(d)).used;
  const t0 = Date.now();
  let files = 0, partial = false, denied = 0, tried = 0;
  const errs = [];
  draining.add(d.serial); renderDevices();
  try {
    for (const k of kinds) {
      const s = d.info.storage && !d.info.storage.counting ? d.info.storage : null;
      const total = s && s[k] ? s[k][0] : 0, kb = s && s[k] ? s[k][1] : 0;
      let done = 0, lastPaint = 0, bulk = null;
      const stTitle = KIND[k].short;
      const showLeft = () => setStatus(d, { title: stTitle, big: Math.max(0, total - done).toLocaleString(), unit: bulk ? "ไฟล์ · ⚡ กำลังลบรวดเดียว" + (bulk.freed >= 1024 ? " คืนแล้ว " + human(bulk.freed) : "") : total ? "ไฟล์ที่เหลือ" : "ไฟล์", ring: total ? (done / total) * 100 : 0 });
      progUpdate(d.serial, 0, total, KIND[k].label);
      showLeft();
      const pr = await delProbe(d, k);
      if (pr.gone || pr.kept) tried++;
      done += pr.gone; files += pr.gone;
      if (pr.kept && !pr.gone) {      // refused from the first file on: tens of thousands of tries would end the same way
        denied++; log(`⛔ ${label(d)}: เครื่องไม่ยอมให้ลบ ${KIND[k].label} · ${pr.say || "ไม่บอกเหตุผล"}`);
        if (denied === 1) await whyDenied(d, k);
        continue;
      }
      // fast delete: one call for the whole folder first, and its first line comes only when that is over. Until then the used space is what shows it is working
      let look = 0;
      if (k !== "trash" && fastDelOn(d)) {
        const from = k === kinds[0] ? before : (await df(d)).used, mine = bulk = { freed: 0 };
        const paint = () => { progUpdate(d.serial, done, Math.max(total, done), KIND[k].label, bulk); showLeft(); };
        const again = () => { look = setTimeout(async () => {
          const u = await df(d).then((x) => x.used, () => 0);
          if (bulk !== mine) return;
          if (u) { mine.freed = Math.max(mine.freed, from - u); paint(); }
          again();
        }, 5000); };
        paint(); again();
      }
      const bulkEnd = () => { clearTimeout(look); if (bulk) { bulk = null; progUpdate(d.serial, done, Math.max(total, done), KIND[k].label); showLeft(); } };
      const r = await d.shStream(KIND[k].cmd(d.info.profile, d), (line) => {
        bulkEnd();
        const n = parseInt(line, 10);
        if (!n) return;
        done += n; files += n;
        // count down the numbers on screen as the files go
        if (s && s[k]) s[k] = [Math.max(0, total - done), total ? Math.round(kb * Math.max(0, total - done) / total) : 0];
        if (Date.now() - lastPaint > 250) { lastPaint = Date.now(); progUpdate(d.serial, done, Math.max(total, done), KIND[k].label); renderDock(); showLeft(); }
      }).finally(() => { clearTimeout(look); bulk = null; });
      progUpdate(d.serial, done, Math.max(total, done), KIND[k].label);
      if (r.err && r.err.trim()) errs.push(`${KIND[k].label}: ${r.err.trim().split("\n").slice(0, 3).join(" | ").slice(0, 300)}`);
      if (r.code && r.code !== 123) throw new Error(`ลบ${KIND[k].label}ไม่ครบ: ` + (r.err || r.out).trim().slice(-200));
      if (r.code) partial = true;   // xargs 123 = some file could not be removed; the recount below shows what is left
    }
  } finally { draining.delete(d.serial); progEnd(d.serial); renderDevices(); }
  if (tried) d.info.delNo = denied > 0;
  if (denied && (d.info.il || []).length) await ilState(d).then((s) => ilKeep(d, s)).catch(() => {});      // somebody may have put it back into iLauncher at the device
  if (denied && denied === tried) { setStatus(d, { title: "ลบไม่ได้", unit: "เครื่องไม่ยอมให้ลบ", err: true, done: true }); throw new Error("DEL_DENIED"); }
  const after = (await df(d)).used;
  const freed = Math.max(0, before - after);
  st.addHistory({ serial: d.serial, model: d.info.model, action: kinds.map((k) => KIND[k].label).join(" + "), how, files, freedKb: freed });
  const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
  const how2 = `พร้อมกัน ${hasCap(d, "x0") ? delPar() : 1} ทาง${fastDelOn(d) ? " + ลบเร็ว" : ""}`;
  log(`${label(d)}: ลบ ${files.toLocaleString()} ไฟล์ ได้พื้นที่คืน ${human(freed)}${partial ? " (มีบางไฟล์ลบไม่ได้)" : ""} · ใช้เวลา ${secs >= 60 ? Math.floor(secs / 60) + " นาที " : ""}${secs % 60} วิ (${Math.round(files / secs)} ไฟล์/วิ · ${how2})`);
  if (files) cards.tell(d.serial, "del", { n: files });
  setStatus(d, { title: "ลบเสร็จ", big: "+" + human(freed), unit: files.toLocaleString() + " ไฟล์", ring: 100, done: true });
  // Check that the folders really are empty now (a device can say a file went and still keep it)
  const left = await leftAfterDelete(d, kinds);
  const leftN = Object.values(left).reduce((a, x) => a + x[0], 0);
  if (denied || leftN > files) setStatus(d, { title: "ลบไม่หมด", big: leftN.toLocaleString(), unit: "ไฟล์ยังเหลือ", err: true, done: true });
  if (leftN || errs.length) await logDeleteTrouble(d, kinds, left, errs);
  if (partial || leftN || !d.info.storage || d.info.storage.counting) await refreshStorage(d);
  else { const s = d.info.storage; kinds.forEach((k) => (s[k] = [0, 0])); s.used = after; renderStorage(devices.get(selected)); renderDevices(); }
  // files that come back by themselves (an app writing them again) show up a little later: look once more
  if (!leftN) setTimeout(async () => {
    if (d.closed || d.busy) return;
    const again = await leftAfterDelete(d, kinds).catch(() => null);
    if (again && Object.values(again).some((x) => x[0])) { await logDeleteTrouble(d, kinds, again, [], true).catch(() => {}); refreshStorage(d).then(() => { renderStorage(devices.get(selected)); renderDevices(); }).catch(() => {}); }
  }, 20000);
  renderToday(); renderHistory();
  return freed;
}

// A delete over Wi-Fi that is cut by a drop is remembered and run again by itself when the device connects back,
// until it finishes (what is already deleted stays deleted, so running it again only does the rest).
const wfResume = new Map();
async function cleanupTracked(d, kinds, back) {
  if (d.via !== "wifi") return cleanup(d, kinds);
  const ent = { kinds, at: Date.now(), tries: 0, back };
  wfResume.set(d.serial, ent);
  try { const r = await cleanup(d, kinds); wfResume.delete(d.serial); return r; }
  catch (e) {
    if (/UNPLUGGED|disconnect|closed/i.test(String(e && e.message))) { wfSay(label(d) + " หลุดระหว่างลบ · จะลบต่อให้เองเมื่อเครื่องต่อ Wi-Fi กลับมา (ที่ลบไปแล้วไม่ลบซ้ำ)", true); }
    else wfResume.delete(d.serial);
    throw e;
  }
}
function wifiResume(d) {
  const ent = wfResume.get(d.serial);
  if (!ent || d.via !== "wifi") return;
  if (Date.now() - ent.at > 90 * 60000 || ent.tries >= 8) {
    wfResume.delete(d.serial); log(label(d) + ": เลิกลบต่อ (นานเกินไปหรือหลุดหลายครั้ง) กดลบใหม่ได้เลย");
    if (ent.back) wifiOnTicked(() => run("กลับเข้า iLauncher (หลังลบไม่จบ)", () => ilReturn(d, new Error("หลุดหลายครั้ง"), ent.back)), [d.serial]);
    return;
  }
  ent.tries++;
  wfSay(label(d) + " ต่อกลับมาแล้ว · ลบต่อให้ (ครั้งที่ " + ent.tries + ")");
  wifiOnTicked(() => run("ลบต่อ (หลังต่อ Wi-Fi กลับ)", async () => {
    progStart();
    let bad = null;
    try { await cleanup(d, ent.kinds); }
    catch (e) { if (/UNPLUGGED|disconnect|closed/i.test(String(e && e.message))) { wfSay(label(d) + " หลุดอีก · จะลบต่อเมื่อต่อกลับ", true); return; } bad = e; }
    wfResume.delete(d.serial);
    if (ent.back) await ilReturn(d, bad, ent.back);
    if (bad) throw bad;
  }), [d.serial]);
}
/** Out of iLauncher, delete, and back in: also when deleting failed or was stopped. A device that was outside already is only deleted, and stays outside */
async function cleanupOut(d, kinds, code) {
  const before = await ilState(d);
  if (ilIsOut(before)) { log(`${label(d)}: อยู่นอก iLauncher อยู่แล้ว · ลบเลย`); ilKeep(d, before); return cleanupTracked(d, kinds); }
  let freed, bad = null, out = false;
  try {
    await ilOne(d, code.pass, true, () => { code.worked = true; }, before);
    out = true; log(`${label(d)}: ออกจาก iLauncher แล้ว · เริ่มลบ`);
    freed = await cleanupTracked(d, kinds, before);
  } catch (e) { bad = e; }
  if (wfResume.has(d.serial)) throw bad;      // the link broke while deleting: wifiResume goes on, and takes it back in
  await ilReturn(d, bad, before);
  // others may go on for minutes: this one says now that nothing was deleted, not "opening ..." until all are done
  if (bad && !out && !d.closed && !(d.status && d.status.done)) setStatus(d, { title: "ยังไม่ได้ลบ", unit: "ออก iLauncher ไม่ได้", err: true, done: true });
  if (bad) throw out || /UNPLUGGED|STOPPED/.test(bad.message) ? bad : new Error("ออก iLauncher ไม่ได้ จึงยังไม่ได้ลบ · " + bad.message);
  return freed;
}
/** The end of a delete that left iLauncher: nobody may find the device outside */
async function ilReturn(d, bad, before) {
  const st0 = d.status;
  d.stopped = false;      // Stop ends the deleting, not the way back
  try {
    if (d.closed) throw new Error("UNPLUGGED");
    const s = await ilState(d);
    if (IL.test(s.home) && (!before.ban || s.ban)) { ilKeep(d, s); if (!IL.test(s.top)) await d.sh("input keyevent 3"); return; }      // it never really left
    setStatus(d, { title: "กลับเข้า iLauncher", big: "…" });
    await ilauncherEnter(d);
    log(`${label(d)}: กลับเข้า iLauncher แล้ว`);
    setStatus(d, st0 && st0.done ? st0 : { title: bad ? "ลบไม่สำเร็จ" : "ลบเสร็จ", err: !!bad, done: true });
  } catch (e) {
    const why = d.closed || /UNPLUGGED/.test(e.message) ? "เครื่องหลุดก่อน" : /STOPPED/.test(e.message) ? "ถูกกดหยุดก่อน" : e.message;
    log(`⚠️ ${label(d)}: ยังไม่กลับเข้า iLauncher · ${why}`);
    if (!d.closed) setStatus(d, { title: "ยังไม่กลับเข้า iLauncher", err: true, done: true });
    wfShow(`⚠️ ${label(d)} ยังไม่กลับเข้า iLauncher · ${why} · กด ↩ กลับเข้า`, true);
    throw new Error(`${bad ? "ลบไม่จบ และ" : "ลบเสร็จแล้ว แต่"}ยังไม่กลับเข้า iLauncher (${why}) · กด ↩ กลับเข้า ในการ์ดเครื่อง`);
  }
}
/** the four delete buttons: the job's name, what goes, the question asked first */
const DELS = {
  success: ["ลบรูป success", ["success"], "ลบรูปทั้งหมดในโฟลเดอร์ success (อัปโหลดแล้ว)\nลบถาวร ไม่เข้าถังขยะ"],
  trash: ["ลบขยะ", ["trash"], "ลบไฟล์ขยะ .trashed- ทั้งเครื่อง (ลบถาวร)"],
  all: ["ลบทั้งหมด", ["success", "fail", "trash"], "ลบรูป success, รูป fail และไฟล์ขยะ .trashed- ทั้งหมด\nลบถาวร กู้คืนไม่ได้\n\n⚠️ คำเตือน: รูปใน fail อาจยังไม่ถูกอัปโหลด ถ้าไม่แน่ใจ ให้กด ยกเลิก แล้วไปที่ ตัวเลือกเพิ่มเติม > เก็บรูป fail ไว้ในคอมก่อน"],
  fail: ["ลบรูป fail", ["fail"], "⚠️ รูปใน fail อาจยังไม่ถูกอัปโหลด ลบแล้วกู้คืนไม่ได้\nตรวจกับหัวหน้าแล้วหรือยัง?\n\nถ้าไม่แน่ใจ ให้กด ยกเลิก แล้วไปที่ ตัวเลือกเพิ่มเติม > เก็บรูป fail ไว้ในคอมก่อน"],
};
/** out === true: leave iLauncher first and go back in afterwards (a button hands over its click event, which is not that).
 *  Several ticked devices: "each" = only the ones that have to leave do, "plain" = none of them */
const delRun = (k, out) => run(DELS[k][0] + (out === true ? " (ออก iLauncher ก่อน)" : ""), () => cleanupAction(DELS[k][1], DELS[k][2], out === true || out === "each" || out === "plain" ? out : false));
async function cleanupAction(kinds, text, out) {
  const ts = targets(), many = out === "each" || out === "plain", nm = (l) => l.slice(0, 12).map((d) => st.nameOf(d.serial) || label(d)).join(", ") + (l.length > 12 ? ` และอีก ${l.length - 12}` : "");
  // where each one stands right now, not what was read a while ago: somebody may have left or gone back in at the device
  if (many) { busyMsg("กำลังเช็กว่าเครื่องไหนต้องออก iLauncher ก่อน ..."); await Promise.all(ts.map((d) => Promise.race([ilState(d).then((s) => ilKeep(d, s)).catch(() => {}), sleep(8000)]))); }
  const need = many ? ts.filter(delMust) : [], outs = new Set(out === true ? ts : out === "each" ? need : []);
  if (many && need.length) text += out === "each"
    ? `\n\n🚪 ออก iLauncher ก่อนลบ แล้วกลับเข้าให้เอง ${need.length} เครื่อง:\n${nm(need)}\n✓ ลบได้เลย ไม่ต้องออก ${ts.length - need.length} เครื่อง\nระหว่างลบอย่าเพิ่งหยิบเครื่องที่ต้องออกไปใช้`
    : `\n\n⚠️ ${need.length} เครื่องอยู่ใน iLauncher จะลบไม่ได้:\n${nm(need)}\nถ้าจะลบด้วย กดยกเลิก แล้วเลือก "ออก iLauncher ให้" ที่แถบล่าง`;
  const who = ts.length > 1 ? `\n\nจะทำกับทุกเครื่อง ${ts.length} เครื่อง พร้อมกัน` : `\n\nเครื่อง: ${label(ts[0])}`;
  if (!(await confirmBox(text + (out === true ? "\n\n🚪 ทำให้ทีเดียว: ออก iLauncher → ลบ → กลับเข้า iLauncher\nระหว่างลบอย่าเพิ่งหยิบเครื่องไปใช้" : "") + who))) return false;
  if (!(await auth.guard("delete", kinds.join(" + ") + " · " + ts.map(label).join(", ")))) return false;
  const code = outs.size ? await ilAsk() : null;
  if (outs.size && !code) return false;
  progStart();
  // every device works at the same time; one failing does not stop the others
  const res = await Promise.allSettled(ts.map((d) => (outs.has(d) ? cleanupOut(d, kinds, code) : cleanupTracked(d, kinds))));
  if (code) ilAsked(code, code.worked);
  const bad = res.map((r, i) => (r.status === "rejected" ? `${label(ts[i])}: ${r.reason && r.reason.message}` : "")).filter(Boolean);
  // some went through: the box must not say that nothing was deleted
  if (bad.length && bad.length < ts.length) throw new Error(`ลบเสร็จ ${ts.length - bad.length} เครื่อง · ไม่สำเร็จ ${bad.length} เครื่อง · ` + bad.join(" / ").replace(/DEL_DENIED/g, "เครื่องไม่ยอมให้ลบ (น่าจะต้องออก iLauncher ก่อน)"));
  if (bad.length && res.every((r) => r.status !== "rejected" || (r.reason && r.reason.message === "DEL_DENIED"))) {
    log("ลบไม่ได้: " + ts.filter((_, i) => res[i].status === "rejected").map(label).join(", ")); throw new Error("DEL_DENIED");
  }
  if (bad.length) throw new Error(bad.join(" / "));
}

/* ---------- Back up fail photos to the computer ---------- */
async function pickBackupFolder() {
  if (!window.showDirectoryPicker) throw new Error("NO_FS");
  try { return await window.showDirectoryPicker({ mode: "readwrite", id: "k3s-backup" }); }
  catch (e) { if (e && e.name === "AbortError") return null; throw new Error("NO_FS"); }
}
async function backupFail(d, root) {
  const dir = d.info.profile.fail;
  const list = (await d.sh(`[ -d ${q(dir)} ] && ${findIn(d, dir)} -type f`)).out.replace(/\/\/+/g, "/").split("\n").map((s) => s.trim()).filter(Boolean);
  if (!list.length) { log(`${label(d)}: ไม่มีรูปใน fail ให้สำรอง`); return 0; }
  const top = await root.getDirectoryHandle(`fail-${d.serial.slice(-6)}-${stamp()}`, { create: true });
  const cache = new Map();
  const dirFor = async (rel) => {
    const parts = rel.split("/").slice(0, -1);
    let h = top, key = "";
    for (const p of parts) { key += "/" + p; if (!cache.has(key)) cache.set(key, await h.getDirectoryHandle(p, { create: true })); h = cache.get(key); }
    return h;
  };
  await d.pullMany(list, async (path, bytes, i) => {
    const rel = path.slice(dir.length).replace(/^\/+/, "");
    const fh = await (await dirFor(rel)).getFileHandle(rel.split("/").pop(), { create: true });
    const w = await fh.createWritable(); await w.write(bytes); await w.close();
    if (i % 20 === 0 || i === list.length - 1) busyMsg(`กำลังสำรอง ${i + 1}/${list.length} · ${label(d)}`);
  });
  log(`สำรองรูป fail ${list.length.toLocaleString()} ไฟล์ ลงโฟลเดอร์ ${top.name} แล้ว`);
  return list.length;
}

/* ---------- Biggest files / folders ---------- */
async function bigFiles(d) {
  busyMsg("กำลังค้นหาไฟล์ใหญ่ (อาจใช้เวลาเป็นนาที) ...");
  const dirs = (await d.sh("du -sk /sdcard/* 2>/dev/null | sort -rn | head -15")).out;
  const files = (await d.sh(findIn(d, "/sdcard") + " -type f -size +1024k -exec du -k {} + 2>/dev/null | sort -rn | head -30")).out.replace(/\/\/+/g, "/");
  const parse = (t) => t.split("\n").map((l) => l.match(/^(\d+)\s+(.+)$/)).filter(Boolean).map((m) => ({ kb: +m[1], path: m[2].trim() }));
  $("bigCard").hidden = false;
  $("bigDirs").replaceChildren(...parse(dirs).map((x) => el("div", { class: "item" }, el("div", { class: "nm", text: x.path }), el("b", { text: human(x.kb) }))));
  const fl = parse(files);
  $("bigList").replaceChildren(...(fl.length ? fl.map((x) => el("div", { class: "item" },
    el("div", { class: "nm" }, x.path.split("/").pop(), el("small", { text: x.path })),
    el("div", { class: "row" }, el("b", { text: human(x.kb) }), el("button", { class: "red", text: "ลบ", onclick: () => run("ลบไฟล์", async () => {
      if (!(await confirmBox(`ลบไฟล์นี้ถาวร?\n${x.path}\n(${human(x.kb)})`))) return false;
      if (!(await auth.guard("delete", x.path + " · " + label(d)))) return false;
      await d.shOk(`rm -f ${q(x.path)}`);
      st.addHistory({ serial: d.serial, model: d.info.model, action: "ลบไฟล์ " + x.path.split("/").pop(), how: "กดเอง", files: 1, freedKb: x.kb });
      await bigFiles(d); await refreshStorage(d); renderHistory();
    }) }))
  )) : [el("div", { class: "item mut", text: "ไม่มีไฟล์เกิน 1 MB" })]));
  $("bigCard").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Auto delete ---------- */
const auto = { ...{ every: 0, pct: 0 }, ...st.load("auto", {}), next: 0, last: null };
function scheduleAuto() {
  auto.next = auto.every ? Date.now() + auto.every * 60000 : 0;
  st.save("auto", { every: auto.every, pct: auto.pct });
  renderAuto();
}
function renderAuto() {
  const t = (ts) => new Date(ts).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  let s = auto.every ? `เปิดอยู่ · ครั้งถัดไป ${t(auto.next)}` : "ปิดอยู่";
  if (auto.last) s += ` · ครั้งล่าสุด ${t(auto.last.time)} ได้คืน ${human(auto.last.kb)}`;
  $("autoStatus").textContent = s;
}
async function autoTick() {
  if (!auto.every || Date.now() < auto.next) return;
  scheduleAuto();
  // devices busy with something else are skipped this round; the rest are cleaned at the same time
  const ds = all().filter((d) => !d.busy);
  if (!ds.length) return;
  ds.forEach((d) => (d.busy = "ลบอัตโนมัติ"));
  renderDevicesSoon();
  let kb = 0;
  try {
    await Promise.all(ds.map(async (d) => {
      try {
        const s = await df(d);
        const pct = s.total ? (s.used / s.total) * 100 : 100;
        if (pct < auto.pct) { log(`ลบอัตโนมัติ: ${label(d)} ใช้ ${Math.round(pct)}% ยังไม่ถึง ${auto.pct}% ข้าม`); return; }
        kb += await cleanup(d, ["success", "trash"], "อัตโนมัติ");
      } catch (e) { log(`ลบอัตโนมัติ ${label(d)} ไม่สำเร็จ: ${e.message}`); }
    }));
    auto.last = { time: Date.now(), kb };
  } finally { ds.forEach((d) => { if (d.busy === "ลบอัตโนมัติ") d.busy = null; }); renderDevicesSoon(); renderAuto(); }
}

/* =====================================================================
   Device info + tools
   ===================================================================== */

async function flashPackages(d) {
  const out = (await d.sh("pm list packages | grep -i flash")).out;
  return out.split("\n").map((l) => l.replace("package:", "").trim()).filter(Boolean);
}

async function loadInfo(d) {
  const g = async (k) => (await d.sh("getprop " + k)).out.trim();
  const i = d.info;
  i.manufacturer = await g("ro.product.manufacturer");
  i.android = await g("ro.build.version.release");
  i.sdk = await g("ro.build.version.sdk");
  // Android 11+ forgets an "Always allow" computer after 7 days without a connection, so a device back from the
  // field asked for Allow again (a locked one stuck at start-up cannot show it). 0 = never forget (Developer options:
  // "Disable adb authorization timeout").
  if ((parseInt(i.sdk, 10) || 0) >= 30) await d.sh("settings put global adb_allowed_connection_time 0").catch(() => {});
  // Factory reset protection (FRP) needs all of: a place to keep the account through a reset (ro.frp.pst),
  // OEM unlocking switched off, Google's own setup wizard (it asks for the account), and a Google account
  i.frp = { pst: await g("ro.frp.pst"), oem: (await g("sys.oem_unlock_allowed")) === "1",
    wizard: /setupwizard/.test((await d.sh("pm list packages com.google.android.setupwizard 2>/dev/null")).out),
    account: await hasGoogle(d).catch(() => false) };
  i.battery = { ...readBatt((await d.sh("dumpsys battery")).out), at: Date.now() };
  const mem = (await d.sh("cat /proc/meminfo")).out;
  const mv = (k) => { const m = mem.match(new RegExp(k + ":\\s*(\\d+)")); return m ? +m[1] : 0; };
  i.ram = { total: mv("MemTotal"), avail: mv("MemAvailable") };
  i.uptime = parseFloat((await d.sh("cat /proc/uptime")).out) || 0; i.bootAt = i.uptime ? Date.now() - i.uptime * 1000 : 0;
  i.boot = readBoot((await d.sh(BOOT_CMD)).out); sayBoot(d);
  // Which app is the home screen? iLauncher (company kiosk) switches USB debugging off when you leave Settings
  const home = hasCap(d, "cmd")
    ? (await d.sh("cmd package resolve-activity --brief -c android.intent.category.HOME -a android.intent.action.MAIN 2>/dev/null | tail -1")).out.trim()
    // Android 6 has no `cmd`: an installed iLauncher/kiosk app is taken as the home screen
    : ((await d.sh("pm list packages 2>/dev/null | grep -iE 'ilauncher|kiosk'")).out.match(/package:([\w.]+)/) || ["", ""])[1] + "/";
  i.home = (home.match(/^([\w.]+)\//) || [])[1] || "";
  i.kiosk = /kiosk/i.test(i.home) || IL.test(i.home);
  // every app that can be the home screen: never switched off by the field lock (no home app = stuck on the logo)
  i.homes = await homeApps(d).catch(() => new Set());
  if (i.home) i.homes.add(i.home);
  // iLauncher on the device, in use or not: once left it is no home app any more, and the way back must still be offered
  i.il = [...(await d.sh(`pm list packages -u 2>/dev/null | ${ilGrep()}`)).out.matchAll(/package:([\w.]+)/g)].map((m) => m[1]).filter((p) => IL.test(p));
  if (i.il.includes(IL_OVER)) {
    i.homes.add(IL_OVER);      // the work lock leaves it alone, like every home app
    const [n, top] = (await d.sh(`${IL_OVER_ASK}; echo @@; dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|ResumedActivity:'`)).out.split("@@");
    i.home = ilHome(i.home, n, ((top || "").match(/([\w.]+)\/[\w.$]+/) || [])[1] || ""); i.kiosk = i.kiosk || IL.test(i.home);
  }
  // with iLauncher on it: is it the manager of the device, and does the company's rule refuse deleting right now?
  if (i.il.length || i.kiosk) {
    const [n, o] = (await d.sh("dumpsys user 2>/dev/null | grep -c no_usb_file_transfer; echo @@; dumpsys device_policy 2>/dev/null | grep -A 5 'Device Owner'")).out.split("@@").map((x) => x.trim());
    if (/^\d+$/.test(n)) i.ban = +n > 0;
    if (o !== undefined) i.ilOwner = IL.test((o.match(/package=([\w.]+)/) || [])[1] || "");
  }
  if (IL.test(i.home)) ilWas(d.serial, i.home);
  await noteFacts(d).catch(() => {});
  i.flash = [];
  for (const p of await flashPackages(d)) {
    const v = (await d.sh(`dumpsys package ${q(p)} | grep -m1 versionName`)).out.split("=")[1];
    i.flash.push({ pkg: p, ver: (v || "").trim() });
  }
  st.updateRegistry(d.serial, {
    model: i.model, manufacturer: i.manufacturer, android: i.android,
    battery: i.battery.level ? `${i.battery.level}% (${i.battery.health})` : "",
    flash: i.flash.map((f) => f.ver || f.pkg).join(", "),
    flashMain: (flashMain(d) || {}).ver || ""
  });
  await readWifiMac(d).catch((e) => log(`Wi-Fi MAC ${label(d)}: อ่านไม่ได้ (${e.message})`));
  renderRegistry();
}

/** a device that was off since this computer last read it, or one that was missing and now has the cable in: say why it was off, in the log
 *  and on top of the page (once per connection; the first look at a device that has been on for long says nothing) */
function sayBoot(d) {
  const i = d.info, all = st.load("bootAt", {}), was = all[d.serial]; if (!i.boot || !i.bootAt) return;
  const fresh = Math.abs((was || 0) - i.bootAt) >= 120000, back = d.via !== "wifi" && !d.bootSaid && (mon.isGone(d.serial) || wifi.shut.has(d.serial) || wifi.lost.has(d.serial));
  if (fresh) st.save("bootAt", { ...all, [d.serial]: Math.round(i.bootAt) });
  if (!(fresh && (was || i.uptime < 3600)) && !back) return;
  auth.me.role !== "local" && i.boot.k !== "none" && i.boot.k !== "unk" && auth.apiPost("/api/mon/pwr", { serial: d.serial, why: { at: Math.round(i.bootAt), r: i.boot.k } }).catch(() => {});      // the shared history
  d.bootSaid = true; log(`${label(d)}: ${bootLine(i)}`); mon.sayOff(d.serial, bootText(i.boot), i.bootAt);
}
const bootLine = (i) => `ดับครั้งล่าสุด: ${bootText(i.boot)} · เปิดกลับมา ${fmtTime(i.bootAt)}`;

/** For the log file, reading only: was a device that came back switched off in between (uptime), and what differs between the devices
 *  that let the page delete files and those that refuse (build, iLauncher version, who manages the device, the file restriction) */
async function noteFacts(d) {
  const i = d.info, [rom, ban, own, ver] = (await d.sh(`getprop ro.build.display.id; echo @@; dumpsys user 2>/dev/null | grep -c no_usb_file_transfer; echo @@; dumpsys device_policy 2>/dev/null | grep -A 5 'Device Owner'; echo @@; ${i.home ? `dumpsys package ${q(i.home)} 2>/dev/null | grep -m1 versionName` : "true"}`)).out.split("@@").map((x) => x.trim());
  if (ver === undefined) return;      // the link broke half way: say nothing instead of something wrong
  note(`${st.nameOf(d.serial) || d.serial.slice(-6)}: เปิดเครื่องมาแล้ว ${Math.floor(i.uptime / 3600)} ชม. ${Math.floor(i.uptime / 60) % 60} นาที · รุ่นระบบ ${rom || "-"} · หน้าหลัก ${i.home || "-"} ${(ver.split("=")[1] || "").trim() || "-"} · ผู้ดูแลเครื่อง ${(own.match(/package=([\w.]+)/) || [])[1] || "ไม่มี"} · ข้อห้ามแตะไฟล์ ${/^\d+$/.test(ban) ? (+ban ? "มี" : "ไม่มี") : "อ่านไม่ได้"}`
    + (i.boot ? ` · ${bootLine(i)} [${i.boot.raw}]${i.boot.hist.length ? " · เปิดเครื่องครั้งก่อนๆ " + i.boot.hist.map((h) => isoTime(h.at).slice(5, 16) + " " + h.why).join(", ") : ""}` : ""));
  const sets = readSets((await d.sh(SET_ASK)).out);
  if (Object.keys(sets).length) setsOf.set(d.serial, sets);
}

/* ---------- Wi-Fi MAC: kept in the device register so IT can find a lost device in the Wi-Fi system ---------- */
// "02:00:00:00:00:00" is what Android shows when it hides the number; a locally administered address (2nd bit of the
// first byte set) is a random one Android made up, never the device's own
const macOf = (t) => { const m = String(t || "").match(/([0-9a-f]{2}(?::[0-9a-f]{2}){5})/i); return m ? m[1].toUpperCase() : ""; };
const macBad = (m) => !m || m === "02:00:00:00:00:00" || m === "00:00:00:00:00:00";
const macRandom = (m) => (parseInt(m.slice(0, 2), 16) & 2) === 2;
function parseMacs(own, factory, info) {
  const used = macOf((String(info || "").match(/\bMAC:\s*([0-9a-f:]{17})/i) || [])[1]);
  const fac = macOf(factory), sys = macOf(own);
  const real = [fac, sys].find((m) => !macBad(m) && !macRandom(m)) || "";
  return { real, used: macBad(used) ? "" : used };
}
async function readWifiMac(d, quick) {      // quick: only what is there at once, not the long Wi-Fi report
  // read only: the interface address, Android's own record of the factory number, and the Wi-Fi it is on now
  const own = (await d.sh("cat /sys/class/net/wlan0/address 2>/dev/null; ip link show wlan0 2>/dev/null | grep -m1 ether")).out;
  // before Android 9 no address is made up: the interface has the real one, and looking for "factory" means waiting for the whole report
  const plain = caps(d).sdk > 0 && caps(d).sdk < 28 && !macBad(macOf(own));
  const factory = quick || plain ? "" : (await d.sh("dumpsys wifi 2>/dev/null | grep -i -m1 'factory.\\?mac'")).out;
  const info = quick ? "" : (await d.sh(adb.WIFI_INFO)).out;
  const { real, used } = parseMacs(own, factory, info);
  // the raw text goes in the log, so a model that answers differently can be checked against IT's Wi-Fi system
  log(`Wi-Fi MAC ${label(d)} · จริง: ${real || "อ่านไม่ได้"} · ใช้ต่อ Wi-Fi: ${used || "ยังไม่ได้ต่อ / อ่านไม่ได้"}` +
    ` · ค่าดิบ: [${own.trim().replace(/\s+/g, " ").slice(0, 80)}] [${factory.trim().slice(0, 80)}] [${(macOf(info) && (info.match(/MAC:\s*\S+/) || [""])[0]) || "-"}]`);
  const reg = st.registry()[d.serial] || {}, now = Date.now(), upd = { macTried: now };
  if (real) upd.wifiMac = real;
  if (used) {
    upd.wifiMacUsed = used;
    if (reg.wifiMacUsed && reg.wifiMacUsed !== used) upd.macHist = [{ mac: reg.wifiMacUsed, until: now }, ...(reg.macHist || [])].slice(0, 10);
  }
  if (real || used) upd.macSeenAt = now;
  st.updateRegistry(d.serial, upd);
  ssidSeen(d.serial, ssidOf(info));
}

function frpText(f) {
  if (!f) return "-";
  const why = [];
  if (!f.pst) why.push("เครื่องไม่มีที่เก็บบัญชีข้ามการรีเซ็ต (ผู้ผลิตไม่ได้ใส่ระบบนี้)");
  if (!f.wizard) why.push("ไม่มีหน้าตั้งค่าเครื่องของ Google (ตัวที่ถามอีเมล)");
  if (f.oem) why.push("เปิด OEM unlocking อยู่ ให้ปิดใน Developer options");
  if (!f.account) why.push("ยังไม่มีบัญชี Google ในเครื่อง");
  return why.length ? "✘ ไม่ทำงาน: " + why.join(" · ") : "✔ ทำงาน: รีเซ็ตจากปุ่มแล้วจะถามบัญชี Google";
}
function renderInfo(d) {
  renderDevCard(devices.get(selected));
  const g = $("infoGrid");
  if (!d || !d.info.battery || !d.info.flash) {      // the app list is read last: until then the details are not complete
    g.replaceChildren(el("div", { class: "mut", text: d ? "กด อัปเดต เพื่ออ่านข้อมูล" : "-" })); return; }
  const i = d.info, b = i.battery;
  const up = Math.floor(i.uptime / 3600);
  const items = [
    ["รุ่น", `${i.manufacturer} ${i.model}`], ["รหัสเครื่อง", d.serial],
    ["Android", `${i.android} (SDK ${i.sdk})`], ["แบตเตอรี่", `${b.level}% · ${b.status}`],
    ["สุขภาพแบต", b.health + (b.temp ? ` · ${b.temp}°C` : "")], ["RAM ว่าง", `${human(i.ram.avail)} จาก ${human(i.ram.total)}`],
    ["เปิดเครื่องมาแล้ว", up >= 24 ? `${Math.floor(up / 24)} วัน ${up % 24} ชม.` : `${up} ชม.`],
    ...(i.boot ? [["ดับครั้งล่าสุด", bootText(i.boot)]] : []),
    ["แอป Flash", i.flash.length ? i.flash.map((f) => `${f.pkg} ${f.ver}`).join("\n") : "ไม่พบ"],
    ["กันรีเซ็ต (FRP)", frpText(i.frp)]
  ];
  g.replaceChildren(...items.map(([k, v]) => el("div", { class: "stat" }, el("span", { class: "mut", text: k }), el("b", { text: v, style: "white-space:pre-line;overflow-wrap:anywhere" }))));
}

/* =====================================================================
   Apps: list, uninstall, restore, banned list
   ===================================================================== */
const pkgList = (out) => out.split("\n").map((l) => l.replace("package:", "").trim()).filter(Boolean);

async function loadApps(d) {
  busyMsg("กำลังโหลดรายชื่อแอป ...");
  const user = pkgList((await d.sh("pm list packages -3")).out);
  const sys = pkgList((await d.sh("pm list packages -s")).out);
  const sysAll = pkgList((await d.sh("pm list packages -s -u")).out);
  // hidden by the lock on Android 6: not in the lists above, but still ours to show and to bring back
  if (byHide(d)) for (const p of d.info.locked || []) if (!user.includes(p) && !sys.includes(p)) (sysAll.includes(p) ? sys : user).push(p);
  const ver = {};
  (await d.sh(`for p in $(pm list packages -3 | cut -d: -f2); do echo "$p|$(dumpsys package $p | grep -m1 versionName | cut -d= -f2)"; done`)).out
    .split("\n").forEach((l) => { const [p, v] = l.split("|"); if (p) ver[p.trim()] = (v || "").trim(); });
  // Apps the company device-management system controls: never offer to remove them
  const pol = (await d.sh("dumpsys device_policy 2>/dev/null")).out;
  const prot = new Set([...pol.matchAll(/ComponentInfo\{([\w.]+)\//g)].map((m) => m[1]));
  for (const m of pol.matchAll(/package=([\w.]+)/g)) prot.add(m[1]);
  const isProt = (p) => prot.has(p) || /flash/i.test(p) || CRITICAL.includes(p);
  const sysSet = new Set(sys);
  // apps that have an icon on the home screen (Gmail, Chrome, Flash Kit...) are what people look for: list them first
  const icons = await launcherApps(d, user);
  // keyboard apps (any input method) are never switched off by the lock: without one nothing can be typed
  // (voice typing lives inside the Google app: that does not make the Google app a keyboard to keep)
  d.info.imePkgs = new Set((await d.sh("ime list -a -s 2>/dev/null")).out.split("\n").map((l) => l.trim()).filter((l) => l.includes("/") && !IME_VOICE.test(l)).map((l) => l.split("/")[0]));
  d.info.apps = {
    list: [...user.map((p) => ({ pkg: p, sys: false })), ...sys.map((p) => ({ pkg: p, sys: true }))]
      .map((a) => ({ ...a, name: appName(a.pkg), ver: ver[a.pkg] || "", prot: isProt(a.pkg), icon: icons.has(a.pkg) }))
      .sort((a, b) => (b.icon - a.icon) || (a.sys - b.sys) || (a.name || a.pkg).localeCompare(b.name || b.pkg)),
    hidden: sysAll.filter((p) => !sysSet.has(p)),
    at: Date.now()
  };
  d.info.bannedFound = bannedIn(d);
}

/*
 * Apps with a home-screen icon. Android 7+: `cmd package query-activities`. Android 6 has no `cmd` (nor awk), so the
 * resolver table is read instead: component lines followed by their categories, which are only printed with -f.
 * If both come back empty, every user app plus Settings and the known Google apps count as having an icon.
 */
async function resolverApps(d, cat) {
  const out = (await d.sh(`dumpsys package -f r 2>/dev/null | grep -E 'Resolver Table:| filter |category.${cat}"'`)).out, s = new Set();
  let act = false, c = "";
  for (const l of out.split("\n")) {
    if (/Resolver Table:/.test(l)) { act = /^\s*Activity /.test(l); c = ""; }
    else if (!act) continue;
    else if (/ filter /.test(l)) c = (/\s([a-zA-Z][\w.]*)\/[\w.$]+ filter /.exec(l) || [])[1] || "";
    else if (c) s.add(c);
  }
  return s;
}
async function homeApps(d) {
  const pk = (txt) => new Set([...txt.matchAll(/([a-zA-Z][\w.]*)\/[\w.$]+/g)].map((m) => m[1]));
  let s = new Set();
  if (hasCap(d, "cmd")) s = pk((await d.sh("cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null")).out);
  return s.size ? s : resolverApps(d, "HOME");
}
async function launcherApps(d, user) {
  const pk = (txt) => new Set([...txt.matchAll(/([a-zA-Z][\w.]*)\/[\w.$]+/g)].map((m) => m[1]));
  if (hasCap(d, "cmd")) {
    const s = pk((await d.sh("cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER 2>/dev/null")).out);
    if (s.size) return s;
  }
  const s = await resolverApps(d, "LAUNCHER");
  if (s.size) {
    // now every icon counts, so what can be the home screen must be known too; and what the maker switched off is not ours to lock (and later "bring back")
    if (!d.info.homes || !d.info.homes.size) d.info.homes = await homeApps(d);
    for (const p of pkgList((await d.sh("pm list packages -d")).out)) s.delete(p);
    return s;
  }
  return new Set([...user, SETTINGS_PKG, ...Object.keys(APP_NAMES)]);
}

function bannedIn(d) {
  const b = new Set(st.banned());
  return d.info.apps ? d.info.apps.list.filter((a) => b.has(a.pkg)).map((a) => a.pkg) : [];
}
async function checkBanned(d) {
  const installed = new Set(pkgList((await d.sh("pm list packages")).out));
  d.info.bannedFound = st.banned().filter((p) => installed.has(p));
  if (d.info.bannedFound.length) log(`⚠️ ${label(d)} มีแอปต้องห้าม ${d.info.bannedFound.length} แอป: ${d.info.bannedFound.map((p) => appName(p) || p).join(", ")}`);
  await readLockState(d).catch(() => {});
}

/* =====================================================================
   Field lock ("โหมดออกงาน"): switch off every app with a home-screen icon except Flash Kit and the scanner.
   Apps are disabled (pm disable-user), not removed: unlocking brings them back with their data.
   ===================================================================== */
// never switched off: Flash Kit, scanning, the home screen, keyboard and the services Flash Kit relies on
const FORCE_KEEP = /captiveportal|flash|scan|barcode|wedge|inputmethod|keyboard|launcher|home|provision|setupwizard|\.gms$|webview|packageinstaller|permissioncontroller|systemui/i;
// kept by default (Flash Kit may open the camera; calls), can be ticked off
const DEFAULT_KEEP = /dialer|telecom|\.phone$|camera/i;
const SETTINGS_PKG = "com.android.settings";
/*
 * Android 6 (95W) gives the cable no right to switch an app off ("Permission Denial: attempt to change component state"; the right came with
 * Android 7), but the right to hide one, which Android 7 took away again. Hidden = gone from the home screen and cannot be opened; the app and
 * its data stay, also through a restart, until it is unhidden. (AOSP 6.0.1: packages/Shell/AndroidManifest.xml, Pm.java runSetHiddenSetting)
 */
const byHide = (d) => caps(d).sdk > 0 && caps(d).sdk < 24;
/** switch one app off for the lock: "" = done, otherwise what the device said */
async function appOff(d, p) {
  const r = await d.sh(byHide(d) ? `pm hide --user 0 ${q(p)}` : `pm disable-user --user 0 ${q(p)}`), t = r.out + r.err;
  return (byHide(d) ? /hidden state: true/i : /disabled/i).test(t) ? "" : pmSaid(t) || "ไม่บอกเหตุผล";
}
const appOnCmd = (d, p) => (byHide(d) ? `pm unhide --user 0 ${q(p)}` : `pm enable ${q(p)}`);
const pmSaid = (t) => { const l = t.trim().split("\n"); return (l.find((x) => /state|exception|denied|error/i.test(x)) || l[0]).trim().slice(0, 200); };
/** the apps that are off now. Hidden ones are missing from the normal list and only show up with -u (as do apps removed for the user) */
async function appsOff(d) {
  if (!byHide(d)) return new Set(pkgList((await d.sh("pm list packages -d")).out));
  const here = new Set(pkgList((await d.sh("pm list packages")).out));
  return new Set(here.size ? pkgList((await d.sh("pm list packages -u")).out).filter((p) => !here.has(p)) : []);
}
const lockCfg = () => st.load("fieldLock", { keep: null, settings: false });
/*
 * How the lock treats Settings (fieldLock.settingsMode; an older "settings: true" means "disable"):
 *   off      Settings stays as it is
 *   suspend  Settings is paused (pm suspend, Android 9+): the icon stays grey, opening it only says it is not available,
 *            the phone starts normally, and Wi-Fi is still switched / picked from the notification shade (Android 12+
 *            lists networks there; older ones only switch it). Only the web can unpause it.
 *   disable  Settings is switched off: the icon goes, and a restarted phone stays on the start-up screen until the web
 *            unlocks it (Android needs Settings to finish starting).
 * Over ADB Android refuses switching off single Settings screens or hiding its icon (pm hide), so these are the choices.
 */
// Settings is closed on every device the options say, iLauncher or not (owner's decision 2026-12-11): the switch
// iLauncher > Device Permission Management > Disable USB Debugging must be off first. The hub-key rule still applies.
const settingsMode = (cfg = lockCfg()) => cfg.settingsMode || (cfg.settings ? "disable" : "off");
const SUSPEND_FILE = "/data/local/tmp/idata-tools-settings-suspended";
function lockPlan(d) {
  const a = d.info.apps;
  if (!a) return null;
  const cfg = lockCfg();
  return a.list.filter((x) => x.icon || (d.info.locked || []).includes(x.pkg)).map((x) => {
    const isSettings = x.pkg === SETTINGS_PKG;
    const forced = !isSettings && (x.prot || CRITICAL.includes(x.pkg) || x.pkg === d.info.home || (d.info.homes && d.info.homes.has(x.pkg)) || FORCE_KEEP.test(x.pkg));
    let keep;
    if (forced) keep = true;
    else if (isSettings) keep = settingsMode(cfg) !== "disable" || byHide(d);
    else keep = cfg.keep ? cfg.keep.includes(x.pkg) : DEFAULT_KEEP.test(x.pkg);
    return { pkg: x.pkg, name: x.name || x.pkg, forced, isSettings, block: !keep };
  });
}
const lockedKey = (d) => "locked:" + d.serial;
// The list of apps switched off is kept on the device too, so any computer or phone can unlock it on the spot
const LOCK_FILE = "/data/local/tmp/idata-tools-locked.txt";
async function deviceLockList(d) { return pkgList((await d.sh(`cat ${LOCK_FILE} 2>/dev/null`)).out); }
async function saveDeviceLockList(d, list) {
  await d.sh(list.length ? `printf '%s\\n' ${list.map(q).join(" ")} > ${LOCK_FILE}` : `rm -f ${LOCK_FILE}`);
}
/*
 * "ปิด Settings" switches the whole Settings app off. Closing it screen by screen (to keep the start-up screen) does not
 * work on real devices: Android refuses component changes from ADB ("Shell cannot change component state"), so a
 * CT48 locked that way still opened Settings. An older version of the page tried it, and an even older experiment
 * kept the Wi-Fi screens: their leftover list (SETTINGS_FILE) is still switched back on when unlocking.
 */
const SETTINGS_FILE = "/data/local/tmp/idata-tools-settings.txt";
async function unlockSettingsScreens(d) {
  const r = await d.sh(`[ -f ${SETTINGS_FILE} ] || { echo 0; exit 0; }; n=0; while read c; do pm enable --user 0 "$c" >/dev/null 2>&1; n=$((n+1)); done < ${SETTINGS_FILE}; rm -f ${SETTINGS_FILE}; echo $n`);
  return parseInt(r.out.trim().split(/\s+/).pop(), 10) || 0;
}
/*
 * Safety net: a locked device whose home-screen app was switched off shows only the wallpaper and the
 * ◁ ⌂ ☰ bar (an older version could do that). On connect, any app this page switched off that can be the
 * home screen is switched back on at once.
 */
async function repairHome(d) {
  const mine = [...new Set([...st.load(lockedKey(d), []), ...(await deviceLockList(d))])];
  if (!mine.length) return;
  const r = await d.sh(`for p in ${mine.map(q).join(" ")}; do dumpsys package "$p" 2>/dev/null | grep -q 'android.intent.category.HOME' && echo "$p"; done`);
  const homes = pkgList(r.out.split("\n").map((p) => "package:" + p.trim()).join("\n"));
  if (!homes.length) return;
  for (const p of homes) await d.sh(appOnCmd(d, p));
  const left = mine.filter((p) => !homes.includes(p));
  st.save(lockedKey(d), left); await saveDeviceLockList(d, left);
  await d.sh("input keyevent 3");
  log(`⚠️ ${label(d)}: แอปหน้าหลักถูกปิดอยู่ (${homes.join(", ")}) เปิดคืนให้แล้ว หน้าหลักควรกลับมา · ล็อกออกงานส่วนอื่นยังอยู่`);
  showHelp("HOME_FIXED", label(d), true);
}
/*
 * Device stuck on the start-up logo (a CT48 did this): Android finishes starting through a screen inside Settings
 * (FallbackHome). With Settings, or only that screen, switched off it never finishes: the logo stays, storage reads
 * 0 KB, Wi-Fi and the home button do nothing. On connect the page only looks and says so in the log (the owner chose
 * no automatic fix); the button "🛠 ซ่อมเครื่องค้างโลโก้" in the lock card does the fix.
 */
async function checkBoot(d) {
  const booted = (await d.sh("getprop sys.boot_completed")).out.trim() === "1";
  const home = hasCap(d, "cmd") ? (await d.sh("cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>&1")).out : "";
  const focus = ((await d.sh("dumpsys window 2>/dev/null | grep -m1 mCurrentFocus")).out.match(/\{[^}]*\s([\w.$]+\/[\w.$]+)\}/) || [])[1] || "-";
  log(`${label(d)}: เปิดเครื่อง${booted ? "เสร็จ" : "ยังไม่เสร็จ"} · บนจอ: ${focus} · หน้าหลัก: ${home.trim().split("\n").pop().slice(0, 100) || "-"}`);
  // "Allow USB debugging?" is open although we are already in: some other computer is calling with a key of its own. Say which one
  if (/UsbDebuggingActivity/.test(focus)) {
    const who = await adb.portPeers(d).catch(() => []);
    log(`⚠️ ${label(d)}: จอมีหน้าต่างถาม Allow ค้าง = มีคอมที่ใช้กุญแจอื่นกำลังต่อเข้ามา · คอมที่ต่ออยู่ตอนนี้: ${who.join(", ") || "ไม่เห็น"} · กดยกเลิกที่เครื่อง`);
  }
  // the start-up screen inside Settings only exists from Android 7 (and needs `cmd` to read): older phones are left alone
  if (booted || !hasCap(d, "cmd") || (caps(d).sdk || 0) < 24) return;
  const off = /^package:com\.android\.settings$/m.test((await d.sh("pm list packages -d")).out);
  const noHome = !/\//.test(home) || /No activity found/i.test(home);
  if (off || noHome || focus === "-") log(`⚠️ ${label(d)}: เครื่องอาจค้างหน้าโลโก้${off ? " (Settings ถูกปิด)" : noHome ? " (หาหน้าเริ่มเครื่องไม่เจอ)" : ""} · ถ้าจอค้างโลโก้นานเกิน 3 นาที กด 🛠 ซ่อมเครื่องค้างโลโก้ (แท็บ เครื่อง > การ์ดล็อก)`);
}
/** Switch Settings back on every way, every Settings screen, and any switched-off home app; the caller restarts */
async function fixBootDevice(d) {
  // switched off, paused, removed for the user (pm uninstall --user 0), hidden, or only FallbackHome switched off
  const fix = await d.sh(`pm enable ${SETTINGS_PKG}; pm unsuspend --user 0 ${SETTINGS_PKG}; cmd package install-existing ${SETTINGS_PKG}; pm unhide ${SETTINGS_PKG}; pm enable ${SETTINGS_PKG}/.FallbackHome; rm -f ${SUSPEND_FILE}`);
  log(`${label(d)}: คืน Settings: ${(fix.out + fix.err).replace(/\s+/g, " ").trim().slice(0, 200)}`);
  // an older version of this page switched Settings off screen by screen (components), and its list can be lost
  const comps = await d.sh(`dumpsys package ${SETTINGS_PKG} | awk '/disabledComponents:/{f=1;next} f && /^ +[A-Za-z0-9_.$]+$/{print $1;next} {f=0}' | sort -u`);
  const cl = comps.out.split("\n").map((x) => x.trim()).filter((x) => /^[\w.$]+$/.test(x));
  for (const c of cl) await d.sh(`pm enable --user 0 ${q(SETTINGS_PKG + "/" + c)}`);
  const homesOff = await d.sh(`for p in $(pm list packages -d | cut -d: -f2); do dumpsys package "$p" 2>/dev/null | grep -q 'android.intent.category.HOME' && pm enable "$p" >/dev/null 2>&1 && echo "$p"; done`);
  log(`${label(d)}: เปิดหน้าใน Settings คืน ${cl.length} หน้า${cl.length ? " (" + cl.slice(0, 6).map((c) => c.split(".").pop()).join(", ") + (cl.length > 6 ? " …" : "") + ")" : ""} · แอปหน้าหลักที่เปิดคืน: ${homesOff.out.trim().replace(/\s+/g, ", ") || "-"}`);
  const left = [...new Set([...st.load(lockedKey(d), []), ...(await deviceLockList(d))])].filter((p) => p !== SETTINGS_PKG);
  st.save(lockedKey(d), left); await saveDeviceLockList(d, left);
  d.info.settingsSuspended = false;
}
async function bootFix() {
  const ts = targets();
  if (!(await confirmBox(`ซ่อมเครื่องค้างโลโก้ ${devWord(ts)}?\n• เปิด Settings และหน้าที่ Android ใช้ตอนเปิดเครื่องคืน (รวมหน้าใน Settings ที่ถูกปิดไว้)\n• แล้วรีสตาร์ต · ไม่ลบข้อมูล · แอปอื่นยังล็อกอยู่ (Settings ไม่ถูกปิดแล้ว)`))) return false;
  if (!(await auth.guard("unlock", ts.map(label).join(", ")))) return false;
  await Promise.all(ts.map(async (d) => {
    await fixBootDevice(d);
    st.addHistory({ serial: d.serial, model: d.info.model, action: "ซ่อมเครื่องค้างโลโก้", how: "กดเอง", files: 0, freedKb: 0 });
    await rebootNow(d);
  }));
  renderHistory(); renderToday();
  log("ซ่อมแล้วสั่งรีสตาร์ต รอเครื่องเปิดเสร็จ (1-2 นาที) เว็บจะเชื่อมต่อให้เอง");
}
async function readLockState(d) {
  await repairHome(d).catch(() => {});
  d.info.settingsSuspended = (await d.sh(`[ -f ${SUSPEND_FILE} ] && echo yes`)).out.includes("yes");
  d.info.settingsLocked = (parseInt((await d.sh(`[ -f ${SETTINGS_FILE} ] && sort -u ${SETTINGS_FILE} | wc -l || echo 0`)).out.trim(), 10) || 0) + (d.info.settingsSuspended ? 1 : 0);
  const mine = [...new Set([...st.load(lockedKey(d), []), ...(await deviceLockList(d))])];
  if (mine.length) {
    const disabled = await appsOff(d);
    d.info.locked = mine.filter((p) => disabled.has(p));
    st.save(lockedKey(d), d.info.locked);
  } else d.info.locked = [];
  // Locked last time this computer saw it, nothing locked now (and no lock list left on the device): likely a reset
  const reg = st.registry()[d.serial] || {};
  if (reg.fieldLock === "ล็อก" && !d.info.locked.length && !d.info.settingsLocked) {
    const noFlash = d.info.flash && !d.info.flash.length;
    d.info.resetSuspect = true;
    st.updateRegistry(d.serial, { fieldLock: "หลุดล็อก (อาจรีเซ็ต)" });
    log(`⚠️ ${label(d)}: เคยล็อกออกงานไว้ ตอนนี้ไม่ล็อกแล้ว${noFlash ? " และไม่มี Flash Kit" : ""} อาจถูกรีเซ็ตเครื่อง`);
    showHelp("LOCK_LOST", label(d) + (noFlash ? " · Flash Kit หายด้วย (น่าจะรีเซ็ต)" : ""));
  }
}
// force: { mode: "suspend" | "disable" } = Settings handled that way whatever the lock options say
async function lockDevice(d, force) {
  if (d.via === "wifi" && !cabled(d.serial)) { await loadCloudDevs(); if (!cabled(d.serial)) throw new Error(label(d) + ": " + NO_CABLE); }
  if (!d.info.apps) await loadApps(d);
  const full = lockPlan(d);
  let plan = full.filter((x) => x.block && !(force && x.isSettings));
  let mode = force ? force.mode : settingsMode();
  if (force && mode === "disable") plan.push(full.find((x) => x.isSettings) || { pkg: SETTINGS_PKG, name: "Settings", isSettings: true, block: true });
  // hiding Settings on Android 6 was never tried on a real device: left open there until it was (a K3S got stuck over Settings before)
  if (byHide(d) && mode !== "off") { plan = plan.filter((x) => !x.isSettings); mode = "off"; log(`${label(d)}: Android รุ่นเก่า ล็อกเฉพาะแอป ไม่แตะ Settings`); }
  // Settings closed means only the web can open it again (to switch USB debugging back on, or to start a phone that
  // was switched off). Only allowed when the device took a key kept on the server: otherwise just the one browser
  // holding its key could ever unlock it (a K3S had to be reset).
  if (mode !== "off" && auth.me.role !== "local" && d.hubKey !== true && !(force && force.noKeyOk)) {
    plan = plan.filter((x) => !x.isSettings); mode = "off";
    log(`⚠️ ${label(d)}: ไม่ปิด Settings ให้ เพราะเครื่องนี้ยังไม่ได้อนุญาตกุญแจของฮับ (ถ้าเครื่องดับหรือ USB หลุดระหว่างล็อก จะปลดได้แค่จากเบราว์เซอร์ที่กด Allow ไว้) · แก้: ที่คอมที่เครื่องนี้ต่อได้ กด แชร์กุญแจ ADB (ตั้งค่า > บัญชีของฉัน) แล้วถอด-เสียบใหม่ หรือกด Allow กับเว็บนี้ใหม่ แล้วกดล็อกอีกครั้ง · ดูสถานะได้ที่ ประวัติ > ทะเบียนเครื่อง`);
  }
  const done = [], fails = []; let why = "";
  setStatus(d, { title: "กำลังล็อก", big: "0/" + plan.length, ring: 0 });
  const was = [...new Set([...st.load(lockedKey(d), []), ...(await deviceLockList(d))])];
  // hidden apps can only be told from the company's own hidden ones by our lists: written down first, in case the cable comes out half way
  if (byHide(d)) { const l = [...new Set([...was, ...plan.map((x) => x.pkg)])]; st.save(lockedKey(d), l); await saveDeviceLockList(d, l); }
  for (const [i, x] of plan.entries()) {
    const no = await appOff(d, x.pkg);
    if (!no) done.push(x.pkg); else { fails.push(x.name); why = why || no; }
    setStatus(d, { title: "กำลังล็อก", big: `${i + 1}/${plan.length}`, ring: ((i + 1) / plan.length) * 100 });
  }
  const all = [...new Set([...was, ...done])];
  st.save(lockedKey(d), all); d.info.locked = all;
  await saveDeviceLockList(d, all);
  if (mode === "suspend") await suspendSettings(d);
  if (all.length || d.info.settingsSuspended) { st.updateRegistry(d.serial, { fieldLock: "ล็อก", fieldLockAt: Date.now() }); d.info.resetSuspect = false; }
  await loadApps(d);
  // not one app switched off is not "locked", whatever else went well (95W, 2026-12-25: a green "locked" with 0 apps)
  const none = !done.length && !d.info.settingsSuspended; if (!none) cards.tell(d.serial, "lock");
  setStatus(d, none ? { title: "ล็อกไม่ได้", big: "0", unit: fails.length ? "เครื่องไม่ยอม · ดู Log" : "ไม่เจอแอปให้ปิด", ring: 100, err: true, done: true } : { title: "ล็อกออกงานแล้ว", big: String(done.length), unit: "แอปถูกปิด", ring: 100, done: true });
  log(`${none ? "⚠️ " : ""}${label(d)}: โหมดออกงาน ปิด ${done.length} แอป${fails.length ? " (ปิดไม่ได้: " + fails.join(", ") + " · เครื่องบอกว่า: " + (why || "-") + ")" : ""}`);
  return fails;
}
/** pm suspend Settings (Android 9+): grey icon, the phone still starts. Returns true when paused */
async function suspendSettings(d) {
  if ((parseInt(d.info.sdk, 10) || caps(d).sdk || 0) < 28) { log(`${label(d)}: พัก Settings ใช้ได้กับ Android 9 ขึ้นไป เครื่องนี้ไม่ได้พัก Settings`); return false; }
  const r = await d.sh(`pm suspend --user 0 ${SETTINGS_PKG} 2>&1`);
  if (!/suspended state: true/i.test(r.out + r.err)) { log(`${label(d)}: เครื่องนี้ไม่ยอมให้พัก Settings: ${(r.out + r.err).trim().slice(0, 120)}`); return false; }
  await d.sh(`touch ${SUSPEND_FILE}`);
  if (!d.info.settingsSuspended) d.info.settingsLocked = (d.info.settingsLocked || 0) + 1;
  d.info.settingsSuspended = true;
  log(`${label(d)}: พัก Settings แล้ว (ไอคอนเป็นสีเทา กดแล้วเข้าไม่ได้ · เปิด/ปิด Wi-Fi จากแถบแจ้งเตือนได้)`);
  return true;
}
// Settings may only be closed / paused on a device that took the hub's key (or this page runs without the login system)
function hubKeyOk(d) {
  if (auth.me.role === "local" || d.hubKey === true) return true;
  log(`⚠️ ${label(d)}: ไม่แตะ Settings เพราะเครื่องนี้ยังไม่ได้อนุญาตกุญแจของฮับ · แก้: กด แชร์กุญแจ ADB (ตั้งค่า > บัญชีของฉัน) ที่คอมที่เครื่องนี้ต่อได้ แล้วถอด-เสียบใหม่ หรือกด Allow กับเว็บนี้ใหม่`);
  return false;
}

/*
 * Shortcuts in the lock card (docs/ideas/unlock-reboot.md). Safety rule from the K3S lesson: whatever restarts the
 * device unlocks it first, so it never stops on the start-up screen with Settings off.
 *   unlockReboot   unlock everything, then restart (no lock again)
 *   suspendOnly    pause Settings only (other apps untouched), with or without a restart: to see if a paused phone starts
 *   relockReboot   remember the lock → unlock → restart → wait up to 3 min for the device to come back → lock the same
 *                  apps and Settings mode again. Not back in time, or the job stopped: nothing is locked again.
 */
const RELOCK_WAIT = 180000;
const devWord = (ts) => (ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0]));
function rebootNow(d) { d.rebooting = true; return d.reboot().catch(() => {}); }
async function unlockReboot() {
  const ts = targets();
  if (!(await confirmBox(`ปลดล็อก + รีสตาร์ต ${devWord(ts)}?\n• ปลดล็อกทุกอย่าง (แอปที่ปิด + Settings)\n• แล้วรีสตาร์ตทันที · เครื่องกลับมาใช้งานปกติ ไม่ล็อก`))) return false;
  if (!(await auth.guard("unlock", ts.map(label).join(", ")))) return false;
  await Promise.all(ts.map(async (d) => {
    await unlockDevice(d);
    st.addHistory({ serial: d.serial, model: d.info.model, action: "ปลดล็อก + รีสตาร์ต", how: "กดเอง", files: 0, freedKb: 0 });
    await rebootNow(d);
  }));
  renderHistory(); renderToday();
  log("ปลดล็อกแล้วสั่งรีสตาร์ต รอเครื่องเปิดเสร็จ (1-2 นาที) เว็บจะเชื่อมต่อให้เอง");
}
async function suspendOnly(reboot) {
  const ts = targets();
  if (!(await confirmBox(`พัก Settings อย่างเดียว ${devWord(ts)}${reboot ? " แล้วรีสตาร์ต" : ""}?\n• Settings ไอคอนเป็นสีเทา กดแล้วเข้าไม่ได้ (Android 9 ขึ้นไป)\n• ไม่ปิดแอปอื่น${reboot ? "\n• รีสตาร์ตทันที ดูว่าเครื่องเปิดติดไหม" : ""}\n\nถ้าเครื่องเปิดไม่ติดหรือค้าง: เสียบสาย แล้วกด ปลดล็อก (หรือ ปลดล็อก + รีสตาร์ต)`))) return false;
  await Promise.all(ts.map(async (d) => {
    if (!hubKeyOk(d)) return;
    if (!(await suspendSettings(d))) return;
    st.updateRegistry(d.serial, { fieldLock: "ล็อก", fieldLockAt: Date.now() });
    st.addHistory({ serial: d.serial, model: d.info.model, action: "พัก Settings อย่างเดียว" + (reboot ? " + รีสตาร์ต" : ""), how: "กดเอง", files: 0, freedKb: 0 });
    setStatus(d, { title: "พัก Settings แล้ว", big: "⏸", done: true });
    if (reboot) await rebootNow(d);
  }));
  renderAll(); renderHistory(); renderToday();
  if (reboot) log("สั่งรีสตาร์ตแล้ว ดูที่เครื่องว่าเปิดติดไหม · ถ้าค้าง: เสียบสายกด ปลดล็อก");
}
async function relockReboot(job) {
  const ts = targets();
  for (const d of ts) await readLockState(d).catch(() => {});
  const snap = new Map(ts.map((d) => [d.serial, {
    apps: (d.info.locked || []).filter((p) => p !== SETTINGS_PKG),
    off: (d.info.locked || []).includes(SETTINGS_PKG),
    sus: !!d.info.settingsSuspended
  }]));
  const none = ts.filter((d) => { const x = snap.get(d.serial); return !x.apps.length && !x.off && !x.sus; });
  const offN = ts.filter((d) => snap.get(d.serial).off);
  if (!(await confirmBox(`รีสตาร์ต แล้วล็อกกลับ ${devWord(ts)}?\n① ปลดล็อก ② รีสตาร์ต ③ รอเครื่องกลับมา (ไม่เกิน 3 นาที) ④ ล็อกกลับเหมือนเดิม` +
    (none.length ? `\n\nไม่ได้ล็อกอยู่ (รีสตาร์ตอย่างเดียว): ${none.map(label).join(", ")}` : "") +
    (offN.length ? `\n\n⚠️ ${offN.map(label).join(", ")} ล็อกแบบ ปิด Settings ทั้งหมด: จะล็อกกลับแบบเดิม ถ้ารีสตาร์ตครั้งหน้าจะค้างหน้าเปิดเครื่องอีก (ใช้โหมด พัก จะไม่ค้าง)` : "") +
    "\n\nถ้าเครื่องไม่กลับมาใน 3 นาที หรือกดหยุด: ไม่ล็อกกลับ (เครื่องอยู่สถานะปลดล็อก ปลอดภัย) ต้องกดล็อกเองอีกครั้ง"))) return false;
  if (!(await auth.guard("unlock", ts.map(label).join(", ")))) return false;
  const res = await Promise.all(ts.map(async (d) => {
    const x = snap.get(d.serial), serial = d.serial, name = label(d);
    setStatus(d, { title: "① ปลดล็อก", big: "1/4", ring: 10 });
    await unlockDevice(d);
    setStatus(d, { title: "② รีสตาร์ต", big: "2/4", ring: 30 });
    await rebootNow(d);
    log(`${name}: ③ รอเครื่องกลับมา (ไม่เกิน 3 นาที · ถ้าเครื่องถามปลดล็อกหน้าจอ ให้ปลดล็อกที่เครื่อง)`);
    const until = Date.now() + RELOCK_WAIT;
    let d2 = null;
    while (Date.now() < until && !job.stopped) {
      const n = devices.get(serial);
      if (n && n !== d && !n.closed && (await n.sh("getprop sys.boot_completed").catch(() => ({ out: "" }))).out.trim() === "1") { d2 = n; break; }
      await sleep(2000);
    }
    if (job.stopped) return `${name}: หยุดแล้ว ไม่ล็อกกลับ`;
    if (!d2) { st.addHistory({ serial, model: d.info.model, action: "รีสตาร์ต แล้วล็อกกลับ: เครื่องไม่กลับมา ไม่ได้ล็อก", how: "กดเอง", files: 0, freedKb: 0 }); return `⚠️ ${name}: เครื่องไม่กลับมาใน 3 นาที ไม่ได้ล็อกกลับ ไปดูที่เครื่อง แล้วกดล็อกเอง`; }
    job.devs.push(d2);
    if (!x.apps.length && !x.off && !x.sus) { setStatus(d2, { title: "รีสตาร์ตแล้ว", big: "✓", ring: 100, done: true }); return `${name}: รีสตาร์ตแล้ว (ไม่ได้ล็อกอยู่)`; }
    await sleep(3000);   // package manager settles after boot
    setStatus(d2, { title: "④ ล็อกกลับ", big: "4/4", ring: 80 });
    const done = [], fails = [];
    for (const p of x.apps) ((await appOff(d2, p)) ? fails : done).push(p);
    let sNote = "";
    if ((x.off || x.sus) && hubKeyOk(d2)) {
      if (x.off) { const r = await d2.sh(`pm disable-user --user 0 ${SETTINGS_PKG}`); if (/disabled/i.test(r.out + r.err)) { done.push(SETTINGS_PKG); sNote = " + ปิด Settings ทั้งหมด"; } else fails.push("Settings"); }
      if (x.sus && (await suspendSettings(d2))) sNote += " + พัก Settings";
    } else if (x.off || x.sus) sNote = " (Settings ไม่ได้ล็อก: ยังไม่อนุญาตกุญแจฮับ)";
    st.save(lockedKey(d2), done); d2.info.locked = done;
    await saveDeviceLockList(d2, done);
    st.updateRegistry(serial, { fieldLock: "ล็อก", fieldLockAt: Date.now() }); d2.info.resetSuspect = false;
    await loadApps(d2).catch(() => {});
    setStatus(d2, { title: "ล็อกกลับแล้ว", big: "✓", ring: 100, done: true });
    st.addHistory({ serial, model: d2.info.model, action: `รีสตาร์ต แล้วล็อกกลับ (${done.filter((p) => p !== SETTINGS_PKG).length} แอป${sNote})`, how: "กดเอง", files: 0, freedKb: 0 });
    return `${name}: ล็อกกลับแล้ว ${done.filter((p) => p !== SETTINGS_PKG).length} แอป${sNote}${fails.length ? " · ปิดไม่ได้: " + fails.join(", ") : ""}`;
  }));
  res.forEach((t) => log(t));
  // the restart moved the selection to another device: put it back on the one that was restarted
  if (ts.length === 1 && devices.get(ts[0].serial) && !devices.get(ts[0].serial).closed) selected = ts[0].serial;
  renderAll(); renderHistory(); renderToday();
}

async function unlockDevice(d) {
  // Settings first, whatever the lists say: a device that cannot finish starting needs it (K3S / CT48 lessons)
  await d.sh(`pm enable ${SETTINGS_PKG}`).catch(() => {});
  // What is known to be locked goes first, in few short questions. Reading every app takes long, and over Wi-Fi the link
  // could break there before one app was back on (NW03, 24 Dec 2026)
  const said = new Map(), turnOn = async (ps) => { for (const p of ps) { const r = await d.sh(appOnCmd(d, p)); said.set(p, pmSaid(r.out + r.err)); } };
  const known = [...new Set([...st.load(lockedKey(d), []), ...(await deviceLockList(d))])];
  await turnOn(known);
  if (!d.info.apps) await loadApps(d).catch((e) => log(`${label(d)}: อ่านรายชื่อแอปไม่ได้ (${e.message}) ปลดเท่าที่รู้`));
  // then anything in today's plan that is still off
  const off = await appsOff(d);
  // (Android 6: only what is on our lists. Another hidden app may be the company's doing and is left alone)
  if (!byHide(d)) await turnOn((lockPlan(d) || []).filter((x) => x.block && off.has(x.pkg) && !said.has(x.pkg)).map((x) => x.pkg));
  else if ([...off].some((p) => !said.has(p))) log(`${label(d)}: มีแอปที่ถูกซ่อนหรือถอนไว้ก่อนแล้ว ไม่ได้มาจากเว็บนี้ จึงไม่แตะ: ${[...off].filter((p) => !said.has(p)).slice(0, 8).map((p) => appName(p) || p).join(", ")}`);
  // the device has the last word: an app still off stays on the lists, so that it can be tried again
  const after = await appsOff(d), shown = (p) => /hidden state: false/i.test(said.get(p));
  for (const p of [...said.keys()]) if (after.has(p) && shown(p)) said.delete(p);      // not hidden any more, but removed for the user meanwhile
  const stuck = [...said.keys()].filter((p) => after.has(p)), n = said.size - stuck.length;
  if (stuck.length) log(`⚠️ ${label(d)}: เครื่องไม่ยอมเปิดคืน ${stuck.length} แอป · ` + stuck.slice(0, 5).map((p) => `${appName(p) || p}: ${said.get(p) || "ไม่บอกเหตุผล"}`).join(" | "));
  st.save(lockedKey(d), stuck); d.info.locked = stuck;
  await saveDeviceLockList(d, stuck);
  st.updateRegistry(d.serial, { fieldLock: stuck.length ? "ล็อก" : "ไม่ล็อก" }); d.info.resetSuspect = false;
  const sN = await unlockSettingsScreens(d);
  if (sN) log(`${label(d)}: เปิดหน้าใน Settings คืน ${sN} หน้า`);
  if (d.info.settingsSuspended || (parseInt(d.info.sdk, 10) || caps(d).sdk || 0) >= 28) {
    const r = await d.sh(`pm unsuspend --user 0 ${SETTINGS_PKG} 2>&1; rm -f ${SUSPEND_FILE}`);
    if (d.info.settingsSuspended && /suspended state: false/i.test(r.out)) log(`${label(d)}: เลิกพัก Settings แล้ว`);
  }
  d.info.settingsLocked = 0; d.info.settingsSuspended = false;
  // only now: Settings is already un-paused above, whatever the other apps did
  if (after.has(SETTINGS_PKG) || (stuck.length && !n)) { setStatus(d, { title: "ปลดล็อกไม่ได้", unit: "เครื่องไม่ยอม", err: true, done: true }); throw new Error("UNLOCK_DENIED"); }
  await loadApps(d);
  setStatus(d, { title: stuck.length ? "ปลดไม่หมด" : "ปลดล็อกแล้ว", big: String(n), unit: "แอปกลับมา", ring: 100, err: !!stuck.length, done: true });
  if (!stuck.length) cards.tell(d.serial, "unlock");
  log(`${label(d)}: ปลดล็อก เปิดคืน ${n} แอป`);
}
function renderLock(d) {
  const box = $("lockList");
  if (!box) return;
  const plan = d && lockPlan(d);
  const cfg = lockCfg();
  const mode = settingsMode(cfg);
  for (const r of document.querySelectorAll('input[name="lockSet"]')) r.checked = r.value === mode;
  const sL = !d ? "" : d.info.settingsSuspended ? " · พัก Settings อยู่" : d.info.settingsLocked ? ` · ปิดหน้า Settings ${d.info.settingsLocked} หน้า` : "";
  $("lockState").textContent = !d ? "-" : (d.info.locked || []).length || sL ? `${label(d)}: ล็อกอยู่ (${(d.info.locked || []).length} แอปถูกปิด${sL})` : `${label(d)}: ใช้งานปกติ`;
  if (!plan) { box.replaceChildren(el("div", { class: "item mut", text: d ? "กำลังโหลดรายชื่อแอป..." : "-" })); return; }
  const blockN = plan.filter((x) => x.block).length;
  $("lockCount").textContent = `จะปิด ${blockN} แอป · เหลือใช้ได้ ${plan.length - blockN} แอป (ติ๊ก = ปิดตอนออกงาน)`;
  box.replaceChildren(...plan.map((x) => {
    const c = el("input", { type: "checkbox" });
    c.checked = x.block; c.disabled = x.forced || x.isSettings;
    c.addEventListener("change", () => {
      const keep = new Set(lockCfg().keep || plan.filter((y) => !y.block && !y.forced && !y.isSettings).map((y) => y.pkg));
      c.checked ? keep.delete(x.pkg) : keep.add(x.pkg);
      st.save("fieldLock", { ...lockCfg(), keep: [...keep] });
      renderLock(d);
    });
    return el("label", { class: "item" }, el("span", { class: "row", style: "gap:10px;flex-wrap:nowrap;min-width:0;flex:1" }, c,
      el("span", { class: "nm" }, x.name, el("small", { text: x.forced ? "ไม่ปิด (Flash Kit ต้องใช้ / ระบบ)" : x.isSettings ? "ตั้งที่ตัวเลือก Settings ด้านบน" : x.pkg }))),
      (d.info.locked || []).includes(x.pkg) ? el("span", { class: "tag", text: "ปิดอยู่" }) : null);
  }));
}

async function uninstall(d, pkg, isSys) {
  const r = await d.sh(isSys ? `pm uninstall -k --user 0 ${q(pkg)}` : `pm uninstall ${q(pkg)}`);
  const msg = (r.out + r.err).trim();
  if (!/Success/i.test(msg)) throw new Error(msg || "uninstall failed");
  log(`${label(d)}: ถอน ${appName(pkg) || pkg} แล้ว`);
}

function renderApps(d) {
  const box = $("appList"), hid = $("hiddenList");
  const a = d && d.info.apps;
  if (!a) {
    if ($("appCount")) $("appCount").textContent = "";
    // Opening the Apps menu loads the full list of the device on screen by itself
    const onApps = document.querySelector(".tabs .on") && document.querySelector(".tabs .on").dataset.tab === "apps";
    if (d && onApps && !d.busy) { box.replaceChildren(el("div", { class: "item mut", text: "กำลังโหลดแอปทั้งหมด..." })); setTimeout(() => { if (!d.info.apps && !d.busy) actions.apps(); }, 0); return; }
    if (d && onApps && d.busy) { box.replaceChildren(el("div", { class: "item mut", text: "เครื่องนี้กำลังทำงานอื่นอยู่ เสร็จแล้วกด โหลดใหม่" })); return; }
    box.replaceChildren(el("div", { class: "item mut", text: d ? "เปิดเมนูนี้แล้วจะโหลดให้เอง หรือกด โหลดใหม่" : "-" })); hid.replaceChildren(el("div", { class: "item mut", text: "-" })); return;
  }
  if ($("appCount")) { const u = a.list.filter((x) => !x.sys).length, ic = a.list.filter((x) => x.icon).length; $("appCount").textContent = `${label(d)} · ทั้งหมด ${a.list.length} แอป (มีไอคอนบนหน้าจอ ${ic} · ติดตั้งเอง ${u} · แอประบบ ${a.list.length - u}) · แอปที่มีไอคอนอยู่บนสุด`; }
  const s = $("appSearch").value.trim().toLowerCase();
  const showSys = $("showSys").checked;
  const banned = new Set(st.banned());
  const rows = a.list.filter((x) => (showSys || !x.sys || banned.has(x.pkg)) && (!s || x.pkg.toLowerCase().includes(s) || x.name.toLowerCase().includes(s)));
  box.replaceChildren(...(rows.length ? rows.slice(0, 1500).map((x) => el("div", { class: "item" },
    el("div", { class: "nm" }, x.name || x.pkg,
      x.icon ? el("span", { class: "tag ok", text: "มีไอคอน" }) : null,
      x.sys ? el("span", { class: "tag sys", text: "แอประบบ" }) : null,
      x.prot ? el("span", { class: "tag", text: "แอปบริษัท/ระบบ ห้ามถอน" }) : null,
      banned.has(x.pkg) ? el("span", { class: "tag", text: "ต้องห้าม" }) : null,
      el("small", { text: x.pkg + (x.ver ? " · v" + x.ver : "") })),
    el("div", { class: "row" },
      banned.has(x.pkg) || x.prot ? null : el("button", { title: "เพิ่มในรายการต้องห้าม", text: "🚫", onclick: () => { st.saveBanned([...st.banned(), x.pkg]); loadBannedText(); d.info.bannedFound = bannedIn(d); renderAll(); log("เพิ่ม " + (x.name || x.pkg) + " ในรายการต้องห้าม"); } }),
      x.prot ? null : el("button", { class: "red", text: "ถอน", onclick: () => run("ถอน " + (x.name || x.pkg), async () => {
        const warn = x.sys ? "\n\nนี่เป็นแอประบบ จะถูกซ่อนและปิดไว้ (กดคืนได้ภายหลัง)" : "\n\nข้อมูลในแอปจะหายด้วย";
        if (!(await confirmBox(`ถอนแอป ${x.name || x.pkg} ออกจาก ${label(d)}?${warn}`))) return false;
        await uninstall(d, x.pkg, x.sys); await loadApps(d); renderAll();
      }, "UNINSTALL") }))
  )) : [el("div", { class: "item mut", text: "ไม่เจอแอปที่ค้นหา" })]));
  hid.replaceChildren(...(a.hidden.length ? a.hidden.map((p) => el("div", { class: "item" },
    el("div", { class: "nm" }, appName(p) || p, el("small", { text: p })),
    el("button", { text: "คืน", onclick: () => run("คืนแอป " + p, async () => {
      const r = await d.sh(`cmd package install-existing ${q(p)} || pm install-existing ${q(p)}`);
      if (!/installed|Success/i.test(r.out + r.err)) throw new Error((r.out + r.err).trim());
      await loadApps(d); renderAll();
    }) }))) : [el("div", { class: "item mut", text: "ไม่มี" })]));
}

/*
 * "Repair": apps someone installed after the phone was set up (user apps, not part of the phone), except Flash Kit,
 * the scanner and anything in the shared keep list, protected company apps, keyboards and the home screen.
 */
function extraApps(d) {
  if (!d.info.apps) return null;
  const keep = st.appKeep().map((k) => String(k).trim().toLowerCase()).filter(Boolean);
  const ime = d.info.imePkgs || new Set();
  return d.info.apps.list.filter((a) => !a.sys && !a.prot && !ime.has(a.pkg) && a.pkg !== d.info.home && !(d.info.homes && d.info.homes.has(a.pkg)) &&
    !CRITICAL.includes(a.pkg) && !keep.some((k) => a.pkg.toLowerCase().includes(k) || String(a.name || "").toLowerCase().includes(k)));
}
async function removeExtras(d, quiet) {
  if (!d.info.apps) await loadApps(d);
  const list = extraApps(d) || [];
  const done = [], fails = [];
  for (const a of list) {
    try { await uninstall(d, a.pkg, false); done.push(a.name || a.pkg); } catch (e) { fails.push(`${a.name || a.pkg}: ${e.message}`); }
  }
  if (done.length || !quiet) log(`${label(d)}: ถอนแอปที่ลงเพิ่ม ${done.length} แอป${done.length ? " (" + done.join(", ") + ")" : ""}${fails.length ? " · ถอนไม่ได้: " + fails.join(", ") : ""}`);
  if (list.length) await loadApps(d);
  return { done, fails };
}
async function repairDevices(ts) {
  for (const d of ts) if (!d.info.apps) await loadApps(d);
  const per = ts.map((d) => [d, extraApps(d) || []]);
  const n = per.reduce((s2, [, l]) => s2 + l.length, 0);
  const lines = per.map(([d, l]) => `• ${label(d)}: ${l.length ? l.map((a) => a.name || a.pkg).join(", ") : "ไม่มีแอปที่ลงเพิ่ม"}`).join("\n");
  if (!(await confirmBox(`ซ่อมแซม ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}:\n1. ถอนแอปที่ลงเพิ่ม ${n} แอป (เก็บ Flash Kit แอปสแกน และแอปในรายการใช้ร่วม)\n${lines}\n2. แก้แป้นพิมพ์ให้ขึ้นบนจอ\n3. ล็อกออกงานใหม่ ถ้าเครื่องเคยล็อกไว้\n\nข้อมูลในแอปที่ถอนจะหายด้วย`))) return false;
  if (n && !(await auth.guard("uninstall", `ซ่อมแซม · ${n} แอป · ` + ts.map(label).join(", ")))) return false;
  await Promise.all(ts.map(async (d) => {
    setStatus(d, { title: "ซ่อมแซม", big: "1/3", ring: 30 });
    await removeExtras(d, false);
    setStatus(d, { title: "ซ่อมแซม", big: "2/3", ring: 60 });
    await fixKeyboard(d, true).catch(() => {});
    const wasLocked = (d.info.locked || []).length || d.info.settingsLocked || (st.registry()[d.serial] || {}).fieldLock === "ล็อก";
    if (wasLocked) { setStatus(d, { title: "ซ่อมแซม", big: "3/3", ring: 90 }); await lockDevice(d); }
    const fs = flashState(d);
    if (fs === "missing" || fs === "old") log(`${label(d)}: Flash Kit ${fs === "missing" ? "ไม่มีในเครื่อง" : "เก่า"} กด อัปเดต Flash Kit ต่อได้เลย`);
    setStatus(d, { title: "ซ่อมแซมแล้ว", big: "✓", ring: 100, done: true });
  }));
  renderAll();
}

function renderBannedFound(d) {
  const box = $("bannedFound");
  if (!d) { box.textContent = "-"; return; }
  const f = d.info.bannedFound;
  const xb = $("extraFound");
  if (xb) { const x = extraApps(d); xb.textContent = !x ? "กด โหลดรายชื่อแอป ด้านล่างเพื่อตรวจ" : x.length ? `แอปที่ลงเพิ่มใน ${label(d)} (${x.length}): ` + x.map((a) => a.name || a.pkg).join(", ") : `✅ ${label(d)} ไม่มีแอปที่ลงเพิ่ม`; }
  if (!f) { box.textContent = "กด โหลดรายชื่อแอป ด้านล่างเพื่อตรวจ"; return; }
  if (!f.length) { box.replaceChildren(el("span", { text: "✅ ไม่เจอแอปต้องห้ามใน " + label(d) })); return; }
  const others = all().filter((x) => x !== d && x.info.bannedFound && x.info.bannedFound.length);
  box.replaceChildren(
    el("div", { text: `เจอ ${f.length} แอปใน ${label(d)}: ` + f.map((p) => appName(p) || p).join(", "), style: "color:var(--bad);margin-bottom:8px" }),
    el("div", { class: "row" },
      el("button", { class: "red", text: "ถอนแอปต้องห้ามทั้งหมด (เครื่องนี้)", onclick: () => removeBanned([d]) }),
      others.length ? el("button", { class: "red", text: `ถอนจากทุกเครื่อง (${others.length + 1} เครื่อง)`, onclick: () => removeBanned([d, ...others]) }) : null)
  );
}
function removeBanned(ds) {
  run("ถอนแอปต้องห้าม", async () => {
    const n = ds.reduce((a, d) => a + d.info.bannedFound.length, 0);
    if (!(await confirmBox(`ถอนแอปต้องห้าม ${n} รายการ จาก ${ds.length} เครื่อง?\nข้อมูลในแอปพวกนี้จะหายด้วย`))) return false;
    if (!(await auth.guard("uninstall", `${n} แอป · ` + ds.map(label).join(", ")))) return false;
    const fails = [];
    for (const d of ds) {
      if (!d.info.apps) await loadApps(d);
      const sysSet = new Set(d.info.apps ? d.info.apps.list.filter((a) => a.sys).map((a) => a.pkg) : []);
      for (const p of d.info.bannedFound) {
        try { await uninstall(d, p, sysSet.has(p)); } catch (e) { fails.push(`${label(d)} ${appName(p) || p}: ${e.message}`); }
      }
      await checkBanned(d);
      await loadApps(d);
    }
    renderAll();
    if (fails.length) throw new Error(fails.join("\n"));
  }, "UNINSTALL");
}
/* =====================================================================
   Wi-Fi: saved networks, scan, connect one device or the whole group
   ===================================================================== */
async function wifiNow(d) {
  if (!hasCap(d, "cmd")) {
    // Android 6: read it from dumpsys wifi ("Wi-Fi is enabled" / mWifiInfo SSID: name, ...)
    const t = (await d.sh("dumpsys wifi 2>/dev/null | grep -m3 -E 'Wi-Fi is|mWifiInfo'")).out;
    if (/Wi-Fi is disabled/i.test(t)) return "Wi-Fi ปิดอยู่";
    const m = t.match(/SSID: "?([^",]+)"?,/);
    return m && !/unknown ssid|<none>/i.test(m[1]) && /CONNECTED|COMPLETED/.test(t) ? "ต่ออยู่กับ " + m[1] : "ยังไม่ได้ต่อ Wi-Fi";
  }
  const r = await d.sh("cmd wifi status");
  const t = r.out + r.err;
  const m = t.match(/connected to "([^"]*)"/i);
  if (/Wifi is disabled/i.test(t)) return "Wi-Fi ปิดอยู่";
  return m ? "ต่ออยู่กับ " + m[1] : "ยังไม่ได้ต่อ Wi-Fi";
}
async function renderWifiNow() {
  const box = $("wifiNow");
  if (!box) return;
  const ds = groupDevs().length ? groupDevs() : all();
  if (!ds.length) { box.textContent = "-"; return; }
  const rows = [];
  for (const d of ds) { try { rows.push(label(d) + ": " + (await wifiNow(d))); } catch (e) { rows.push(label(d) + ": อ่านไม่ได้"); } }
  box.replaceChildren(...rows.map((t) => el("div", { text: t })));
}
function renderWifiSaved() {
  const box = $("wifiSaved");
  if (!box) return;
  const list = st.wifiList();
  box.replaceChildren(...(list.length ? list.map((w, i) => el("div", { class: "item" },
    el("div", { class: "nm" }, w.ssid, el("small", { text: w.sec === "open" ? "ไม่มีรหัส" : w.sec.toUpperCase() + " · มีรหัสบันทึกไว้" })),
    el("div", { class: "row" },
      el("button", { class: "blue need-dev", text: "เชื่อมต่อ", onclick: () => wifiConnect(w) }),
      el("button", { class: "red admin-only", text: "ลบ", onclick: async () => { if (await confirmBox(`ลบ Wi-Fi "${w.ssid}" ออกจากรายการ?`)) { const l = st.wifiList(); l.splice(i, 1); st.saveWifiList(l); renderWifiSaved(); } } }))
  )) : [el("div", { class: "item mut", text: "ยังไม่มี เพิ่มได้ด้านล่าง" })]));
  box.querySelectorAll(".need-dev").forEach((e) => (e.hidden = !all().length));
}
/** Networks the device sees: saved ones connect at once, new ones ask for the password right in the row */
function renderScan(nets) {
  const saved = new Map(st.wifiList().map((w) => [w.ssid, w]));
  const canSave = auth.me.role !== "staff";
  $("wifiScanList").replaceChildren(el("div", { class: "mut", text: nets.length ? "Wi-Fi ที่เครื่องเห็น" : "ไม่เจอ Wi-Fi (หรือเครื่องไม่ยอมให้ค้นหา)" }), ...nets.map((n) => {
    const known = saved.get(n.ssid);
    const pw = el("div", { class: "pw", hidden: "" });
    const row = el("div", { class: "item wifi-row", style: "flex-wrap:wrap" },
      el("div", { class: "nm" }, n.ssid, el("small", { text: (n.sec === "open" ? "ไม่มีรหัส" : n.sec.toUpperCase()) + (known ? " · บันทึกไว้แล้ว" : "") })),
      el("div", { class: "row" }, el("span", { class: "sig", text: n.rssi > -60 ? "แรง" : n.rssi > -75 ? "พอใช้" : "อ่อน" }),
        el("button", { class: "blue", text: known || n.sec === "open" ? "เชื่อมต่อ" : "ใส่รหัส", onclick: () => {
          if (known) return wifiConnect(known);
          if (n.sec === "open") return wifiConnect({ ssid: n.ssid, sec: "open", pass: "" });
          pw.hidden = !pw.hidden; if (!pw.hidden) pw.querySelector("input").focus();
        } })),
      pw);
    const inp = el("input", { type: "password", placeholder: "รหัส Wi-Fi " + n.ssid, autocomplete: "new-password" });
    const go = () => {
      if (inp.value.length < 8) { showHelp("WIFI", "รหัส Wi-Fi ต้องยาวอย่างน้อย 8 ตัว"); return; }
      const w = { ssid: n.ssid, pass: inp.value, sec: n.sec };
      if (canSave) { st.saveWifiList([w, ...st.wifiList().filter((x) => x.ssid !== n.ssid)]); renderWifiSaved(); log(`บันทึก Wi-Fi ${n.ssid} แล้ว`); }
      wifiConnect(w);
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    pw.append(inp, el("button", { class: "blue", text: canSave ? "บันทึกและเชื่อมต่อ" : "เชื่อมต่อ", onclick: go }));
    return row;
  }));
}
function wifiConnect(w) {
  run(`ต่อ Wi-Fi ${w.ssid}`, async () => {
    const ts = targets();
    if (ts.length > 1 && !(await confirmBox(`ต่อ Wi-Fi "${w.ssid}" ให้ ${ts.length} เครื่อง?`))) return false;
    const fails = [], manual = [];
    await Promise.all(ts.map(async (d) => {
      setStatus(d, { title: "ต่อ Wi-Fi", big: "…" });
      await d.sh("svc wifi enable");
      const r = await d.sh(`cmd wifi connect-network ${q(w.ssid)} ${w.sec}${w.sec === "open" ? "" : " " + q(w.pass)}`);
      const t = (r.out + r.err).trim();
      // Older Android (11 and below) keeps these Wi-Fi commands for root only: not a company block, a version limit.
      // Then the page opens the device's Wi-Fi screen and can type the saved password for you.
      if (!hasCap(d, "cmd") || /does not have access to wifi commands|checkRootPermission|cmd: not found|can't find service/i.test(t)) {
        manual.push(d);
        await d.sh("input keyevent 224; am start -a android.settings.WIFI_SETTINGS");
        setStatus(d, { title: "แตะ Wi-Fi ที่เครื่อง", big: w.ssid.slice(0, 10) });
        return;
      }
      if (r.code || /exception|denied|not allowed|error|unknown command/i.test(t)) { fails.push(`${label(d)}: ${t.split("\n")[0].slice(0, 160) || "failed"}`); return; }
      log(`${label(d)}: สั่งต่อ ${w.ssid} แล้ว`);
    }));
    if (manual.length) {
      log(`${manual.map(label).join(", ")}: Android รุ่นนี้ไม่ให้ต่อ Wi-Fi จากคอม เปิดหน้า Wi-Fi ที่เครื่องให้แล้ว`);
      showWifiManual(manual, w);
      if (!fails.length) return;
    }
    await new Promise((res) => setTimeout(res, 4000));
    await renderWifiNow();
    if (fails.length) throw new Error("WIFI: " + fails.join(" / "));
    if (portalAuto()) await portalAfterWifi(ts.filter((d) => !manual.includes(d)));
  }, "WIFI");
}
/* =====================================================================
   Wi-Fi login page (captive portal): some networks open a "Sign in to <Wi-Fi>" page with User / Password / LOGIN.
   The page opens it on the device (from the notification, else from the Wi-Fi screen), types a saved account and
   taps LOGIN. Each use is counted per account: how many times, which day, from what time.
   Works on locked devices too: the login screen is a system app the lock never switches off.
   ===================================================================== */
const portalList = () => st.load("portal", []);
const portalLog = () => st.load("portalLog", []);
const dayKey = (t) => { const x = new Date(t); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const hhmm = (t) => new Date(t).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
const P_OPEN = /sign in to (a |the )?(wi-?fi )?network|sign in to|tap here to sign in|ลงชื่อเข้าใช้|ลงชื่อเข้าสู่ระบบ|แตะเพื่อลงชื่อ|แตะที่นี่เพื่อ/i;
const P_BTN = /^(login|log in|sign in|signin|เข้าสู่ระบบ|ลงชื่อเข้าใช้|ล็อกอิน|connect|เชื่อมต่อ|submit|ตกลง|ok)$/i;
const P_ERR = /invalid|incorrect|wrong|fail|error|exceed|limit|expired|ไม่ถูกต้อง|ผิดพลาด|ผิด|เกิน|หมดอายุ|ไม่สำเร็จ/i;

/** "portal" = the Wi-Fi wants a login, "ok" = internet works, "none" = no Wi-Fi, "?" = could not tell */
async function portalState(d) {
  const t = (await d.sh("dumpsys connectivity 2>/dev/null | grep -E 'NetworkAgentInfo.*(WIFI|wifi)' | head -3")).out;
  if (!t.trim()) return "?";
  if (/CAPTIVE_PORTAL/.test(t)) return "portal";
  if (/VALIDATED/.test(t)) return "ok";
  return "?";
}
async function topActivity(d) {
  return (await d.sh("dumpsys activity activities 2>/dev/null | grep -m2 -E 'mResumedActivity|ResumedActivity:'")).out;
}
const onPortal = async (d) => /captiveportal/i.test(await topActivity(d));
const portalFields = (nodes) => {
  const edits = nodes.filter((n) => /EditText/.test(n.cls) && n.w > 0 && n.h > 0).sort((a, b) => a.y - b.y);
  const pass = edits.find((n) => n.pass) || edits[1];
  const user = edits.find((n) => n !== pass && n.y < (pass ? pass.y : 1e9)) || (edits.length > 1 ? edits[0] : null);
  return { user, pass };
};
const btnText = (n) => (n.text || n.desc).replace(/[^\p{L}\p{N} ]/gu, "").trim();

/** Bring the login page up on the device. Returns a function that puts back what had to be opened for it */
async function openPortal(d) {
  await d.sh("input keyevent 224; wm dismiss-keyguard 2>/dev/null; true");
  if (await onPortal(d)) return async () => {};
  // 1. the "Sign in to Wi-Fi network" notification (works with Settings locked)
  await d.sh("cmd statusbar expand-notifications 2>/dev/null || service call statusbar 1 >/dev/null 2>&1; true");
  await sleep(1200);
  let hit = (await readScreen(d)).find((n) => P_OPEN.test(n.text + " " + n.desc) && n.w > 0);
  if (hit) {
    await d.sh(`input tap ${hit.x} ${hit.y}`);
    for (let i = 0; i < 6; i++) { await sleep(1000); if (await onPortal(d)) return async () => {}; }
  }
  await d.sh("cmd statusbar collapse 2>/dev/null || service call statusbar 2 >/dev/null 2>&1; true");
  // 2. the Wi-Fi screen ("Tap here to sign in to network" under the Wi-Fi name); Settings switched off by the lock is
  //    switched on for this and off again afterwards
  const settingsOff = /package:com\.android\.settings\s*$/m.test((await d.sh("pm list packages -d 2>/dev/null")).out);
  if (settingsOff) await d.sh(`pm enable ${SETTINGS_PKG}`);
  const paused = (await d.sh(`[ -f ${SUSPEND_FILE} ] && echo yes`)).out.includes("yes");
  if (paused) await d.sh(`pm unsuspend --user 0 ${SETTINGS_PKG}`);
  const putBack = async () => {
    if (settingsOff) await d.sh(`pm disable-user --user 0 ${SETTINGS_PKG}`).catch(() => {});
    if (paused) await d.sh(`pm suspend --user 0 ${SETTINGS_PKG}`).catch(() => {});
  };
  await d.sh("am start -a android.settings.WIFI_SETTINGS");
  for (let i = 0; i < 5; i++) {
    await sleep(1500);
    hit = (await readScreen(d)).find((n) => P_OPEN.test(n.text + " " + n.desc) && n.w > 0);
    if (hit) break;
  }
  if (hit) {
    await d.sh(`input tap ${hit.x} ${hit.y}`);
    for (let i = 0; i < 8; i++) { await sleep(1000); if (await onPortal(d)) return putBack; }
  }
  await d.sh("input keyevent 3");
  await putBack();
  throw new Error("PORTAL_NOPAGE");
}

/** Type one account into the open login page and press LOGIN. Resolves "ok", or throws with what the page said */
async function portalFill(d, acc) {
  let f = {}, nodes = [];
  for (let i = 0; i < 15; i++) {   // the page is a web page: give it time to load
    nodes = await readScreen(d);
    f = portalFields(nodes);
    if (f.user && f.pass) break;
    await sleep(1000);
  }
  if (!f.user || !f.pass) throw new Error("PORTAL_NOFORM");
  const clear = "input keyevent 123 " + Array(40).fill(67).join(" ");
  // the screen is read again before every tap: the keyboard pops up after the first tap and pushes the page up,
  // so where the Password box was a moment ago is no longer where it is
  const fresh = async () => { const n = await readScreen(d); return { ...portalFields(n), foc: n.find((x) => /EditText/.test(x.cls) && x.focus) }; };
  const same = (a, b) => a && b && Math.abs(a.x - b.x) < 8 && Math.abs(a.y - b.y) < 8;
  const userText = (x) => (x && x.user && !x.user.pass && !/^(user(name)?|id|ชื่อผู้ใช้)$/i.test(x.user.text) ? x.user.text : "");
  async function typeUser() {
    const x = await fresh();
    await d.sh(`input tap ${x.user.x} ${x.user.y}`); await sleep(600);
    await d.sh(clear);
    await d.shOk(`input text ${q(typeable(acc.user))}`);
  }
  async function typePass(useTab) {
    if (useTab) { await d.sh("input keyevent 61"); await sleep(600); }   // Tab: from User to Password
    let x = await fresh();
    if (!(x.foc && same(x.foc, x.pass))) { await d.sh(`input tap ${x.pass.x} ${x.pass.y}`); await sleep(600); x = await fresh(); }
    // clear unless the screen says another box has the focus (clearing the wrong one would wipe the User)
    if (!x.foc || same(x.foc, x.pass)) await d.sh(clear);
    await d.shOk(`input text ${q(typeable(acc.pass))}`);
  }
  setStatus(d, { title: "ใส่ User", big: "1/3", ring: 33 });
  await typeUser();
  setStatus(d, { title: "ใส่ Password", big: "2/3", ring: 66 });
  await typePass(true);
  // check: the User box must hold exactly the user name (a password that landed there shows up in it)
  let chk = await fresh(), ut = userText(chk);
  if (ut && ut !== acc.user) {
    setStatus(d, { title: "แก้ช่อง User/Password", big: "2/3", ring: 70 });
    await typeUser();
    await typePass(false);
    chk = await fresh(); ut = userText(chk);
    if (ut && ut !== acc.user) throw new Error("PORTAL_NOFORM");
  }
  // close the keyboard (Esc, not Back: Back would close the login page) so LOGIN is not hidden under it
  await d.sh("input keyevent 111"); await sleep(800);
  setStatus(d, { title: "กด LOGIN", big: "3/3", ring: 85 });
  const after = await readScreen(d), fa = portalFields(after);
  const below = fa.pass ? fa.pass.y : 0;
  const btn = after.filter((n) => P_BTN.test(btnText(n)) && n.w > 0 && n.y > below).sort((a, b) => a.y - b.y)[0];
  if (btn) await d.sh(`input tap ${btn.x} ${btn.y}`);
  else if (fa.pass) { await d.sh(`input tap ${fa.pass.x} ${fa.pass.y}`); await sleep(300); await d.sh("input keyevent 66"); }
  else await d.sh("input keyevent 66");
  // done when Android sees the internet (or the login page closes by itself); an error on the page means a bad account
  for (let i = 0; i < 20; i++) {
    await sleep(1500);
    if ((await portalState(d)) === "ok") return "ok";
    if (!(await onPortal(d))) return "ok";
    const s = await readScreen(d);
    const msg = s.map((n) => n.text).find((t) => t && t.length < 120 && P_ERR.test(t) && !/^(password|user)/i.test(t));
    if (msg) throw new Error("PORTAL_BAD:" + msg);
  }
  throw new Error("PORTAL_BAD:กด LOGIN แล้ว แต่หน้าล็อกอินยังไม่ผ่าน");
}

function portalRecord(acc, d, ok, why) {
  const l = portalLog();
  // who did it: the person logged in to the website (each account keeps its own record)
  l.push({ u: acc.user, s: d.serial, n: shortName(d), t: Date.now(), ok, why: why || "", by: auth.me.role === "local" ? "" : auth.me.name || auth.me.username || "" });
  st.save("portalLog", l.slice(-3000));
}
/** Accounts in the order to try: the chosen one, or (auto) the least used today first */
function portalOrder(choice, taken) {
  const list = portalList();
  if (choice !== "auto") return list.filter((a) => a.user === choice);
  const today = dayKey(Date.now());
  const used = (u) => portalLog().filter((x) => x.u === u && x.ok && dayKey(x.t) === today).length + (taken.get(u) || 0);
  return [...list].sort((a, b) => used(a.user) - used(b.user));
}
async function portalLogin(d, choice, taken) {
  const order = portalOrder(choice, taken);
  if (!order.length) throw new Error("PORTAL_NOACC");
  taken.set(order[0].user, (taken.get(order[0].user) || 0) + 1);   // spread a group over the accounts
  if ((await portalState(d)) === "ok") return { skipped: true };
  setStatus(d, { title: "เปิดหน้าล็อกอิน Wi-Fi", big: "…", ring: 10 });
  const putBack = await openPortal(d);
  try {
    let last;
    for (const acc of order) {
      try {
        await portalFill(d, acc);
        portalRecord(acc, d, true);
        await d.sh("input keyevent 3");
        return { acc };
      } catch (e) {
        last = e;
        if (!/^PORTAL_BAD:/.test(e.message)) throw e;
        portalRecord(acc, d, false, e.message.slice(11));
        log(`${label(d)}: รหัส ${acc.user} ใช้ไม่ได้ (${e.message.slice(11)})${choice === "auto" && acc !== order[order.length - 1] ? " ลองรหัสถัดไป" : ""}`);
        if (choice !== "auto") break;
        if (!(await onPortal(d))) await openPortal(d);
      }
    }
    throw last;
  } finally { await putBack(); }
}
/** Log in every target device; quiet = called after connecting Wi-Fi (no questions, devices without a login page skipped) */
async function portalRun(ts, quiet) {
  const choice = $("ptUse") ? $("ptUse").value : "auto";
  if (!portalList().length) { if (!quiet) throw new Error("PORTAL_NOACC"); return; }
  const taken = new Map(), fails = [];
  await Promise.all(ts.map(async (d) => {
    try {
      if (quiet && (await portalState(d)) !== "portal") return;
      const r = await portalLogin(d, choice, taken);
      if (r.skipped) { log(`${label(d)}: เน็ตใช้ได้อยู่แล้ว ไม่ต้องใส่รหัส Wi-Fi`); setStatus(d, { title: "เน็ตใช้ได้แล้ว", big: "✓", ring: 100, done: true }); return; }
      log(`${label(d)}: ล็อกอิน Wi-Fi สำเร็จ ด้วยรหัส ${r.acc.user}`);
      setStatus(d, { title: "ล็อกอิน Wi-Fi แล้ว", big: "✓", ring: 100, done: true });
    } catch (e) {
      const m = e.message.replace(/^PORTAL_BAD:/, "");
      fails.push(`${label(d)}: ${{ PORTAL_NOPAGE: "หาหน้าล็อกอินไม่เจอ", PORTAL_NOFORM: "หน้าล็อกอินไม่มีช่อง User/Password", PORTAL_NOACC: "ยังไม่มีรหัสในรายการ" }[m] || m}`);
      setStatus(d, { title: "ล็อกอิน Wi-Fi ไม่สำเร็จ", err: true, done: true });
    }
  }));
  renderPortal();
  if (fails.length) throw new Error(fails.join("\n"));
}
const portalAuto = () => !!st.load("portalAuto", true) && portalList().length > 0;
/** After connecting Wi-Fi: devices that landed on a login page get logged in (others are left alone) */
async function portalAfterWifi(ts) {
  if (!ts.length) return;
  try { await portalRun(ts, true); } catch (e) { log("ล็อกอิน Wi-Fi บางเครื่องไม่สำเร็จ: " + e.message.replace(/\n/g, " / ")); }
}
function renderPortal() {
  const box = $("ptList");
  if (!box) return;
  const list = portalList(), lg = portalLog(), today = dayKey(Date.now());
  const sel = $("ptUse"), was = sel.value;
  sel.replaceChildren(el("option", { value: "auto", text: "อัตโนมัติ (ใช้รหัสที่วันนี้ใช้น้อยสุด ไม่ผ่านลองรหัสถัดไป)" }), ...list.map((a) => el("option", { value: a.user, text: a.user })));
  sel.value = [...sel.options].some((o) => o.value === was) ? was : "auto";
  $("ptAuto").checked = !!st.load("portalAuto", true);
  if ($("ptToday")) $("ptToday").textContent = list.length ? "วันนี้: " + list.map((a) => {
    const td = lg.filter((x) => x.u === a.user && x.ok && dayKey(x.t) === today);
    return `${a.user} ${td.length} ครั้ง${td.length ? " (ตั้งแต่ " + hhmm(td[0].t) + ")" : ""}`;
  }).join(" · ") : "ยังไม่มีรหัส: กด จัดการรหัส ด้านล่างเพื่อเพิ่ม";
  if (!list.length) { box.replaceChildren(el("div", { class: "item mut", text: "ยังไม่มีรหัส เพิ่มได้ด้านล่าง" })); return; }
  box.replaceChildren(...list.map((a, i) => {
    const mine = lg.filter((x) => x.u === a.user);
    const ok = mine.filter((x) => x.ok), td = ok.filter((x) => dayKey(x.t) === today);
    const days = [...new Set(mine.map((x) => dayKey(x.t)))].sort().reverse().slice(0, 14);
    const sum = td.length ? `วันนี้ ${td.length} ครั้ง · ตั้งแต่ ${hhmm(td[0].t)} ถึง ${hhmm(td[td.length - 1].t)}` : "วันนี้ยังไม่ได้ใช้";
    return el("div", { class: "item", style: "display:block" },
      el("div", { class: "row", style: "justify-content:space-between" },
        el("div", { class: "nm" }, a.user, el("small", { text: `${sum} · รวม ${ok.length} ครั้ง` })),
        el("div", { class: "row" },
          el("button", { class: "blue need-dev", text: "ใช้รหัสนี้", onclick: () => { $("ptUse").value = a.user; actions.portalLogin(); } }),
          el("button", { class: "red admin-only", text: "ลบ", onclick: async () => { if (await confirmBox(`ลบรหัส ${a.user}? (ประวัติการใช้ยังเก็บไว้)`)) { const l = portalList(); l.splice(i, 1); st.save("portal", l); renderPortal(); } } }))),
      days.length ? el("details", { style: "margin-top:6px" }, el("summary", { class: "mut", text: "ดูรายวัน" }),
        ...days.map((k) => {
          const dd = mine.filter((x) => dayKey(x.t) === k), good = dd.filter((x) => x.ok), bad = dd.length - good.length;
          const [y, m, dn] = k.split("-");
          return el("div", { class: "mut", style: "padding:3px 0" },
            el("b", { text: `${dn}/${m}/${+y + 543}: ${good.length} ครั้ง` }),
            good.length ? ` · ${hhmm(good[0].t)} ถึง ${hhmm(good[good.length - 1].t)}` : "",
            bad ? ` · ไม่ผ่าน ${bad}` : "",
            ` · เครื่อง: ${[...new Set(dd.map((x) => x.n))].join(", ")}`,
            dd.some((x) => x.by) ? ` · โดย: ${[...new Set(dd.map((x) => x.by).filter(Boolean))].join(", ")}` : "");
        })) : null);
  }));
  box.querySelectorAll(".need-dev").forEach((e) => (e.hidden = !all().length));
}

/*
 * One click for a device that was reset (or is new): Flash Kit, standard settings, the first saved Wi-Fi, field lock.
 * Flash Kit goes first on its own (it needs the download); the rest runs on every device side by side.
 */
/*
 * "Only voice typing comes up, no keyboard": the iData keypad counts as a hardware keyboard, and with Android's
 * "use on-screen keyboard" switched off only the voice input shows. This switches it on, makes sure a real keyboard
 * app is switched on, enabled and the default (not voice typing). Done by a button, by one-click setup and by the lock.
 */
const IME_VOICE = /voice|googlequicksearchbox|speech|\.vs\b|handwrit/i;
// special-purpose input (password / payment / PIN pads) is never picked as the everyday keyboard
const IME_SPECIAL = /pass|pay|secure|pin\b|pinpad|safe/i;
const IME_PREF = [/com\.google\.android\.inputmethod\.latin\//, /com\.android\.inputmethod\.latin\//, /latin|keyboard|inputmethod/i];
const imeList = async (d) => (await d.sh("ime list -a -s 2>/dev/null")).out.split("\n").map((l) => l.trim()).filter((l) => l.includes("/"));
async function fixKeyboard(d, quiet) {
  await d.sh("settings put secure show_ime_with_hard_keyboard 1");
  let all = await imeList(d);
  const usable = () => all.filter((id) => !IME_VOICE.test(id));
  if (!usable().length) {
    // the keyboard app itself was switched off (by an old lock or by hand): switch keyboard apps back on
    const off = pkgList((await d.sh("pm list packages -d")).out).filter((p) => /inputmethod|keyboard|latin|swiftkey|gboard/i.test(p));
    for (const p of off) await d.sh(`pm enable ${q(p)}`);
    all = await imeList(d);
  }
  const ids = usable();
  const before = (await d.sh("settings get secure default_input_method")).out.trim();
  // automatic runs (lock, one-click setup) leave a working keyboard alone
  if (quiet && before && all.includes(before) && !IME_VOICE.test(before) && !IME_SPECIAL.test(before)) return true;
  if (!ids.length) { if (!quiet) log(`${label(d)}: ไม่เจอแอปแป้นพิมพ์ในเครื่อง (มีแต่พิมพ์ด้วยเสียง) · ติดตั้งแป้นพิมพ์ เช่น Gboard ด้วยปุ่ม ติดตั้ง APK`); return false; }
  const normal = ids.filter((id) => !IME_SPECIAL.test(id));
  const pool = normal.length ? normal : ids;
  const pick = IME_PREF.map((re) => pool.find((id) => re.test(id))).find(Boolean) || pool[0];
  await d.sh(`ime enable ${q(pick)} >/dev/null 2>&1; ime set ${q(pick)}`);
  if (!quiet) log(`${label(d)}: เปิดแป้นพิมพ์บนจอแล้ว (ใช้คู่กับแป้นจริงได้) · แป้นพิมพ์หลัก: ${imeName(pick)}${before && before !== pick ? " (เดิม: " + imeName(before) + ")" : ""} · ถ้ายังไม่ใช่ตัวที่ต้องการ เลือกจากรายการแป้นพิมพ์ในการ์ดเครื่องมือ`);
  return true;
}
const imeName = (id) => { const [pkg, cls] = id.split("/"); return (appName(pkg) || pkg) + " · " + (cls || "").split(".").pop(); };
/** every input method on the device, the current one marked, each with a button to make it the default */
async function renderKeyboards(d) {
  const box = $("kbBox");
  if (!box) return;
  const all = await imeList(d);
  const cur = (await d.sh("settings get secure default_input_method")).out.trim();
  const af = (await d.sh("settings get secure autofill_service")).out.trim();
  const afOn = af && af !== "null";
  box.hidden = false;
  box.replaceChildren(el("b", { text: `แป้นพิมพ์ใน ${label(d)} (${all.length})` }),
    // "Autofill with Google" pops up over a text box (passwords / payment cards) and can sit where the keyboard should be
    el("div", { class: "item" }, el("span", { class: "nm" }, "Autofill with Google (ช่วยกรอกรหัส/บัตร)", el("small", { text: afOn ? "เปิดอยู่: " + af : "ปิดอยู่" })),
      afOn ? el("button", { text: "ปิด Autofill", onclick: () => run("ปิด Autofill", async () => {
        await d.sh("settings put secure autofill_service null");
        log(`${label(d)}: ปิด Autofill with Google แล้ว · ลองแตะช่องพิมพ์ที่เครื่องใหม่`);
        await renderKeyboards(d);
      }) }) : el("span", { class: "tag ok", text: "ปิดแล้ว" })),
    ...all.map((id) => el("div", { class: "item" },
      el("span", { class: "nm" }, imeName(id), el("small", { text: id + (IME_VOICE.test(id) ? " · พิมพ์ด้วยเสียง" : IME_SPECIAL.test(id) ? " · แป้นเฉพาะ (รหัส/จ่ายเงิน)" : "") })),
      id === cur ? el("span", { class: "tag ok", text: "ใช้อยู่" }) : el("button", { text: "ใช้อันนี้", onclick: () => run("เปลี่ยนแป้นพิมพ์", async () => {
        await d.sh(`settings put secure show_ime_with_hard_keyboard 1; ime enable ${q(id)} >/dev/null 2>&1; ime set ${q(id)}`);
        log(`${label(d)}: แป้นพิมพ์หลักเป็น ${imeName(id)} แล้ว · ลองแตะช่องพิมพ์ที่เครื่อง`);
        await renderKeyboards(d);
      }) }))));
}

/*
 * Quick setup, "clear device" and "quick manage" (จัดการด่วน):
 *   quick   Wi-Fi → Flash Kit downloaded if needed and installed → extras removed + standard settings → lock, Settings paused
 *   clear   first deletes success / fail photos and trash (password every time), then as quick
 *   manage  as clear, but Settings is switched off completely (icon gone) instead of paused
 * None of them look at iLauncher; the hub-key check still applies (a device only one browser can reach keeps Settings).
 */
const QS_NAME = { quick: "ตั้งเครื่องใหม่ (ด่วน)", clear: "เคลียร์เครื่อง", manage: "จัดการด่วน" };
async function quickSetup(kind) {
  const ts = targets();
  const w = st.wifiList()[0];
  const wipe = kind !== "quick", name = QS_NAME[kind], all = kind === "manage";
  const steps = [
    wipe ? "• ลบรูป success, รูป fail และขยะ ทั้งหมด (ลบถาวร รูป fail อาจยังไม่ส่ง)" : null,
    w ? `• ต่อ Wi-Fi ${w.ssid}` : "• ข้าม Wi-Fi (ยังไม่ได้บันทึก Wi-Fi ในแท็บ Wi-Fi)",
    "• โหลด Flash Kit (ถ้าไฟล์ที่เก็บไว้เก่า) แล้วติดตั้ง/อัปเดต",
    "• ถอนแอปที่ลงเพิ่ม (เก็บ Flash Kit แอปสแกน และแอปในรายการใช้ร่วม) + ตั้งค่ามาตรฐาน",
    all ? "• ล็อกออกงาน + ปิด Settings ทั้งหมด (ไอคอนหาย · ไม่สน iLauncher)" : "• ล็อกออกงาน + พัก Settings (ไม่สน iLauncher)"
  ].filter(Boolean);
  const warn = all ? "\n\n⚠️ ปลดได้ด้วยปุ่ม \"ปลดล็อก\" ในเว็บเท่านั้น ต้องเสียบสายและ USB debugging ต้องเปิดอยู่ · เครื่องดับหรือรีสตาร์ตแล้วจะค้างหน้าเปิดเครื่อง จนกว่าจะเสียบสายกดปลดล็อก · เครื่องที่ยังไม่อนุญาตกุญแจฮับจะไม่ปิด Settings ให้\nเครื่องแรกให้ลองก่อน: ซ่อน Settings → รีสตาร์ต → ดูว่ายังต่อเว็บและปลดล็อกได้" : "";
  const check = all ? `ยืนยันว่าปิด "Disable USB Debugging" ใน iLauncher ของ${ts.length > 1 ? "ทุกเครื่องนี้" : "เครื่องนี้"}แล้ว (iLauncher > Device Permission Management)` : null;
  if (!(await confirmBox(`${name} ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}:\n${steps.join("\n")}${warn}`, null, { check }))) return;
  if (wipe) {
    // wipes everything: the password is asked every time, even inside the 8-hour window
    if (!(await auth.askPassword("delete", name + " · " + ts.map(label).join(", ")))) return;
    progStart();
    await Promise.allSettled(ts.map((d) => cleanup(d, ["success", "fail", "trash"], name)));
  }
  const manual = [];
  if (w) await run("ต่อ Wi-Fi", async () => {
    await Promise.all(ts.map(async (d) => {
      setStatus(d, { title: "ต่อ Wi-Fi", big: "…" });
      await d.sh("svc wifi enable");
      const r = hasCap(d, "cmd") ? await d.sh(`cmd wifi connect-network ${q(w.ssid)} ${w.sec}${w.sec === "open" ? "" : " " + q(w.pass)}`) : { out: "", err: "no cmd", code: 1 };
      if (!hasCap(d, "cmd") || /does not have access to wifi commands|checkRootPermission|not found|can't find service/i.test(r.out + r.err)) manual.push(d);
    }));
  });
  const need = ts.filter((d) => ["missing", "old"].includes(flashState(d)));
  if (need.length) await flashInstall(need, true);
  const hidden = [], kept = [];
  await run(name, async () => {
    const s2 = readStdForm();
    for (const d of ts) if (!d.info.apps) await loadApps(d).catch(() => {});
    const extraN = ts.reduce((n, d) => n + (extraApps(d) || []).length, 0);
    const dropExtras = !extraN || (await auth.guard("uninstall", `ถอนแอปที่ลงเพิ่ม ${extraN} แอป · ` + ts.map(label).join(", ")));
    await Promise.all(ts.map(async (d) => {
      setStatus(d, { title: "ถอนแอปที่ลงเพิ่ม", big: "…", ring: 60 });
      if (dropExtras) await removeExtras(d, true).catch(() => {});
      await applyStd(d, s2).catch(() => {});
      setStatus(d, { title: all ? "ล็อก + ปิด Settings" : "ล็อก + พัก Settings", big: "…", ring: 80 });
      await lockDevice(d, { mode: all ? "disable" : "suspend" });
      if (all) {
        const off = (d.info.locked || []).includes(SETTINGS_PKG);
        (off ? hidden : kept).push(d);
        st.addHistory({ serial: d.serial, model: d.info.model, action: off ? "ล็อกออกงาน + ปิด Settings ทั้งหมด" : `ล็อกออกงาน (Settings ไม่ได้ปิด: ${byHide(d) ? "Android รุ่นเก่า" : "ยังไม่อนุญาตกุญแจฮับ"})`, how: name, files: 0, freedKb: 0 });
      }
      setStatus(d, { title: "เสร็จแล้ว", big: "✓", ring: 100, done: true });
    }));
    renderAll(); if (all) { renderHistory(); renderToday(); }
    if (w && portalAuto()) { await sleep(4000); await portalAfterWifi(ts.filter((d) => !manual.includes(d))); }
    if (manual.length) { for (const d of manual) await d.sh("input keyevent 224; am start -a android.settings.WIFI_SETTINGS"); showWifiManual(manual, w); }
    log(`${name} เสร็จ ${ts.length} เครื่อง`);
  });
  if (all && (hidden.length || kept.length)) {
    await confirmBox(`${name}เสร็จ · ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}\n✓ ลบข้อมูล ✓ Wi-Fi ✓ ลง/ลบแอป` +
      (hidden.length ? ` ✓ ซ่อน Settings: ${hidden.map(label).join(", ")}` : "") +
      (kept.length ? `\n⚠️ ไม่ได้ปิด Settings (ยังไม่อนุญาตกุญแจฮับ หรือเป็น Android รุ่นเก่า): ${kept.map(label).join(", ")}` : "") +
      "\n\nถ้าต้องเปิด Settings คืน: เสียบสาย แล้วกด \"ปลดล็อก\" ในแท็บ แอป\nดูรายการที่ทำได้ที่ ประวัติ", null, { info: true });
  }
}

async function setupAll() {
  const ts = targets();
  const w = st.wifiList()[0];
  const need = ts.filter((d) => ["missing", "old"].includes(flashState(d)));
  const steps = [
    need.length ? `1. ลง/อัปเดต Flash Kit (${need.length} เครื่อง)` : "1. Flash Kit ล่าสุดแล้ว ข้าม",
    "2. ถอนแอปที่ลงเพิ่ม (เก็บ Flash Kit แอปสแกน และแอปในรายการใช้ร่วม) + ตั้งค่ามาตรฐาน (ตามแท็บ ตั้งค่า)",
    w ? `3. ต่อ Wi-Fi ${w.ssid}` : "3. ข้าม Wi-Fi (ยังไม่ได้บันทึก Wi-Fi ในแท็บ Wi-Fi)",
    "4. ล็อกออกงาน (ตามที่ติ๊กไว้ในแท็บ แอป)"
  ];
  if (!(await confirmBox(`ตั้งเครื่องใหม่ ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}:\n${steps.join("\n")}`))) return;
  if (need.length) await flashInstall(need, true);
  await run("ตั้งเครื่องใหม่", async () => {
    const s = readStdForm(), fails = [], manual = [];
    // apps installed later: asked once for the whole run (uninstalling needs the password like any uninstall)
    for (const d of ts) if (!d.info.apps) await loadApps(d).catch(() => {});
    const extraN = ts.reduce((n, d) => n + (extraApps(d) || []).length, 0);
    const dropExtras = !extraN || (await auth.guard("uninstall", `ตั้งเครื่องใหม่ · ถอนแอปที่ลงเพิ่ม ${extraN} แอป · ` + ts.map(label).join(", ")));
    await Promise.all(ts.map(async (d) => {
      try {
        setStatus(d, { title: "ตั้งค่ามาตรฐาน", big: "2/4", ring: 50 });
        if (dropExtras) await removeExtras(d, true).catch((e) => fails.push(`${label(d)} ถอนแอป: ${e.message}`));
        const f = await applyStd(d, s);
        await fixKeyboard(d, true).catch(() => {});
        if (f.length) fails.push(`${label(d)} ตั้งค่า: ${f.join(", ")}`);
        if (w) {
          setStatus(d, { title: "ต่อ Wi-Fi", big: "3/4", ring: 75 });
          await d.sh("svc wifi enable");
          const r = hasCap(d, "cmd") ? await d.sh(`cmd wifi connect-network ${q(w.ssid)} ${w.sec}${w.sec === "open" ? "" : " " + q(w.pass)}`) : { out: "", err: "no cmd", code: 1 };
          const t = (r.out + r.err).trim();
          if (!hasCap(d, "cmd") || /does not have access to wifi commands|checkRootPermission|not found|can't find service/i.test(t)) manual.push(d);
          else if (r.code || /exception|denied|not allowed|error|unknown command/i.test(t)) fails.push(`${label(d)} Wi-Fi: ${t.split("\n")[0].slice(0, 120)}`);
        }
        setStatus(d, { title: "ล็อกออกงาน", big: "4/4", ring: 90 });
        const lf = await lockDevice(d);
        if (lf.length) fails.push(`${label(d)} ล็อก: ${lf.join(", ")}`);
        setStatus(d, { title: "ตั้งเครื่องเสร็จ", big: "✓", ring: 100, done: true });
      } catch (e) { fails.push(`${label(d)}: ${e.message}`); setStatus(d, { title: "ตั้งไม่ครบ", err: true, done: true }); }
    }));
    renderAll();
    if (w && portalAuto()) { await sleep(4000); await portalAfterWifi(ts.filter((d) => !manual.includes(d))); }
    if (manual.length) {
      // older Android: Wi-Fi only from the device screen; open it there and offer to type the password
      for (const d of manual) await d.sh("input keyevent 224; am start -a android.settings.WIFI_SETTINGS");
      showWifiManual(manual, w);
    }
    log(`ตั้งเครื่องใหม่เสร็จ ${ts.length} เครื่อง${manual.length ? " · " + manual.length + " เครื่องต้องแตะ Wi-Fi เองที่เครื่อง" : ""}`);
    if (fails.length) log("บางขั้นไม่สำเร็จ: " + fails.join(" / "));
  });
}

/*
 * Google account on the device (for FRP: a reset from the buttons then asks for this account).
 * Android only adds a Google account through its own sign-in screens, so the page drives them: it reads the
 * screen with `uiautomator dump`, types the email and password into the fields, and taps Next / I agree.
 * Anything unexpected (2-step check, a new screen) is left for a person and shown in the circle.
 */
const G_NEXT = /^(next|ถัดไป|i agree|ยอมรับ|accept|ตกลง|ok|agree|more|เพิ่มเติม|skip|ข้าม|not now|ไม่ใช่ตอนนี้|no thanks|ไม่เป็นไร|continue|ต่อไป|turn on|done|เสร็จ)$/i;
const G_ERR = /couldn.t find your google account|wrong password|รหัสผ่านไม่ถูกต้อง|ไม่พบบัญชี google|enter a valid email|couldn.t sign you in|ไม่สามารถลงชื่อเข้าใช้/i;
const G_2SV = /2-step verification|ยืนยันแบบ 2 ขั้นตอน|check your phone|ตรวจสอบโทรศัพท์|verify it.s you|ยืนยันว่าเป็นคุณ/i;
async function hasGoogle(d, email) {
  const t = (await d.sh("dumpsys account 2>/dev/null | grep -i 'type=com.google'")).out;
  return email ? t.toLowerCase().includes(email.toLowerCase()) : /com\.google/.test(t);
}
async function readScreen(d) {
  const r = await d.sh("uiautomator dump /data/local/tmp/idt-ui.xml >/dev/null 2>&1; cat /data/local/tmp/idt-ui.xml 2>/dev/null; rm -f /data/local/tmp/idt-ui.xml");
  const doc = new DOMParser().parseFromString(r.out.slice(r.out.indexOf("<")), "text/xml");
  return [...doc.querySelectorAll("node")].map((n) => {
    const b = (n.getAttribute("bounds") || "").match(/\d+/g) || [0, 0, 0, 0];
    return { text: (n.getAttribute("text") || "").trim(), desc: (n.getAttribute("content-desc") || "").trim(), id: n.getAttribute("resource-id") || "", cls: n.getAttribute("class") || "",
      pass: n.getAttribute("password") === "true", focus: n.getAttribute("focused") === "true", click: n.getAttribute("clickable") === "true", x: Math.round((+b[0] + +b[2]) / 2), y: Math.round((+b[1] + +b[3]) / 2), w: b[2] - b[0], h: b[3] - b[1] };
  });
}
const typeable = (s) => s.replace(/ /g, "%s");

/* ---------- iLauncher advanced settings (Flash IT allowed this, owner 2026-12-18) ----------
 * On the iLauncher home screen, tapping an empty spot quickly about ten times opens "Please enter the password for
 * advanced settings". The page does the same taps, types today's code and presses Confirm. It changes no iLauncher
 * setting by itself: what to do next is done on the screen. The code changes daily: the owner pastes the week's list
 * from Flash IT (shared setting "ilPw"); a code typed here can be kept for the rest of the day. */
const IL_PW = /password for advanced|advanced settings|รหัสผ่าน.*(ขั้นสูง|ตั้งค่า)/i;
const canShare = () => auth.me.role !== "staff";
function ilCodes() { return { ...st.load("ilPw", {}), ...(canShare() ? {} : st.load("ilPwLocal", {})) }; }
const ilToday = () => ilCodes()[ilpw.dayKey()] || "";
let ilShow = false, ilHomeShow = false, ilDay = "";
function renderIl() {
  const map = st.load("ilPw", {}), code = ilToday(), left = ilpw.daysLeft(map);
  const now = new Date();
  if (ilDay !== ilpw.dayKey(now)) { ilDay = ilpw.dayKey(now); ilShow = ilHomeShow = false; }   // a new day starts hidden
  const box = $("ilToday");
  if (box) {
    box.className = "iltoday" + (code ? "" : " none");
    box.replaceChildren(
      el("span", {}, el("span", { text: `รหัสวันนี้ (${now.toLocaleDateString("th-TH", { day: "numeric", month: "short" })}) ` }), code ? el("span", { class: "tag ok", text: "ใช้อัตโนมัติ" }) : null,
        el("br"), el("small", { class: "mut", text: code ? "จากรายการสัปดาห์ หรือที่พิมพ์เองวันนี้" : "ยังไม่มีรหัสวันนี้: พิมพ์เองด้านล่าง" + (canShare() ? " หรือวางรายการที่ ตั้งค่า" : " หรือบอกเจ้าของให้วางรายการ") })),
      code ? el("b", { text: ilShow ? code : "●".repeat(Math.min(code.length, 8)) }) : null,
      code ? el("button", { type: "button", text: ilShow ? "ซ่อน" : "แสดง", onclick: () => { ilShow = !ilShow; renderIl(); } }) : null);
  }
  if ($("ilKeepLbl")) $("ilKeepLbl").textContent = canShare() ? "บันทึกรหัสนี้ไว้ใช้ทั้งวันนี้ (ทุกคอมที่ล็อกอิน) · พรุ่งนี้ใช้รหัสวันใหม่" : "บันทึกรหัสนี้ไว้ใช้ทั้งวันนี้ (คอมนี้) · พรุ่งนี้ใช้รหัสวันใหม่";
  const tb = $("ilPwTable");
  if (tb) {
    const today = ilpw.dayKey(), rows = Object.entries(map).filter(([k]) => k >= today);
    tb.replaceChildren(...(rows.length ? rows.map(([k, v]) => {
      const [y, m, d] = k.split("-").map(Number), dt = new Date(y, m - 1, d);
      return el("tr", { class: k === today ? "today" : "" }, el("td", { text: dt.toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short" }) + (k === today ? " · วันนี้" : "") }), el("td", { text: canShare() ? v : "●●●●●●" }));
    }) : [el("tr", {}, el("td", { class: "mut", text: "ยังไม่มีรหัส" }))]));
  }
  const warn = !Object.keys(map).length ? "" : !left ? "⚠️ ไม่มีรหัส iLauncher ของวันนี้ · วางรายการสัปดาห์ใหม่จากหน้า IT Support ที่ ตั้งค่า"
    : left <= 2 ? `⚠️ รหัส iLauncher เหลืออีก ${left} วัน (ถึง ${new Date(now.getFullYear(), now.getMonth(), now.getDate() + left - 1).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}) · วางรายการสัปดาห์ใหม่ที่ ตั้งค่า` : "";
  if ($("ilPwWarn")) { $("ilPwWarn").hidden = !warn || !canShare(); $("ilPwWarn").textContent = warn; }
  // wireless page: the button for today's code, whether it is there or still missing
  // hidden until somebody presses "show", and hidden again by the next press
  if ($("wfCodeB")) {
    $("wfCodeB").classList.toggle("need", !code); $("wfCodeB").replaceChildren(cards.icon("lock", 17), el("span", { text: code ? "รหัส iLauncher วันนี้ ✓" : "ใส่รหัส iLauncher วันนี้" }));
    $("wfCodeB").title = code ? "กดเพื่อเปลี่ยนรหัสของวันนี้" : "รหัสเปลี่ยนทุกวัน · ใส่ครั้งเดียวใช้ได้ทั้งวัน";
    $("wfCodeV").hidden = $("wfCodeShow").hidden = !code; $("wfCodeV").textContent = code ? (ilShow ? code : "●".repeat(Math.min(code.length, 8))) : "";
    $("wfCodeShow").textContent = ilShow ? "ซ่อน" : "แสดง"; $("wfCodeShow").setAttribute("aria-pressed", String(ilShow));
  }
  renderIlSet(map, left, now);
  renderIlBoard(code, left, now);
}
/** settings page: one line per day, today first; as many days as have a code, at least 7. Nothing is redrawn while somebody types in it */
function renderIlSet(map, left, now) {
  const box = $("setIlRows"); if (!box) return;
  const day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  $("setIlLeft").textContent = left ? `มีรหัสถึง ${day(left - 1).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}` : "⚠️ วันนี้ยังไม่มีรหัส"; $("setIlLeft").className = left > 2 ? "" : "low";
  if (box.contains(document.activeElement)) return;
  const last = Object.keys(map).sort().pop() || "";
  let n = 7; while (n < 31 && ilpw.dayKey(day(n)) <= last) n++;
  box.replaceChildren(...Array.from({ length: n }, (_, i) => { const dt = day(i), k = ilpw.dayKey(dt);
    return el("label", { class: i ? "" : "today" }, el("span", { text: dt.toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short" }) + (i ? "" : " · วันนี้") }),
      el("input", { type: "text", "data-day": k, value: map[k] || "", placeholder: "ยังไม่มีรหัส", maxlength: "20", autocomplete: "off", spellcheck: "false", onchange: ilSetSave, onkeydown: (e) => { if (e.key === "Enter") { const all = [...box.querySelectorAll("input")], to = all[all.indexOf(e.target) + 1]; if (to) to.focus(); else e.target.blur(); } } })); }));
}
const IL_CODE = /^[\x21-\x7e]{3,20}$/;
/** the lines that were changed are saved (an emptied one takes its day out); days changed on another computer meanwhile stay */
async function ilSetSave() {
  const done = []; let bad = 0;
  for (const i of $("setIlRows").querySelectorAll("input")) {
    const v = i.value.trim(), no = !!v && !IL_CODE.test(v); i.classList.toggle("bad", no);
    if (no) bad++; else if (v !== (i.getAttribute("value") || "")) { i.setAttribute("value", v); done.push([i.dataset.day, v]); }
  }
  if (done.length) {
    await ilPull(); const map = { ...st.load("ilPw", {}) };
    for (const [k, v] of done) if (v) map[k] = v; else delete map[k];
    st.save("ilPw", ilpw.mergeIlPw(map, {})); renderIl();
  }
  $("setIlMsg").textContent = bad ? "⚠️ ช่องสีแดงยังไม่ได้บันทึก · ใช้ตัวเลขหรือตัวอักษรอังกฤษ 3-20 ตัว" : "บันทึกแล้ว ✓ ทุกคอมใช้ได้เลย";
}
/** the codes as they are on the server now: another computer may have put them in since this page was opened */
const ilPull = () => Promise.race([auth.pull("ilPw").catch(() => {}), sleep(4000)]);
/** keep today's code: for every computer, or (staff) for this computer only */
function ilKeepCode(code) {
  const k = ilpw.dayKey();
  if (canShare()) st.save("ilPw", ilpw.mergeIlPw(st.load("ilPw", {}), { [k]: code }));
  else st.save("ilPwLocal", { [k]: code });
  log("บันทึกรหัส iLauncher ไว้ใช้ทั้งวันนี้แล้ว");
}
/** asks for today's code (wireless page) and keeps it. Nothing is done to any device */
async function ilCodeSet() {
  const v = await promptBox(`รหัส iLauncher ของวันนี้ (${new Date().toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "short" })})\nดูได้ที่หน้า IT Support หัวข้อ 20 · ใส่ครั้งเดียวใช้ได้ทั้งวัน` + (auth.me.role === "admin" ? "\nใส่ล่วงหน้าหลายวันได้ที่เมนู ตั้งค่า" : ""), "", ilToday() ? "ใส่รหัสใหม่แทนของเดิม" : "รหัสวันนี้", true);
  if (!v) return;
  if (!IL_CODE.test(v)) { wfSay("ยังไม่ได้บันทึก · รหัสต้องเป็นตัวเลขหรือตัวอักษรอังกฤษ 3-20 ตัว", true); return; }
  await ilPull(); ilKeepCode(v); renderIl(); wfSay(canShare() ? "บันทึกรหัส iLauncher วันนี้แล้ว ✓ ทุกคอมใช้ได้เลย" : "บันทึกรหัส iLauncher วันนี้แล้ว ✓ ใช้ได้ที่คอมนี้"); wifiDraw(true);
}
function renderIlBoard(code, left, now) {
  const box = $("homeIl");
  if (!box) return;
  const until = new Date(now.getFullYear(), now.getMonth(), now.getDate() + left - 1).toLocaleDateString("th-TH", { day: "numeric", month: "short" });
  const fix = canShare() ? "วางรายการสัปดาห์ใหม่ที่ ตั้งค่า" : "บอกเจ้าของให้วางรายการสัปดาห์ใหม่";
  const low = !left || left <= 2;
  box.replaceChildren(
    el("span", { class: "pin", "aria-hidden": "true", text: "📌" }),
    el("div", { class: "hd" }, el("b", { text: "📢 ประกาศ · รหัส iLauncher วันนี้" }), el("span", { text: now.toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short" }) })),
    code ? el("div", { class: "pw" }, el("b", { text: ilHomeShow ? code : "●".repeat(Math.min(code.length, 8)) }),
      el("button", { type: "button", "aria-pressed": String(ilHomeShow), text: ilHomeShow ? "🙈 ซ่อน" : "👁 กดโชว์", onclick: () => { ilHomeShow = !ilHomeShow; renderIl(); } }))
      : el("div", { class: "pw" }, el("span", { text: "ยังไม่มีรหัสของวันนี้" })),
    el("small", { class: low ? "low" : "", text: !left ? (code ? "" : "⚠️ " + fix) : low ? `⚠️ เปลี่ยนเองทุกวัน · เหลือรหัสถึง ${until} · ${fix}` : `เปลี่ยนเองทุกวัน · เหลือรหัสถึง ${until}` }));
}
/**
 * Quick taps on one spot: `input tap` started in the background every 0.12 s, so the taps land close together even
 * though each one is slow. This is the first way, the one that opened the password box on IN FD 07 (2026-12-18);
 * sendevent / raw touch writes were refused or too slow there, so they are gone.
 */
const quickTaps = (d, x, y, n, gap = "0.12") => d.sh(`for i in ${Array.from({ length: n }, (_, i) => i).join(" ")}; do input tap ${x} ${y} & sleep ${gap}; done; wait`);
/** Is this app a company launcher? By its name, or because somebody showed the way out of it (CT48 "Enterprise Launcher", owner 2026-12-29: its name does
 *  not say iLauncher). The apps shown are the first half of the keys of "ilTeach", so every computer knows them; ilNew = the one being shown right now */
let ilNew = "";
const ilShown = () => [...new Set([ilNew, ...Object.keys(st.load("ilTeach", {})).filter((k) => k.includes("|")).map((k) => k.split("|")[0])])].filter((p) => /^[\w.]+$/.test(p));
/** "Enterprise Launcher" of the CT48 (NW 07, log of 2026-12-29): it lies on top of Android's own home screen and never becomes the home app itself.
 *  Inside = it has a screen open (also below Flash Kit) and Android's home screen is not the one in front */
const IL_OVER = "com.urovo.enterprisemodeldesktop";
const IL_OVER_ASK = `dumpsys activity activities 2>/dev/null | grep -cE 'Hist +#.*${IL_OVER}/'`;
const ilHome = (home, open, top) => (+open > 0 && !IL_PLAIN.test(top) ? IL_OVER : home);
const IL = { test: (p) => /ilauncher/i.test(p || "") || p === IL_OVER || (!!p && ilShown().includes(p)) };
const ilGrep = () => `grep -iE '${["ilauncher", IL_OVER, ...ilShown()].join("|")}'`;
/** Android's own home apps: what a device shows once it is out, so never to be taken for a company launcher */
const IL_PLAIN = /^com\.(android|google|mediatek)\.[\w.]*launcher\d*$|^com\.android\.(settings|provision)$|^android$/i;
/** the home app of a device without a known launcher, when it may be one the page has not met yet */
const ilMaybe = ({ info: i }) => (!i.kiosk && !(i.il || []).length && i.home && !IL_PLAIN.test(i.home) ? i.home : "");
/** which iLauncher a device used last: a device can have both apps, and only its own one is to be opened again */
const ilWas = (serial, pkg) => { const m = st.load("ilWas", {}); if (pkg && m[serial] !== pkg) st.save("ilWas", { ...m, [serial]: pkg }); return m[serial] || ""; };
/** Must this device leave iLauncher before anything can be deleted? The iLauncher that is also the manager of the device (Device Owner) sets the
 *  company's "no file transfer" rule while it is in use, and that refuses every delete. It stays the manager outside too, so such a device is known
 *  either way: "in" = has to leave first, "out" = outside right now, deletes as it is, "" = deletes as it is anyway */
const ilNeed = ({ info: i }) => (i.kiosk ? (i.ban || i.delNo || (i.ilOwner && i.ban === undefined) ? "in" : "") : i.ilOwner && !i.ban ? "out" : "");
const IL_TILE = { in: ["ต้องออก iLauncher ก่อนลบ · ตอนลบ เว็บพาออกแล้วกลับเข้าให้เองได้"], out: ["ตอนนี้ออก iLauncher อยู่ · ลบได้เลย เสร็จแล้วกด ↩ กลับเข้า"] };
/** does deleting go by way of leaving iLauncher? What was chosen on its card, else: when it refuses inside */
const delOut = (d) => !!d.info.kiosk && (wifi.delWay.has(d.serial) ? wifi.delWay.get(d.serial) === "out" : ilNeed(d) === "in");
/** the same for many ticked devices at once: one that refuses inside always counts, also when "plain" was tried on its card */
const delMust = (d) => ilNeed(d) === "in" || delOut(d);
/** what the button with the count puts into the search box */
const IL_FIND = "ต้องออก iLauncher";
/** Where the device stands with iLauncher, reading only: the home app, the file restriction, who manages it, what is in front */
async function ilState(d) {
  const g = ilGrep();
  const p = (await d.sh(["cmd package resolve-activity --brief -c android.intent.category.HOME -a android.intent.action.MAIN 2>/dev/null | tail -1",
    "dumpsys user 2>/dev/null | grep -c no_usb_file_transfer", `cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | ${g}`,
    `pm list packages 2>/dev/null | ${g}`, `pm list packages -d 2>/dev/null | ${g}`, "dumpsys device_policy 2>/dev/null | grep -A 5 'Device Owner'",
    "dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|ResumedActivity:'", `cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER 2>/dev/null | ${g}`,
    `pm list packages -u 2>/dev/null | ${g}`, IL_OVER_ASK].join("; echo @@; "))).out.split("@@").map((x) => x.trim());
  if (p.length < 10) throw new Error("อ่านสถานะ iLauncher ไม่ครบ · ลองใหม่");
  const pk = (t) => [...t.matchAll(/package:([\w.]+)/g)].map((m) => m[1]).filter((x) => IL.test(x)), cs = (t) => [...t.matchAll(/[\w.]+\/[\w.$]+/g)].map((m) => m[0]).filter((c) => IL.test(c.split("/")[0])), at = (t) => (t.match(/([\w.]+)\/[\w.$]+/) || [])[1] || "";
  return { home: ilHome(at(p[0]), p[9], at(p[6])), ban: /^\d+$/.test(p[1]) ? +p[1] > 0 : null, comps: cs(p[2]), icons: cs(p[7]), pkgs: pk(p[3]), off: pk(p[4]), had: pk(p[8]),
    owner: (p[5].match(/package=([\w.]+)/) || [])[1] || "", top: at(p[6]) };
}
const ilLine = (s) => `หน้าหลัก ${s.home || "-"} · ข้อห้ามลบไฟล์ ${s.ban === null ? "อ่านไม่ได้" : s.ban ? "มี" : "ไม่มี"} · ผู้ดูแลเครื่อง ${s.owner || "ไม่มี"} · บนจอ ${s.top || "-"}`;
const ilKeep = (d, s) => { if (s.ban !== null) d.info.ban = s.ban; d.info.ilOwner = IL.test(s.owner); if (IL.test(s.home)) ilWas(d.serial, s.home); if (s.had.length) d.info.il = s.had; if (s.home) { d.info.home = s.home; d.info.kiosk = /kiosk/i.test(s.home) || IL.test(s.home); } };
/** Outside for sure: another home app, or the file restriction is gone. A home app that cannot be read (Android 6) proves nothing */
const ilOutside = (s, before) => (!!s.home && !IL.test(s.home)) || (!!before.ban && s.ban === false);
const ilInside = (s) => IL.test(s.home || s.top);
/** Did it really leave? The home app changed, or the file restriction is gone. Only the front app changed = "soft" (the Home key goes back in) */
async function ilLeft(d, before) {
  let s;
  for (let i = 0; i < 4; i++) {
    s = await ilState(d);
    if (ilOutside(s, before)) break;
    await sleep(1200);
  }
  ilKeep(d, s);
  log(`${label(d)}: iLauncher · หลังออก: ${ilLine(s)}`);
  if (ilOutside(s, before)) return "out";
  if (s.top && !IL.test(s.top)) return "soft";
  throw new Error("ยังอยู่ใน iLauncher (ออกไม่สำเร็จ) · กด 👆 สอนวิธีออก แล้วออกที่เครื่องเอง 1 ครั้งให้เว็บจำ");
}
/** Back into the company's iLauncher: open it, and make it the home app again when leaving had changed that. Turns nothing off.
 *  Once left, iLauncher is no longer listed as a home app: it is opened by its own icon, and lists itself again */
async function ilauncherEnter(d) {
  const say = (t) => log(`${label(d)}: iLauncher · ${t}`), before = await ilState(d), was = ilWas(d.serial);
  const one = (list) => [was, IL.test(before.owner) ? before.owner : "", ...before.comps.map((c) => c.split("/")[0]), ...before.pkgs].find((p) => p && list.includes(p));
  say("ก่อนกลับเข้า: " + ilLine(before));
  say(`แอป: ${before.had.join(", ") || "ไม่มี"} · ปิดอยู่: ${before.off.join(", ") || "-"} · หน้าหลักที่มี: ${before.comps.join(", ") || "-"} · ไอคอน: ${before.icons.join(", ") || "-"}`);
  const pkg = one(before.pkgs) || (before.had.includes(was) ? was : before.had[0]);
  if (!pkg) throw new Error("เครื่องนี้ไม่มีแอป iLauncher");
  if (!before.pkgs.includes(pkg)) say("ใส่แอปคืน: " + (await d.sh(`cmd package install-existing ${q(pkg)}`)).out.trim().slice(0, 120));
  if (before.off.includes(pkg)) { say("แอปถูกปิดอยู่ · เปิดคืน"); await d.sh(`pm enable ${q(pkg)}`); }
  const of = (list) => list.find((c) => c.startsWith(pkg + "/")), home = of(before.comps);
  let icon = of(before.icons);
  if (!home && !icon) icon = of((await ilState(d)).icons);      // it was switched on just now
  await d.sh("input keyevent 224");
  const r = await d.sh(`am start -a android.intent.action.MAIN -c android.intent.category.${home || !icon ? "HOME" : "LAUNCHER"} -n ${q(home || icon || pkg + "/.MainActivity")}`);
  if (/error|exception/i.test(r.out + r.err)) say("เปิดแอป: " + (r.out + " " + r.err).replace(/\s+/g, " ").trim().slice(0, 200));
  let s, set = false;
  for (let i = 0; i < 6; i++) {
    await sleep(1200);
    s = await ilState(d);
    if (ilInside(s) && IL.test(s.top)) break;
    const c = of(s.comps);
    if (!ilInside(s) && c && !set) {
      set = true;
      const o = await d.sh(`cmd package set-home-activity ${q(c)}`);
      say("ตั้งเป็นหน้าหลัก: " + ((o.out + " " + o.err).trim().slice(0, 160) || "-"));
    } else if (ilInside(s)) await d.sh("input keyevent 3");
  }
  ilKeep(d, s);
  say("หลังกลับเข้า: " + ilLine(s));
  if (!ilInside(s)) {
    say("บนจอตอนนี้: " + (ilWords(await readScreen(d)) || "-"));
    throw new Error(IL.test(s.top) ? "เปิดแอป iLauncher ให้แล้ว · กดต่อที่จอเครื่องให้จบ" : "ยังไม่กลับเข้า iLauncher · เปิดแอป iLauncher ที่เครื่องเอง");
  }
  if (IL.test(s.owner) && s.ban === false) say("⚠️ เข้าแล้ว แต่ข้อห้ามของบริษัทยังไม่กลับมา · ดูที่เครื่องอีกครั้ง");
  cards.tell(d.serial, "ilin"); return s;
}
/** What is on screen, for the log: never what is typed (input boxes, and lines of digits only, are left out) */
const ilWords = (ns) => [...new Set(ns.filter((n) => !/EditText/.test(n.cls) && !n.pass).map((n) => (n.text || n.desc).slice(0, 40)).filter((t) => t && !/^[\d\s*•.]{3,}$/.test(t)))].slice(0, 14).join(" · ");
/** What was shown or found by trying is kept per iLauncher app and screen size: the two iLauncher apps on the K3S leave in different ways */
const ilKey = (pkg, size) => (pkg && pkg !== "com.idata.ilauncher" ? pkg + "|" : "") + size;
/** One iLauncher app can look different from one build to the next (owner 2026-12-25: what was shown on one K3S misses on another kind), so several
 *  ways are kept: the entry itself is the newest one (all that a page from before this reads), the others are in its "more" */
const IL_WAYS = 5;
const ilWays = (key) => { const t = st.load("ilTeach", {})[key]; return t ? [t, ...(t.more || [])].map(({ more, ...w }) => w) : []; };
const ilNear = (a, b) => (a.name && a.name === b.name) || Math.hypot(a.x - b.x, a.y - b.y) < 40;
const ilPath = (a = [], b = []) => a.length === b.length && a.every((p, i) => ilNear(p, b[i]));
/** shown again for the same kind: takes the place of the old one */
const ilSame = (a, b) => (!a.ver || !b.ver || a.ver === b.ver) && (a.open && b.open ? ilNear(a.open, b.open) : !a.open && !b.open && ilPath(a.menu, b.menu)) && ilPath(a.after, b.after);
/** The ways for this device, best first: the one that worked on it last, then those shown on the same version, then the rest; one that opened the
 *  box here but did not lead out goes last. Which one worked is kept on this computer only ("ilWay": serial -> id, "!" in front = did not lead out) */
const ilOrder = (d, key, ver) => {
  const last = st.load("ilWay", {})[d.serial] || "", rank = (w) => (w.id && last === w.id ? 0 : w.id && last === "!" + w.id ? 9 : w.ver && w.ver === ver ? 1 : w.ver ? 3 : 2);
  return ilWays(key).map((w, i) => [rank(w), i, w]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
};
const ilWorked = (d, w, yes) => { if (w && w.id) st.save("ilWay", { ...st.load("ilWay", {}), [d.serial]: (yes ? "" : "!") + w.id }); };
const ilVer = async (d, pkg) => (pkg ? ((await d.sh(`dumpsys package ${q(pkg)} 2>/dev/null | grep -m1 versionName`)).out.split("=")[1] || "").trim().slice(0, 40) : "");
/** Names under app icons on iLauncher's home screen (not the clock, the date or the SN / IP bar) */
const ilLabels = (ns, W, H) => ns.filter((n) => (n.text || n.desc) && !/EditText/.test(n.cls) && n.w > 0 && n.w <= W * 0.34 && n.y > H * 0.35 && !/\d{1,2}:\d{2}|20\d\d|\b(SN|IP)\b/i.test(n.text + " " + n.desc));
/** The app whose icon is at this spot. The picture itself has no name and says nothing about being tappable; its name is right below it
 *  (Area02, 2026-12-25: the spot kept from another K3S was the picture of Phone) */
const ilIconAt = (ns, x, y, W, H) => { const n = ilLabels(ns, W, H).find((l) => Math.abs(l.x - x) <= Math.max(l.w / 2, W * 0.1) && l.y - y <= H * 0.11 && y - l.y <= l.h / 2 + 4); return n ? n.text || n.desc : ""; };
/** The empty place a person taps: under the last row of icons, above the bar with SN and IP. It is lower on a device with more icons. null = no room */
const ilBlank = (ns, W, H) => {
  const pics = ns.filter((n) => /ImageView/.test(n.cls) && n.w > 0 && n.w <= W * 0.34 && n.y > H * 0.35 && n.y < H * 0.9), low = Math.max(0, ...[...ilLabels(ns, W, H), ...pics].map((l) => l.y + l.h / 2)); if (!low) return null;
  const bar = ns.filter((n) => /\b(SN|IP)\b\s*[:：]/i.test(n.text) && n.h > 0 && n.y - n.h / 2 > low).map((n) => n.y - n.h / 2), end = bar.length ? Math.min(...bar) : H * 0.93;
  return end - low >= 40 ? { x: Math.round(W / 2), y: Math.round((low + end) / 2) } : null;
};
const ilPkgOf = (s) => (IL.test(s.home) ? s.home : IL.test(s.top) ? s.top : s.pkgs[0] || "");
/** After the password: iLauncher shows its menu (Add Application / iLauncher Settings / Configuration / Exit iLauncher) */
async function ilauncherExit(d) {
  const say = (t) => log(`${label(d)}: iLauncher · ${t}`);
  const screen = async () => { for (let i = 0; i < 4; i++) { const n = await readScreen(d); if (n.length) return n; await sleep(700); } return []; };
  let nodes = [];
  for (let i = 0; i < 3; i++) { nodes = await screen(); if (nodes.some((n) => /exit\s*i?launcher|ออกจาก\s*ilauncher/i.test(n.text + " " + n.desc))) break; await sleep(800); }
  let ex = nodes.find((n) => /exit\s*i?launcher|ออกจาก\s*ilauncher/i.test(n.text + " " + n.desc));
  if (!ex) {
    // the menu (K3S photo 2026-12-20): Add Application to Desktop · iLauncher Settings · Configuration Import/Export
    // · Exit iLauncher, one under the other. When the last row's name is not read, it sits one row below Configuration.
    const row = (re) => nodes.find((n) => re.test(n.text + " " + n.desc) && n.w > 0);
    const set = row(/ilauncher\s*settings/i), conf = row(/configuration|import\s*\/?\s*export/i);
    if (set && conf && conf.y > set.y) ex = { x: set.x, y: Math.round(conf.y + (conf.y - set.y)), text: "(แถวใต้ Configuration)" };
  }
  if (!ex && d.info.home === IL_OVER) ex = nodes.find((n) => /^\s*(exit|quit|ออกจาก|ออก\s*$)/i.test(n.text || n.desc) && n.w > 0);
  if (!ex) { say("ไม่เจอเมนู Exit iLauncher · บนจอ: " + (ilWords(nodes) || "-")); throw new Error("เข้าได้แล้ว แต่ไม่เจอเมนู Exit iLauncher · กด 👆 สอนวิธีออก แล้วออกที่เครื่องเอง 1 ครั้งให้เว็บจำ"); }
  // the row is wider than its text: tap the middle of the text, which is inside the row whatever the screen size
  say(`กด Exit iLauncher ที่ ${ex.x},${ex.y}`);
  await d.sh(`input tap ${ex.x} ${ex.y}`);
  await sleep(1800);
  nodes = await screen();
  // a "are you sure" box after Exit: press its OK / Confirm (never Cancel)
  const yes = nodes.find((n) => /^(ok|confirm|yes|exit|ยืนยัน|ตกลง|ใช่|ออก)$/i.test(n.text) && n.w > 0);
  if (yes && nodes.some((n) => /^(cancel|no|ยกเลิก)$/i.test(n.text))) { say(`กด ${yes.text} ยืนยันการออก`); await d.sh(`input tap ${yes.x} ${yes.y}`); await sleep(1800); nodes = await screen(); }
  const top = ((await topActivity(d).catch(() => "")).match(/([\w.]+)\/[\w.$]+/) || [])[1] || "?";
  say(`หลังออก หน้าจอ: ${top} · ${[...new Set(nodes.map((n) => n.text).filter(Boolean))].slice(0, 8).join(" · ")}`);
  if (/ilauncher/i.test(top) && nodes.some((n) => /exit\s*i?launcher|ออกจาก\s*ilauncher/i.test(n.text + " " + n.desc))) throw new Error("กด Exit แล้วเมนูยังอยู่ · กดที่เครื่องเอง");
  return top;
}
/* The two iLaunchers ask for the code in different ways. com.idata.ilauncher: quick taps on the clock, the code, then a menu with "Exit iLauncher".
   com.android.app.ilauncher (AREA12, log of 2026-12-24 14:17): its menu "Setting · Exit" comes first, Exit asks for the code, and Confirm leaves at once */
const ilItem = (ns, exit) => ns.find((n) => (exit ? /^(exit|ออก)$/i : /^(settings?|ตั้งค่า)$/i).test(n.text || n.desc) && n.w > 0);
const ilMenu = (ns) => !!(ilItem(ns, true) && ilItem(ns, false));
/** The CT48's Enterprise Launcher has another menu (log of 2026-12-29 13:01): Admin settings · Device information · Launched. Admin settings asks for the code */
const ilAdmin = (ns) => ns.find((n) => /^admin(istrator)?\s*settings?$/i.test((n.text || n.desc).trim()) && n.w > 0);
const ilOn = (n, p) => n.w > 0 && Math.abs(n.x - p.x) <= n.w / 2 && Math.abs(n.y - p.y) <= n.h / 2;
/** Open that menu and press Exit (or Setting): the way a person showed, else the Menu key, else a button without a name at the top. Returns what is on screen then */
async function ilMenuPress(d, nodes, screen, path, exit, W, H, say, over) {
  const open = over ? (ns) => !!ilAdmin(ns) : ilMenu;
  const press = async (cmd) => { await d.sh(cmd); await sleep(1000); nodes = await screen(); return open(nodes); };
  const go = async () => {
    if (open(nodes)) return true;
    for (const p of path) {
      const named = p.name && nodes.find((n) => n.w > 0 && nodeKey(n).slice(0, 40) === p.name), other = !named && nodes.find((n) => (n.text || n.desc) && n.w < W * 0.6 && ilOn(n, p)), at = named || p;
      if (other) { say(`จุดที่สอนไว้ ${p.x},${p.y} ตอนนี้เป็น "${(other.text || other.desc).slice(0, 30)}" · ไม่จิ้ม กันเปิดแอปผิด`); break; }
      say(`เปิดเมนูตามที่สอน: ${p.hold ? "กดค้าง" : "แตะ"} ${at.x},${at.y}`);
      if (await press(p.hold ? `input swipe ${at.x} ${at.y} ${at.x} ${at.y} ${p.hold}` : `input tap ${at.x} ${at.y}`)) return true;
    }
    if (over) return false;      // only what was shown, no guessing
    say("เปิดเมนู: กดปุ่ม Menu");
    if (await press("input keyevent 82")) return true;
    const bare = nodes.filter((n) => n.click && !n.text && !n.desc && n.w > 0 && n.w < W * 0.25 && n.y < H * 0.25 && !nodes.some((m) => (m.text || m.desc) && ilOn(n, m))).sort((a, b) => b.x - a.x).slice(0, 3);
    for (const n of bare) {
      say(`เปิดเมนู: แตะปุ่มที่ไม่มีชื่อ ${n.x},${n.y}`);
      if (await press(`input tap ${n.x} ${n.y}`)) return true;
      await press("input keyevent 4");
    }
    return false;
  };
  if (!(await go())) { say(`ไม่เจอเมนู ${over ? "Admin settings" : "Setting · Exit"} · บนจอ: ` + (ilWords(nodes) || "-")); return nodes; }
  const it = over ? ilAdmin(nodes) : ilItem(nodes, exit);
  say(`เมนูขึ้นแล้ว · กด ${it.text || it.desc} ที่ ${it.x},${it.y}`);
  await d.sh(`input tap ${it.x} ${it.y}`); await sleep(1200);
  return screen();
}
/**
 * "สอนจุดแตะ" (owner 2026-12-20: "I tap, you watch and copy"): the person does the whole thing on the device by hand:
 * taps until the password box opens, types the code on the keypad, presses Confirm, then Exit iLauncher. The page only
 * watches: the touches (getevent, read only) and, every moment, whether the box / the menu is on screen. It keeps, per
 * screen size (shared setting "ilTeach"):
 *   open  — where, how many and how fast the taps that opened the box were
 *   ok    — where Confirm was pressed (used only when the button's name cannot be read)
 *   after — every tap after the box closed (Exit iLauncher and anything after), with the wait before it
 *   menu  — instead of open: the taps that opened the menu "Setting · Exit" (the other iLauncher), Exit itself is found by its name
 * Nothing typed is kept: key presses are not recorded, and taps while the box is open (field, on-screen keyboard)
 * are dropped except the last one (Confirm).
 */
async function teachIl(d) {
  const say = (t) => log(`${label(d)}: สอนจุดแตะ · ${t}`);
  let first = await ilState(d);
  if (!ilPkgOf(first) && first.home) {
    if (IL_PLAIN.test(first.home)) throw new Error(`หน้าหลักของเครื่องนี้เป็นของ Android เอง (${first.home}) ไม่มีอะไรให้ออก · ถ้าเคยออกไว้ ให้กลับเข้าที่เครื่องก่อน แล้วสอนใหม่`);
    ilNew = first.home; say(`หน้าหลักที่เว็บยังไม่รู้จัก: ${ilNew}`); first = await ilState(d);
  }
  const pkg = ilPkgOf(first), ver = await ilVer(d, pkg);
  say(`ก่อนเริ่ม: ${ilLine(first)} · iLauncher รุ่น ${ver || "-"}`);
  const sz = [...(await d.sh("wm size")).out.matchAll(/(\d+)x(\d+)/g)].pop();
  const W = sz ? +sz[1] : 480, H = sz ? +sz[2] : 854;
  const caps = (await d.sh("getevent -lp 2>/dev/null")).out;
  // each input device has its own range: scale a touch by the range of the device it came from
  const devs = [];
  for (const blk of caps.split(/(?=add device)/)) {
    const dev = (blk.match(/add device \d+:\s*(\S+)/) || [])[1];
    const mx = parseInt((blk.match(/ABS_MT_POSITION_X[^\n]*max (\d+)/) || [])[1], 10), my = parseInt((blk.match(/ABS_MT_POSITION_Y[^\n]*max (\d+)/) || [])[1], 10);
    if (dev && mx && my) devs.push({ dev, sx: W / (mx + 1), sy: H / (my + 1), mx, my, f: `/data/local/tmp/idt-ilev${devs.length}.bin` });
  }
  if (!devs.length) throw new Error("อ่านจอสัมผัสของเครื่องนี้ไม่ได้ · สอนจุดแตะไม่ได้");
  // the raw touch records straight from the touch screen with cat: getevent holds its output back and loses the
  // last part when stopped (2026-12-21: 2 of about 10 taps kept). Record size: 24 bytes for 64-bit programs, else 16.
  const rec = /64/.test((await d.sh("getprop ro.product.cpu.abi")).out) ? 24 : 16;
  say("จอสัมผัส: " + devs.map((v) => `${v.dev} ${v.mx}x${v.my}`).join(" · ") + ` · จอภาพ ${W}x${H} · ${rec} ไบต์`);
  const under = (ns, x, y) => ns.filter((n) => n.w > 0 && nodeKey(n) && n.w < W * 0.95 && Math.abs(n.x - x) <= n.w / 2 && Math.abs(n.y - y) <= Math.max(20, n.h / 2)).sort((p, q) => p.w * p.h - q.w * q.h)[0];
  const isBox = (ns) => ns.some((n) => IL_PW.test(n.text) || n.pass) || (ns.some((n) => /EditText/.test(n.cls)) && ns.some((n) => /^(confirm|cancel|ยืนยัน|ยกเลิก)$/i.test(n.text)));
  const pids = (await d.sh(devs.map((v) => `rm -f ${v.f}; cat ${v.dev} > ${v.f} 2>/dev/null & echo $!`).join("; "))).out.match(/\d+/g) || [];
  setStatus(d, { title: "ทำที่เครื่องเองจนจบ · เว็บกำลังดู", big: "👆" });
  say("เริ่มดู: ทำที่เครื่องเองจนจบ (เปิดกล่องรหัส → พิมพ์รหัส → Confirm → จนออก) · หลังกล่องขึ้น แต่ละขั้นเว้นสัก 2 วิ · รอได้ 3 นาที");
  // snapshots: how many bytes each file had once a screen was read, so every touch can be matched to the last screen read before it
  // (a touch during the reading may already have changed what was read)
  const snaps = [];
  let boxSeen = false, quiet = 0, lastSize = -1, shown = "";
  const until = Date.now() + 180000;
  const sizes = async () => (await d.sh(devs.map((v) => `stat -c %s ${v.f} 2>/dev/null || echo 0`).join("; "))).out.match(/\d+/g).map(Number);
  try {
    while (Date.now() < until) {
      await sleep(400);
      const before = await sizes();
      const nodes = await readScreen(d);
      const top = ((await topActivity(d).catch(() => "")).match(/([\w.]+)\/[\w.$]+/) || [])[1] || "";
      const box = isBox(nodes);
      if (nodes.length) snaps.push({ at: await sizes(), nodes, box });
      if (box) boxSeen = true;
      // the way out differs between iLauncher versions: every screen passed goes to the log, never what is typed
      const now = box ? "กล่องใส่รหัส" : nodes.length ? `${top || "?"} · ${ilWords(nodes)}` : "";
      if (now && now !== shown) { shown = now; say("จอ: " + now); }
      const total = before.reduce((p, q) => p + q, 0);
      quiet = total !== lastSize ? 0 : quiet + 1;
      lastSize = total;
      // done: it really left iLauncher after the box was used, or a while with no touch once the box has gone
      // (one iLauncher goes through Settings on the way out, so another app in front is not the end yet)
      if (boxSeen && !box && nodes.length) { if (ilOutside(await ilState(d), first)) break; }
      if (boxSeen && !box && quiet >= 6) break;
    }
  } finally { await d.sh(`kill ${pids.join(" ") || 0} 2>/dev/null`).catch(() => {}); }
  const last = await ilState(d);
  ilKeep(d, last);
  say("ตอนจบ: " + ilLine(last));
  // read the records: x, y, finger down / up, with the byte place in the file
  const taps = [];
  for (const [i, v] of devs.entries()) {
    const buf = await d.pull(v.f).catch(() => new Uint8Array());
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let x = 0, y = 0, down = false, from = 0;
    for (let o = 0; o + rec <= buf.byteLength; o += rec) {
      const tsec = rec === 24 ? Number(dv.getBigInt64(o, true)) + Number(dv.getBigInt64(o + 8, true)) / 1e6 : dv.getInt32(o, true) + dv.getInt32(o + 4, true) / 1e6;
      const type = dv.getUint16(o + rec - 8, true), code = dv.getUint16(o + rec - 6, true), val = dv.getInt32(o + rec - 4, true);
      if (type === 3 && code === 53) x = val * v.sx;
      else if (type === 3 && code === 54) y = val * v.sy;
      else if ((type === 1 && code === 330 && val === 1) || (type === 3 && code === 57 && val !== -1)) { if (!down) from = tsec; down = true; }
      else if (down && ((type === 1 && code === 330 && val === 0) || (type === 3 && code === 57 && val === -1))) {
        down = false;
        taps.push({ x: Math.round(x), y: Math.round(y), t: tsec, dev: i, off: o, held: Math.round((tsec - from) * 1000) });
      }
    }
  }
  await d.sh(devs.map((v) => `rm -f ${v.f}`).join("; ")).catch(() => {});
  taps.sort((p, q) => p.t - q.t);
  // the screen just before a touch (last one read to the end before its bytes were written) and just after it
  const snapIdx = (p) => { let k = -1; snaps.forEach((q, i) => { if (q.at[p.dev] <= p.off) k = i; }); return k; };
  for (const p of taps) {
    const k = p.k = snapIdx(p), pre = snaps[k], post = snaps[k + 1];
    p.box = !!(pre && pre.box);
    const u0 = (pre && under(pre.nodes, p.x, p.y)) || (post && under(post.nodes, p.x, p.y));
    p.name = u0 ? nodeKey(u0).slice(0, 40) : "";
    p.icon = !!(pre && pre.nodes.some((n) => (n.click || nodeKey(n)) && n.w > 0 && n.w < W * 0.6 && Math.abs(n.x - p.x) <= n.w / 2 && Math.abs(n.y - p.y) <= n.h / 2)) || !!(pre && !pre.box && ilIconAt(pre.nodes, p.x, p.y, W, H));
  }
  // only the count: the taps while the box was open may be the on-screen keyboard (the code), never logged
  say(`จับได้ ${taps.length} แตะ`);
  if (!boxSeen) throw new Error(taps.length ? `จิ้ม ${taps.length} ครั้งแล้วเว็บยังไม่เห็นกล่องรหัส · ลองสอนใหม่` : "ไม่เห็นการจิ้มที่จอ · ลองสอนใหม่");
  const keep = async (t, how) => {
    await Promise.race([auth.pull("ilTeach").catch(() => {}), sleep(4000)]);      // another kind may have been shown on another computer meanwhile
    const key = ilKey(pkg, W + "x" + H), w = { ...t, id: Date.now().toString(36), ...(ver ? { ver } : {}) }, more = ilWays(key).filter((o) => !ilSame(o, w)).slice(0, IL_WAYS - 1);
    st.save("ilTeach", { ...st.load("ilTeach", {}), [key]: { ...w, ...(more.length ? { more } : {}) } });
    ilWorked(d, w, true); t.kinds = more.length + 1;
    say(`จำแล้ว (${pkg || "iLauncher"} รุ่น ${ver || "-"} จอ ${W}x${H} · จำไว้ทั้งหมด ${t.kinds} แบบ) · ${how} · Confirm: ${t.ok ? t.ok.x + "," + t.ok.y + (t.ok.name ? " " + t.ok.name : "") : "-"} · หลังจากนั้น: ${t.after.map((p) => `${p.name || "?"} ${p.x},${p.y} (รอ ${p.wait} วิ)`).join(" → ") || "-"}`);
    return t;
  };
  const waits = (l, t0) => l.map((p, i) => ({ x: p.x, y: p.y, name: p.name, wait: +Math.min(5, Math.max(1, p.t - (i ? l[i - 1].t : t0 ?? p.t - 2))).toFixed(1) }));
  // The menu "Setting · Exit" was on screen before the box: keep only what opened that menu. Every tap from the box on is typing (switching the
  // keyboard to numbers too) and is dropped, except Confirm
  const kb = snaps.findIndex((q) => q.box), km = snaps.findIndex((q, i) => i < kb && ilMenu(q.nodes));
  if (km >= 0) {
    const ex = ilItem(snaps[km].nodes, true), early = taps.filter((p) => p.k < kb);
    let cut = early.length;
    for (let i = early.length - 1; i >= 0; i--) if (ilOn(ex, early[i])) { cut = i; break; }
    if (!cut && early.length === 1 && early[0].k < km) cut = 1;      // made before the menu was there: it opened it
    const menu = early.slice(0, cut).slice(-3).map((p) => { const u = p.k >= 0 && under(snaps[p.k].nodes, p.x, p.y); return { x: p.x, y: p.y, name: u ? nodeKey(u).slice(0, 40) : "", ...(p.held > 450 ? { hold: Math.min(3000, p.held) } : {}) }; });
    const typed = taps.filter((p) => p.box), ok = typed.filter((p) => /^(confirm|ยืนยัน|ok|ตกลง)$/i.test(p.name)).pop() || typed[typed.length - 1];
    const rest = ok ? taps.slice(taps.indexOf(ok) + 1).filter((p) => !p.box) : [];
    return keep({ menu, ok: ok ? { x: ok.x, y: ok.y, name: ok.name } : null, after: waits(rest, ok && ok.t), at: new Date().toISOString().slice(0, 10) },
      `เมนู Setting · Exit: เปิดด้วย ${menu.map((p) => `${p.hold ? "กดค้าง" : "แตะ"} ${p.x},${p.y}${p.name ? " " + p.name : ""}`).join(" → ") || "ปุ่มเครื่อง (ไม่เห็นการแตะ)"}`);
  }
  // The same menu, closed again before the screen was read (3 of 6 rounds in the log of 2026-12-24): a few single taps and then the box. Only the
  // first one is kept (it opened the menu); the others are Exit or already typing. ilMenuPress looks for Exit by its name anyway
  const lead = taps.filter((p) => p.k < kb), quick = lead.some((p, i) => i > 1 && p.t - lead[i - 2].t < 3 && Math.hypot(p.x - lead[i - 2].x, p.y - lead[i - 2].y) < 70);
  if (pkg && pkg !== "com.idata.ilauncher" && kb > 0 && lead.length > 1 && !quick) {
    const { x, y, name, held } = lead[0], ok = taps.filter((p) => p.box && /^(confirm|ยืนยัน|ok|ตกลง)$/i.test(p.name)).pop(), hold = held > 450 ? { hold: Math.min(3000, held) } : {};
    // Enterprise Launcher is not left by the code itself: what was tapped after the box had closed is kept too (nothing typed: the box was still there then)
    const end = ok || taps.filter((p) => p.box).pop(), after = pkg === IL_OVER && end ? waits(taps.slice(taps.indexOf(end) + 1).filter((p) => !p.box), end.t) : [];
    return keep({ menu: [{ x, y, name, ...hold }], ok: ok ? { x: ok.x, y: ok.y, name: ok.name } : null, after, at: new Date().toISOString().slice(0, 10) }, `${pkg === IL_OVER ? "เมนู Admin settings" : "เมนูปิดไวกว่าที่เว็บอ่านจอ"} · เปิดด้วย ${hold.hold ? "กดค้าง" : "แตะ"} ${x},${y}${name ? " " + name : ""}`);
  }
  // The screen is read only every 1–2 s, so "was the box showing" is late: sort the taps by what they look like.
  //   exit    — the first tap on Exit iLauncher / ออกจาก iLauncher (by the name under the finger)
  //   Confirm — the tap on Confirm / ยืนยัน / OK, else the last tap before exit
  //   opening — the biggest run of quick taps (under 1.5 s apart, within 70 px of each other) before Confirm
  let ei = taps.findIndex((p) => /exit\s*i?launcher|ออกจาก/i.test(p.name));
  let ci = taps.reduce((k, p, i) => ((ei < 0 || i < ei) && /^(confirm|ยืนยัน|ok|ตกลง)$/i.test(p.name) ? i : k), -1);
  if (ci < 0 && ei > 0) ci = ei - 1;
  if (ci < 0) taps.forEach((p, i) => { if (p.box) ci = i; });
  const pre = taps.slice(0, ci < 0 ? taps.length : ci);
  // the opening comes before any typing: the first run says where, the longest run on that same place how many. Runs on an app icon or
  // made in the box are not it (digits next to each other on the keyboard look like a run too)
  const runs = [];
  for (const p of pre) {
    const run = runs[runs.length - 1], q = run && run[run.length - 1];
    if (q && p.t - q.t < 1.5 && Math.hypot(p.x - run[0].x, p.y - run[0].y) < 70) run.push(p); else runs.push([p]);
  }
  const good = runs.filter((l) => l.length >= 3 && l.filter((p) => p.box || p.icon).length <= l.length / 2);
  const open = good.filter((l) => Math.hypot(l[0].x - good[0][0].x, l[0].y - good[0][0].y) < 70).sort((p, q) => q.length - p.length)[0] || runs.slice().sort((p, q) => q.length - p.length)[0] || [];
  if (open.length < 3) throw new Error(`จับการจิ้มเปิดกล่องได้ ${open.length} ครั้ง · เว็บดูไม่ทันว่ากล่องขึ้นมาได้ยังไง · ลองสอนใหม่ เว้นแต่ละขั้นราว 2 วิ`);
  if (ci >= 0 && ci <= taps.indexOf(open[open.length - 1])) ci = -1;
  const ok = ci >= 0 ? taps[ci] : null;
  const after = ok ? taps.slice(ci + 1) : (ei >= 0 ? taps.slice(ei) : []);
  const mid = (a) => a.slice().sort((p, q) => p - q)[Math.floor(a.length / 2)];
  const gaps = open.slice(1).map((p, i) => p.t - open[i].t);
  const t = {
    open: { x: Math.round(mid(open.map((p) => p.x))), y: Math.round(mid(open.map((p) => p.y))), n: open.length, gap: +mid(gaps).toFixed(2) },
    ok: ok ? { x: ok.x, y: ok.y, name: ok.name } : null,
    after: waits(after, ok ? ok.t : null),
    at: new Date().toISOString().slice(0, 10)
  };
  if (!good.length) throw new Error("จุดที่จับได้ทับไอคอนแอปหรืออยู่ในกล่องรหัส ใช้เปิดกล่องไม่ได้ · ยังไม่จำ · ลองสอนใหม่ จิ้มตรงที่ว่างใต้ไอคอน");
  return keep(t, `เปิดกล่อง: แตะ ${t.open.x},${t.open.y} ${t.open.n} ครั้ง ห่าง ${t.open.gap} วิ`);
}
async function ilauncherAdvanced(d, pass, state, exit) {
  const say = (t) => log(`${label(d)}: iLauncher · ${t}`), pkg = ilPkgOf(state);
  // uiautomator gives nothing while the screen is still moving: try again a few times before deciding
  const screen = async () => { for (let i = 0; i < 4; i++) { const n = await readScreen(d); if (n.length) return n; await sleep(700); } return []; };
  const btn = (ns, re) => ns.find((n) => re.test(n.text) && n.w > 0);
  const has = (ns) => ns.some((n) => IL_PW.test(n.text) || n.pass) || (ns.some((n) => /EditText/.test(n.cls)) && !!btn(ns, /^(confirm|cancel|ยืนยัน|ยกเลิก)$/i));
  await d.sh("input keyevent 224");
  await sleep(600);
  // the taps belong on iLauncher's own home screen, never on the app that happens to be open
  if (IL.test(state.home) && state.top && !IL.test(state.top)) { say(`บนจอเป็น ${state.top} · กด Home กลับหน้าหลักก่อน`); await d.sh("input keyevent 3"); await sleep(1500); }
  let nodes = await screen();
  const sz = [...(await d.sh("wm size")).out.matchAll(/(\d+)x(\d+)/g)].pop(), W = sz ? +sz[1] : 480, H = sz ? +sz[2] : 854, key = ilKey(pkg, W + "x" + H);
  const ver = await ilVer(d, pkg), ways = ilOrder(d, key, ver);
  const own = st.load("ilWay", {})[d.serial] === "auto";      // here the page found the place itself: do that again, not what was shown elsewhere
  if (own) ways.length = 0;
  state.way = ways[0];
  // a launcher known only from being shown: nothing is tried by guessing on it
  if (!ways.length && pkg && !/ilauncher/i.test(pkg)) throw new Error("ยังไม่เคยสอนวิธีออกของจอขนาดนี้ · กด 👆 สอนวิธีออก 1 ครั้ง");
  let wrong = false;      // a spot that is an app on this device
  /** Did the taps open an app? Then back to iLauncher at once: more taps would only land in that app. Returns its name */
  const strayed = async () => {
    const top = ((await topActivity(d)).match(/([\w.]+)\/[\w.$]+/) || [])[1] || "";
    if (!top || IL.test(top)) return "";
    say(`จิ้มแล้วเปิดแอป ${top} · หยุดจิ้ม กลับหน้าหลัก`);
    await d.sh("input keyevent 3"); await sleep(1500); nodes = await screen(); return top;
  };
  // the spot, count and pace the person showed: only that many taps, so none lands after the box opens (a tap outside the box closes it).
  // Returns "" when the box is there, else why it is not
  const tapWay = async (taught) => {
    const onIcon = nodes.find((n) => n.w > 0 && n.w < W * 0.6 && (n.click || (nodeKey(n) && !/\d{1,2}:\d{2}|20\d\d/.test(nodeKey(n)))) && Math.abs(n.x - taught.x) <= n.w / 2 && Math.abs(n.y - taught.y) <= n.h / 2);
    const icon = onIcon ? nodeKey(onIcon) : ilIconAt(nodes, taught.x, taught.y, W, H);
    if (icon) { wrong = true; return `จุดที่สอนไว้ (${taught.x},${taught.y}) ทับ "${icon}" ไม่จิ้มกันเปิดแอปผิด`; }
    const gap = Math.min(1, Math.max(0.12, taught.gap || 0.2)).toFixed(2);
    say(`แตะตามที่สอนไว้: ${taught.x},${taught.y} · ${taught.n} ครั้ง · ห่าง ${gap} วิ`);
    for (const n of [...new Set([taught.n, taught.n + 1, taught.n - 1, taught.n + 2].filter((k) => k > 0))]) {
      await quickTaps(d, taught.x, taught.y, n, gap);
      await sleep(1000);
      nodes = await screen();
      say(`แตะ ${n} ครั้ง · ${has(nodes) ? "หน้าใส่รหัสขึ้นแล้ว" : "ยังไม่ขึ้น"}`);
      if (has(nodes)) return "";
      // a single slow tap on the clock opens Date & time: go back to the home screen and try the next count
      if (nodes.some((n) => /date\s*&\s*time|วันที่และเวลา/i.test(n.text))) { say("เปิดหน้า Date & time · กดกลับ"); await d.sh("input keyevent 4"); await sleep(800); }
      else { const app = await strayed(); if (app) { wrong = true; return `จุดที่สอนไว้ (${taught.x},${taught.y}) เปิดแอป ${app} ในเครื่องนี้`; } }
      await sleep(2500);
    }
    return "แตะตามที่สอนแล้วหน้าใส่รหัสไม่ขึ้น";
  };
  /** the menu "Setting · Exit"; true = left without asking for the code */
  const menuWay = async (path) => {
    nodes = await ilMenuPress(d, nodes, screen, path, exit, W, H, say, pkg === IL_OVER);
    state.viaExit = exit && has(nodes) && pkg !== IL_OVER;      // that one still has to be left after the code
    return !has(nodes) && exit && ilOutside(await ilState(d), state) && (state.viaExit = true);
  };
  if (!has(nodes)) {
    let why = "";
    for (const [i, w] of ways.entries()) {
      if (i) {      // back to iLauncher's own home screen before the next way
        if (IL.test(state.home)) { await d.sh("input keyevent 3"); await sleep(1500); }
        nodes = await screen();
      }
      if (ways.length > 1) say(`ใช้วิธีที่สอนไว้ แบบที่ ${i + 1}/${ways.length} (สอนกับรุ่น ${w.ver || "?"} · เครื่องนี้รุ่น ${ver || "?"})`);
      state.way = w;
      if (w.open) why = await tapWay(w.open);
      else { if (await menuWay(w.menu || [])) return ""; why = has(nodes) ? "" : "เปิดเมนู Exit ของ iLauncher ไม่ได้"; }
      if (!why) break;
      say(why);
    }
    const auto = !ways.length || (why && /ilauncher/i.test(pkg) && (wrong || pkg === "com.idata.ilauncher"));
    if (why && !auto) throw new Error(`${why} · เครื่องนี้น่าจะเป็น iLauncher อีกแบบ (รุ่น ${ver || "?"}) · กด 👆 สอนวิธีออก 1 ครั้ง เว็บจำแยกให้ ไม่ทับแบบเดิม`);
    if (!ways.length && (ilMenu(nodes) || (pkg && pkg !== "com.idata.ilauncher")) && (await menuWay([]))) return "";
    if (has(nodes)) say("หน้าใส่รหัสขึ้นแล้ว");
    else {
      state.way = undefined; state.viaExit = false;      // what was shown is for another kind: Exit is found by its name
      // IN FD 07 video (2026-12-18): taps on the clock line (240,180 on 480x800) opened the box, but the next taps
      // closed it again (a tap outside the box closes it). So tap an exact count, check, and go one higher; the count
      // that works is kept for next time. Other spots tried that day opened nothing.
      const txt = nodes.filter((n) => n.text && n.w > 0 && n.h > 0);
      const clock = txt.find((n) => /\d{1,2}:\d{2}/.test(n.text) && n.y < H * 0.4);
      // first the empty place under the icons, where people tap (owner's video), then the clock line. A spot that opens an app is given up at once
      const spots = [ilBlank(nodes, W, H), { x: Math.round(W / 2), y: Math.round(clock ? clock.y + clock.h / 2 + 5 : H * 0.225) }].filter((p) => p && !ilIconAt(nodes, p.x, p.y, W, H));
      const kept = +(st.load("ilTaps", {})[key] || 0);
      const counts = [...new Set([...(kept ? [kept] : []), ...Array.from({ length: 10 }, (_, i) => i + 3)])];
      say(`จอ ${W}x${H} · นาฬิกา y ${clock ? clock.y : "-"} · ไอคอน: ${ilLabels(nodes, W, H).map((l) => `${(l.text || l.desc).slice(0, 14)} ${l.x},${l.y}`).slice(0, 16).join(" | ") || "อ่านไม่ได้"} · จะแตะที่ ${spots.map((p) => p.x + "," + p.y).join(" แล้ว ")} · ลองทีละ ${counts.join(",")} ครั้ง`);
      spot: for (const p of spots) for (const n of counts) {
        await quickTaps(d, p.x, p.y, n);
        await sleep(1000);
        nodes = await screen();
        if (has(nodes)) {
          say(`แตะที่ว่าง ${p.x},${p.y} ${n} ครั้ง · หน้าใส่รหัสขึ้นแล้ว (จำไว้ใช้ครั้งหน้า)`);
          st.save("ilTaps", { ...st.load("ilTaps", {}), [key]: n }); st.save("ilWay", { ...st.load("ilWay", {}), [d.serial]: "auto" });
          break spot;
        }
        if (await strayed()) break;
        await sleep(2500);   // let iLauncher's tap counter start over
      }
    }
    if (!has(nodes)) {
      say("บนจอตอนนี้: " + [...new Set(nodes.map((n) => n.text).filter(Boolean))].slice(0, 12).join(" · "));
      if (own) { const m = { ...st.load("ilWay", {}) }; delete m[d.serial]; st.save("ilWay", m); }
      throw new Error("หน้าใส่รหัสไม่ขึ้น (ลองที่ว่างใต้ไอคอนและแถวนาฬิกาแล้ว) · กด 👆 สอนวิธีออก แล้วทำที่เครื่องเอง 1 ครั้งให้เว็บจำ");
    }
  }
  const field = nodes.find((n) => /EditText/.test(n.cls));
  if (field && !field.focus) { await d.sh(`input tap ${field.x} ${field.y}`); await sleep(500); }
  await d.shOk(`input text ${q(typeable(pass))}`);
  await sleep(700);
  // the keyboard pushes the box up: find Confirm again where it is now (the old spot may be Cancel or outside)
  nodes = await screen();
  if (!has(nodes)) throw new Error("หน้าใส่รหัสปิดไปเองระหว่างพิมพ์ · ลองใหม่อีกครั้ง");
  const okT = state.way && state.way.ok;
  const ok = btn(nodes, /^(confirm|ยืนยัน|ok|ตกลง)$/i) || (okT && { ...okT, text: "Confirm (จุดที่สอน)" });
  say(ok ? `พิมพ์รหัสแล้ว กด ${ok.text} ที่ ${ok.x},${ok.y}` : "พิมพ์รหัสแล้ว ไม่เจอปุ่ม Confirm จึงกด Enter · บนจอ: " + (ilWords(nodes) || "-"));
  await d.sh(ok ? `input tap ${ok.x} ${ok.y}` : "input keyevent 66");
  await sleep(1800);
  const after = await screen();
  if (has(after)) { await d.sh("input keyevent 4"); throw new Error("กด Confirm แล้วหน้าใส่รหัสยังอยู่: รหัสอาจไม่ถูก (ไม่ลองซ้ำ กันเครื่องล็อก) · แก้รหัสได้ที่ปุ่ม 🔑"); }
  return [...new Set(after.map((n) => n.text).filter(Boolean))].slice(0, 12).join(" · ");
}
/** Replay the taps the person made after the box closed (Exit iLauncher …), each after its wait */
async function ilAfterTaps(d, after) {
  for (const p of after) {
    await sleep(p.wait * 1000);
    // tap the thing by its name where it is now; the spot only when the name is not on screen
    const n = p.name ? (await readScreen(d)).find((q) => nodeKey(q) && nodeKey(q).slice(0, 40) === p.name && q.w > 0) : null;
    const at = n ? { x: n.x, y: n.y } : p;
    log(`${label(d)}: iLauncher · แตะตามที่สอน ${p.name || "?"} ${n ? "(เจอชื่อบนจอ)" : "(จุดเดิม)"} ที่ ${at.x},${at.y}`);
    await d.sh(`input tap ${at.x} ${at.y}`);
  }
  await sleep(1800);
  const top = ((await topActivity(d).catch(() => "")).match(/([\w.]+)\/[\w.$]+/) || [])[1] || "?";
  log(`${label(d)}: iLauncher · หลังแตะตามที่สอน หน้าจอ: ${top}`);
}
const ilTeachRun = (ask) => run("สอนจุดแตะ iLauncher", async () => {
  const d = targets()[0];
  if (!d) return false;
  const odd = ilMaybe(d);
  if (ask && !(await confirmBox(`${odd ? `หน้าหลักของเครื่องนี้คือ ${odd} เว็บยังไม่รู้จัก\nสอนเฉพาะเมื่อเครื่องอยู่ในหน้าล็อกของบริษัท (เช่น Enterprise Launcher)\n\n` : ""}สอนวิธีออกจาก iLauncher · ${label(d)}\nกดยืนยันแล้วไปทำที่เครื่องเองจนออก (มีเวลา 3 นาที):\n1. ทำให้กล่องรหัสขึ้น แบบที่ทำทุกวัน\n2. พิมพ์รหัส กด Confirm (สลับแป้นเป็นตัวเลขได้ ไม่มีผล)\n3. กดต่อจนออกจาก iLauncher\n\nเว้นแต่ละขั้นราว 2 วินาที · เว็บแค่ดูแล้วจำ ไม่จดรหัส · ทำครั้งเดียวใช้ได้กับทุกเครื่องที่เป็นแบบเดียวกัน\nK3S ที่ iLauncher คนละแบบ สอนแยกได้ ไม่ทับแบบเดิม`))) return false;
  setStatus(d, { title: "สอนจุดแตะ: ทำที่เครื่องเอง", big: "👆" });
  try {
    const t = await teachIl(d);
    // the same launcher on the other devices connected now: known from here on, without reading them again
    if (ilNew) for (const o of devices.values()) if (o.info.home === ilNew || o === d) { o.info.il = [ilNew]; o.info.kiosk = IL.test(o.info.home); }
    setStatus(d, { title: "จำจุดแตะแล้ว", big: "✓", done: true });
    $("ilResult").replaceChildren(el("div", { class: "item" }, el("span", { text: label(d) }), el("span", { class: "ok", text: `✓ จำแล้ว · ${t.open ? `เปิดกล่อง ${t.open.n} ครั้ง` : "เปิดเมนู แล้วกด Exit"} · หลัง Confirm ${t.after.length} จุด` })));
    wfShow(`${label(d)} ✓ จำวิธีออกแล้ว${t.kinds > 1 ? ` (จำไว้ ${t.kinds} แบบ เว็บเลือกให้เอง)` : ""} · ครั้งหน้ากด 🚪 ออก iLauncher ได้เลย`);
  } catch (e) {
    if (/UNPLUGGED|STOPPED/.test(e.message)) throw e;
    setStatus(d, { title: "สอนไม่สำเร็จ", err: true, done: true });
    $("ilResult").replaceChildren(el("div", { class: "item" }, el("span", { text: label(d) }), el("span", { class: "bad", text: "✗ " + e.message })));
    wfShow(`${label(d)} ✗ ${e.message}`, true);
    throw e;
  } finally { ilNew = ""; }
}, "UNKNOWN");
/** The iLauncher code of today: typed in its box, kept for the day, or asked for now. null = not given, nothing was done to any device */
async function ilAsk() {
  let typed = $("ilPass").value.trim();
  if (!typed) { await ilPull(); renderIl(); }
  if (!typed && !ilToday()) {
    log("ยังไม่มีรหัส iLauncher ของวันนี้ในเว็บ · รอพิมพ์รหัส");
    typed = await promptBox("ยังไม่มีรหัส iLauncher ของวันนี้ในเว็บ\nพิมพ์รหัสวันนี้ (หน้า IT Support หัวข้อ 20) · พิมพ์ครั้งเดียวใช้ได้ทั้งวัน", "", "รหัสวันนี้", true);
    if (!typed) { log("ไม่ได้ใส่รหัส · ยังไม่ได้ทำอะไรกับเครื่อง"); wfShow("ไม่ได้ใส่รหัส iLauncher · ยังไม่ได้ทำอะไรกับเครื่อง", true); return null; }
  }
  const pass = typed || ilToday();
  if (/[^\x20-\x7e]/.test(pass)) throw new Error("TYPE");
  return { pass, typed };
}
/** a typed code that worked on at least one device is kept as today's code */
function ilAsked({ typed }, worked) {
  if (typed && worked && $("ilKeep").checked) ilKeepCode(typed);
  $("ilPass").value = "";
  renderIl();
}
const ilIsOut = (s) => !!s.home && !IL.test(s.home) && !s.ban && !IL.test(s.top);
/** One device into iLauncher's advanced settings, and out of iLauncher (doExit). opened() is called once the code was taken.
 *  Returns "in", "already" (it was outside), "out" or "soft" (the Home key goes back in) */
async function ilOne(d, pass, doExit, opened = () => {}, was = null) {
  setStatus(d, { title: "เปิดหน้าใส่รหัส iLauncher", big: "…" });
  const before = was || await ilState(d);
  ilKeep(d, before);
  log(`${label(d)}: iLauncher · ก่อนออก: ${ilLine(before)}`);
  if (doExit && ilIsOut(before)) return "already";
  const seen = await ilauncherAdvanced(d, pass, before, doExit);
  log(`${label(d)}: เข้าตั้งค่าขั้นสูงของ iLauncher แล้ว${seen ? " · หน้าจอ: " + seen : ""}`);
  opened();
  if (!doExit) return "in";
  const after = (before.way || {}).after || [];
  try {
    // the iLauncher with Exit in its menu is left as soon as the code is right; the other one has an Exit button after the code
    if (!before.viaExit) await (after.length ? ilAfterTaps(d, after) : ilauncherExit(d));
    else if (after.length && !ilOutside(await ilState(d), before)) await ilAfterTaps(d, after);
    const how = await ilLeft(d, before);
    ilWorked(d, before.way, true); cards.tell(d.serial, "ilout"); return how;
  }
  // never leave the advanced settings open on a device nobody is standing at
  catch (e) { if (!/UNPLUGGED|STOPPED/.test(e.message)) { ilWorked(d, before.way, false); await d.sh("input keyevent 3").catch(() => {}); } throw e; }
}
const ilGo = (exit) => run(exit ? "ออกจาก iLauncher" : "เข้าตั้งค่าขั้นสูง iLauncher", async () => {
  const ts = targets(), fails = [], rows = [];      // the devices are read before the first wait
  const code = await ilAsk();
  if (!code) return false;
  const doExit = exit || $("ilExit").checked;
  let entered = 0;
  $("ilResult").replaceChildren();
  await Promise.all(ts.map(async (d) => {
    try {
      const how = await ilOne(d, code.pass, doExit, () => entered++);
      setStatus(d, { title: how === "already" ? "อยู่นอก iLauncher อยู่แล้ว" : doExit ? "ออกจาก iLauncher แล้ว" : "เข้าตั้งค่า iLauncher แล้ว", big: "✓", done: true });
      rows.push(el("div", { class: "item" }, el("span", { text: label(d) }), el("span", { class: "ok", text: how === "already" ? "✓ อยู่นอก iLauncher อยู่แล้ว" : !doExit ? "✓ เข้าได้" : how === "soft" ? "✓ ออกแล้ว แต่ปุ่ม Home ยังพากลับเข้า iLauncher" : "✓ ออกจาก iLauncher แล้ว · ใช้เสร็จกด ↩ กลับเข้า iLauncher" })));
    } catch (e) {
      if (/UNPLUGGED|STOPPED/.test(e.message)) throw e;
      fails.push(`${label(d)}: ${e.message}`); setStatus(d, { title: "เข้าไม่ได้", err: true, done: true });
      rows.push(el("div", { class: "item" }, el("span", { text: label(d) }), el("span", { class: "bad", text: "✗ " + e.message })));
    }
  }));
  $("ilResult").replaceChildren(...rows);
  wfShow(rows.map((x) => x.textContent).join(" | "), fails.length > 0);
  ilAsked(code, entered);
  if (fails.length) throw new Error(fails.join("\n"));
}, "UNKNOWN");
const ilBack = () => run("กลับเข้า iLauncher", async () => {
  const ts = targets(), fails = [], rows = [];
  if (!(await confirmBox(`กลับเข้า iLauncher ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}?\nเว็บจะเปิด iLauncher และตั้งเป็นหน้าหลักให้\n\nถ้าใน iLauncher เปิด Disable USB Debugging ไว้ เครื่องจะหลุดจากเว็บทันที ต้องเสียบสายต่อใหม่`))) return false;
  $("ilResult").replaceChildren();
  await Promise.all(ts.map(async (d) => {
    setStatus(d, { title: "กลับเข้า iLauncher", big: "…" });
    try {
      await ilauncherEnter(d);
      setStatus(d, { title: "กลับเข้า iLauncher แล้ว", big: "✓", done: true });
      rows.push(el("div", { class: "item" }, el("span", { text: label(d) }), el("span", { class: "ok", text: "✓ กลับเข้า iLauncher แล้ว" })));
    } catch (e) {
      if (/STOPPED/.test(e.message)) throw e;
      const why = d.closed || /UNPLUGGED/.test(e.message) ? "เครื่องหลุดตอนกลับเข้า iLauncher · ดูที่จอเครื่องว่าเข้าแล้วหรือยัง" : e.message;
      fails.push(`${label(d)}: ${why}`); setStatus(d, { title: "ยังไม่กลับเข้า iLauncher", err: true, done: true });
      rows.push(el("div", { class: "item" }, el("span", { text: label(d) }), el("span", { class: "bad", text: "✗ " + why })));
    }
  }));
  $("ilResult").replaceChildren(...rows);
  wfShow(rows.map((x) => x.textContent).join(" | "), fails.length > 0);
  if (fails.length) throw new Error(fails.join("\n"));
}, "UNKNOWN");
async function googleSignIn(d, email, pass) {
  if (await hasGoogle(d, email)) return "มีอยู่แล้ว";
  await d.sh("input keyevent 224; am start -a android.settings.ADD_ACCOUNT_SETTINGS --esa account_types com.google");
  let typedEmail = false, typedPass = false, idle = 0;
  const until = Date.now() + 240000;
  while (Date.now() < until) {
    await sleep(2500);
    if (await hasGoogle(d, email)) return "ok";
    const nodes = await readScreen(d);
    if (!nodes.length) { idle++; continue; }
    const all = nodes.map((n) => n.text + " " + n.desc).join("\n");
    const err = all.match(G_ERR);
    if (err) throw new Error("Google: " + err[0]);
    if (G_2SV.test(all)) { setStatus(d, { title: "ยืนยันที่มือถือ hub", big: "2FA" }); continue; }
    const edits = nodes.filter((n) => /EditText/.test(n.cls) && n.w > 0);
    const pw = edits.find((n) => n.pass);
    if (pw && !typedPass) {
      setStatus(d, { title: "ใส่รหัส Google", big: "2/3", ring: 66 });
      await d.sh(`input tap ${pw.x} ${pw.y}`); await sleep(400);
      await d.shOk(`input text ${q(typeable(pass))}`); await d.sh("input keyevent 66");
      typedPass = true; continue;
    }
    const em = edits.find((n) => !n.pass && (/identifier|email|username/i.test(n.id + n.text + n.desc) || /email|อีเมล/i.test(all)));
    if (em && !typedEmail) {
      setStatus(d, { title: "ใส่อีเมล Google", big: "1/3", ring: 33 });
      await d.sh(`input tap ${em.x} ${em.y}`); await sleep(400);
      await d.shOk(`input text ${q(typeable(email))}`); await d.sh("input keyevent 66");
      typedEmail = true; continue;
    }
    // buttons on the later screens (I agree, More, Accept, Skip backup ...): the lowest matching one is the main action
    const btn = nodes.filter((n) => G_NEXT.test(n.text || n.desc) && n.w > 0).sort((a, b) => b.y - a.y)[0];
    if (btn) { setStatus(d, { title: "กด " + (btn.text || btn.desc), big: "3/3", ring: 85 }); await d.sh(`input tap ${btn.x} ${btn.y}`); idle = 0; continue; }
    if (++idle > 12) break;
  }
  throw new Error("ไปต่อเองไม่ได้ ดูหน้าจอเครื่องแล้วกดต่อเอง");
}
async function googleSetup() {
  const email = $("gEmail").value.trim(), pass = $("gPass").value;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !pass) { showHelp("UNKNOWN", "ใส่อีเมลและรหัสให้ครบ"); return; }
  if (/[^\x20-\x7e]/.test(pass)) { showHelp("TYPE"); return; }
  st.save("gEmail", email);
  await run("ใส่บัญชี Google", async () => {
    const ts = targets();
    const doLock = $("gLock").checked;
    if (!(await kioskOk(ts, "การเปิดหน้าล็อกอิน Google"))) return false;
    if (!(await confirmBox(`ใส่บัญชี ${email} ให้ ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}${doLock ? " แล้วล็อกออกงาน" : ""}?\nเครื่องต้องต่อ Wi-Fi อยู่ ระหว่างนี้อย่าแตะหน้าจอเครื่อง (ประมาณ 1-3 นาที)`))) return false;
    const fails = [];
    await Promise.all(ts.map(async (d) => {
      try {
        // a locked device may have Settings/Google screens switched off: open it first, lock again at the end
        if ((d.info.locked || []).length || d.info.settingsLocked) { setStatus(d, { title: "ปลดล็อกชั่วคราว", big: "…" }); await unlockDevice(d); }
        await d.sh("svc power stayon usb");
        setStatus(d, { title: "เปิดหน้าล็อกอิน Google", big: "…", ring: 10 });
        const r = await googleSignIn(d, email, pass);
        log(`${label(d)}: บัญชี Google ${r === "มีอยู่แล้ว" ? "มีอยู่แล้ว" : "ใส่สำเร็จ"} (${email})`);
        await d.sh("input keyevent 3");
        if (doLock) { await lockDevice(d); }
        setStatus(d, { title: doLock ? "ใส่บัญชี + ล็อกแล้ว" : "ใส่บัญชีแล้ว", big: "✓", ring: 100, done: true });
      } catch (e) {
        fails.push(`${label(d)}: ${e.message}`);
        setStatus(d, { title: "ใส่บัญชีไม่สำเร็จ", err: true, done: true });
      }
    }));
    renderAll();
    if (fails.length) throw new Error(fails.join("\n") + (doLock ? "\n(เครื่องที่ไม่สำเร็จยังไม่ถูกล็อก)" : ""));
  }, "GOOGLE");
}

/** Semi-automatic Wi-Fi for older Android: the Wi-Fi screen is open on the device; one button types the password */
function showWifiManual(ds, w) {
  showHelp("WIFI_MANUAL", ds.map((d) => label(d) + (d.info.android ? " · Android " + d.info.android : "")).join(", "), true);
  if (w.sec === "open") return;
  $("help").insertBefore(el("div", { class: "row", style: "margin:8px 0" },
    el("button", { class: "blue", text: `พิมพ์รหัส ${w.ssid} เข้าเครื่อง`, onclick: () => run("พิมพ์รหัส Wi-Fi", async () => {
      for (const d of ds) { await d.shOk(`input text ${q(w.pass.replace(/ /g, "%s"))}`); await d.sh("input keyevent 66"); setStatus(d, { title: "ส่งรหัสแล้ว", done: true }); }
      log("พิมพ์รหัส Wi-Fi เข้าเครื่องแล้ว รอเครื่องต่อสักครู่ แล้วกด เช็กสถานะ");
    }) }),
    el("button", { text: "เช็กสถานะ", onclick: () => run("เช็ก Wi-Fi", renderWifiNow, "WIFI") })), $("help").lastElementChild);
}
function parseScan(out) {
  const seen = new Map();
  for (const line of out.split("\n")) {
    const m = line.match(/^\s*([0-9a-f]{2}(?::[0-9a-f]{2}){5})\s+(\d+)\s+(-?\d+)\s+\S+\s+(.*?)\s*(\[.*\])?\s*$/i);
    if (!m || !m[4]) continue;
    const ssid = m[4], rssi = +m[3], flags = m[5] || "";
    const sec = /SAE/.test(flags) && !/PSK/.test(flags) ? "wpa3" : /WPA|PSK|SAE/.test(flags) ? "wpa2" : "open";
    if (!seen.has(ssid) || seen.get(ssid).rssi < rssi) seen.set(ssid, { ssid, rssi, sec });
  }
  return [...seen.values()].sort((a, b) => b.rssi - a.rssi);
}

function loadFlashForm() {
  if (!$("flUrl")) return;
  const c = st.flashCfg();
  $("flUrl").value = c.url; $("flLatest").value = c.latest;
  document.querySelectorAll("a.flash-link").forEach((a) => (a.href = c.url));
  renderFlashSeen();
}
function renderFlashSeen() {
  renderFlashCache();
  if (!$("flSeen")) return;
  const L = latestFlash();
  $("flSeen").textContent = `เวอร์ชันล่าสุดที่ใช้เช็กตอนนี้: ${L.ver} (จาก ${L.from}) · ติดตั้งเวอร์ชันใหม่ให้เครื่องไหนสักเครื่อง เว็บจะจำเลขใหม่เอง`;
}
function loadBannedText() { $("bannedText").value = st.banned().join("\n"); if ($("keepText")) $("keepText").value = st.appKeep().join("\n"); }

/* =====================================================================
   Standard settings + model profiles
   ===================================================================== */
function loadStdForm() {
  const s = st.stdSettings();
  $("stdTimeout").value = String(s.timeoutMin); $("stdBright").value = s.brightness; $("stdBrightV").textContent = s.brightness;
  $("stdAutoBright").checked = s.autoBrightness; $("stdAutoTime").checked = s.autoTime; $("stdNoAnim").checked = s.noAnim; $("stdAwake").checked = s.stayAwake;
}
function readStdForm() {
  const s = { timeoutMin: +$("stdTimeout").value, brightness: +$("stdBright").value, autoBrightness: $("stdAutoBright").checked, autoTime: $("stdAutoTime").checked, noAnim: $("stdNoAnim").checked, stayAwake: $("stdAwake").checked };
  st.saveStd(s); return s;
}
async function applyStd(d, s) {
  const cmds = [
    ["ปิดหน้าจอ", `settings put system screen_off_timeout ${s.timeoutMin * 60000}`],
    ["ความสว่างอัตโนมัติ", `settings put system screen_brightness_mode ${s.autoBrightness ? 1 : 0}`],
    s.autoBrightness ? null : ["ความสว่าง", `settings put system screen_brightness ${Math.round((s.brightness / 100) * 255)}`],
    ["เวลาอัตโนมัติ", `settings put global auto_time ${s.autoTime ? 1 : 0}`],
    ["เขตเวลาอัตโนมัติ", `settings put global auto_time_zone ${s.autoTime ? 1 : 0}`],
    ...["window_animation_scale", "transition_animation_scale", "animator_duration_scale"].map((k) => ["แอนิเมชัน", `settings put global ${k} ${s.noAnim ? 0 : 1}`]),
    ["หน้าจอไม่ดับตอนชาร์จ", `settings put global stay_on_while_plugged_in ${s.stayAwake ? 7 : 0}`]
  ].filter(Boolean);
  const fails = [];
  for (const [name, c] of cmds) {
    const r = await d.sh(c);
    if (r.code || /exception|denied|not allowed/i.test(r.out + r.err)) fails.push(name);
  }
  log(`${label(d)}: ตั้งค่ามาตรฐาน${fails.length ? " ไม่สำเร็จบางข้อ: " + [...new Set(fails)].join(", ") : " ครบทุกข้อ"}`);
  return [...new Set(fails)];
}

let profDraft = st.profiles();
function renderProfiles() {
  const d = devices.get(selected);
  $("curModel").textContent = d ? d.info.model || "-" : "-";
  $("curProfile").textContent = d ? d.info.profile.name : "-";
}
function renderProfTable() {
  const inp = (p, k, w) => el("input", { type: "text", value: p[k] || "", style: `width:${w}`, oninput: (e) => (p[k] = e.target.value) });
  $("profTable").replaceChildren(...profDraft.map((p, i) => el("tr", {},
    el("td", {}, inp(p, "name", "90px")), el("td", {}, inp(p, "match", "90px")),
    el("td", {}, inp(p, "success", "210px")), el("td", {}, inp(p, "fail", "210px")),
    el("td", {}, el("button", { class: "red", text: "ลบ", onclick: () => { profDraft.splice(i, 1); renderProfTable(); } })))));
}

/* =====================================================================
   Records: registry + history
   ===================================================================== */
/* ---------- Device register: this computer's list plus the hub-wide one on the server ---------- */
let cloudDevs = [], cloudAt = 0;
const cloudPush = new Map(), cloudSent = new Map();
// every change to a device record goes to the server too (a few seconds later, once per device). Only a real change: a page left
// open reads its devices every minute, and ten such computers would use up the free daily writes (then even the login stops)
st.onRegistry((serial) => {
  if (auth.me.role === "local") return;
  clearTimeout(cloudPush.get(serial));
  cloudPush.set(serial, setTimeout(() => {
    cloudPush.delete(serial);
    const r = st.registry()[serial] || {}, d = devices.get(serial);
    const body = { serial, name: st.nameOf(serial) || r.name || "", model: r.model, android: r.android, battery: r.battery,
      storage: r.storage, flash: r.flash, fieldLock: r.fieldLock, wifiMac: r.wifiMac, wifiMacUsed: r.wifiMacUsed, macSeenAt: r.macSeenAt, wifiAddr: r.wifiAddr, wifiAddrAt: r.wifiAddrAt, usbAt: r.usbAt, hubKey: d && typeof d.hubKey === "boolean" ? d.hubKey : null };
    const sig = JSON.stringify({ ...body, macSeenAt: 0, wifiAddrAt: 0, usbAt: !!body.usbAt }), was = cloudSent.get(serial), c = cloudDevs.find((x) => x.serial === serial);
    const moved = c && was && r.wifiAddr && c.wifi_addr !== r.wifiAddr && (r.wifiAddrAt || 0) > Math.max(c.wifi_at || 0, was.t);
    if (was && was.sig === sig && !moved && Date.now() - was.t < 12 * 3600e3) return;
    cloudSent.set(serial, { sig, t: Date.now() });
    auth.apiPost("/api/devices", body)
      .then(() => { cloudAt = 0; if (!$("tab-records").hidden) renderRegistry(); }).catch(() => cloudSent.delete(serial));
  }, 2500));
});
async function loadCloudDevs(age = 10000) {
  if (auth.me.role === "local" || Date.now() - cloudAt < age) return;
  cloudAt = Date.now();
  try { cloudDevs = await auth.apiGet("/api/devices"); } catch (e) { cloudAt = 0; }
}
function registryRows() {
  const local = st.registry(), byS = new Map();
  for (const c of cloudDevs) byS.set(c.serial, { serial: c.serial, name: c.name, model: c.model, android: c.android, battery: c.battery, storage: c.storage,
    flash: c.flash, fieldLock: c.field_lock, hubKey: c.hub_key === 1 ? true : c.hub_key === 0 ? false : null, lastSeen: c.last_seen, firstSeen: c.first_seen, lastUser: c.last_user,
    wifiMac: c.wifi_mac || undefined, wifiMacUsed: c.wifi_mac_used || undefined, macSeenAt: c.mac_seen_at || undefined, macHist: jsonList(c.mac_hist), wifiAddr: c.wifi_addr || undefined, wifiAddrAt: c.wifi_at || undefined, wifiSince: c.wifi_since || undefined, usbAt: c.usb_at || undefined, cloud: true });
  for (const x of Object.values(local)) {
    const c = byS.get(x.serial);
    const row = { ...(c || {}), ...x, lastSeen: Math.max(x.lastSeen || 0, (c && c.lastSeen) || 0), here: true, hereSeen: x.lastSeen,
      lastUser: c && c.lastSeen > (x.lastSeen || 0) ? c.lastUser : (c && c.lastUser) || "", cloud: !!c, hubKey: c ? c.hubKey : null };
    // the Wi-Fi numbers read most recently win, whichever computer read them; old numbers from both lists are kept
    if (c && (c.macSeenAt || 0) > (x.macSeenAt || 0)) { row.wifiMac = c.wifiMac || x.wifiMac; row.wifiMacUsed = c.wifiMacUsed; row.macSeenAt = c.macSeenAt; }
    if (c && (c.wifiAddrAt || 0) > (x.wifiAddrAt || 0)) { row.wifiAddr = c.wifiAddr; row.wifiAddrAt = c.wifiAddrAt; }
    if (c && c.wifiSince) row.wifiSince = c.wifiSince;
    const hist = new Map();
    for (const h of [...(x.macHist || []), ...((c && c.macHist) || [])]) if (h && h.mac && h.mac !== row.wifiMacUsed && !hist.has(h.mac)) hist.set(h.mac, h);
    row.macHist = [...hist.values()].sort((a, b) => (b.until || 0) - (a.until || 0)).slice(0, 10);
    byS.set(x.serial, row);
  }
  for (const d of all()) if (byS.has(d.serial) && typeof d.hubKey === "boolean") byS.get(d.serial).hubKey = d.hubKey;
  return [...byS.values()].sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
}
function jsonList(t) { try { const v = JSON.parse(t || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
// a MAC can be typed with or without ":" (or "-") and still be found
function regMatch(x, q2) {
  const hay = [st.nameOf(x.serial), x.name, x.serial, x.model, x.wifiMac, x.wifiMacUsed, ...(x.macHist || []).map((h) => h.mac)].map((v) => String(v || "").toLowerCase());
  const bare = q2.replace(/[:\-\s]/g, "");
  return hay.some((v) => v.includes(q2) || (bare.length >= 2 && v.replace(/[:-]/g, "").includes(bare)));
}
function macLine(x) {
  const copy = (m) => el("button", { class: "mini", text: "📋", title: "คัดลอก " + m, onclick: () => navigator.clipboard.writeText(m).then(() => log("คัดลอก MAC " + m + " แล้ว")).catch(() => log("คัดลอกไม่ได้ · MAC " + m)) });
  const part = (label, m, none) => el("span", { class: "regmac" }, label + " ", m ? el("b", { text: m }) : el("span", { class: "mut", text: none }), m ? copy(m) : null);
  const tried = x.macTried || x.macSeenAt;
  const hist = (x.macHist || []).length ? "เลขที่เคยใช้ต่อ: " + x.macHist.map((h) => h.mac + (h.until ? " (ถึง " + fmtTime(h.until) + ")" : "")).join(", ") : "";
  return el("div", { class: "mut regmeta regmacs", title: hist },
    part("MAC จริง", x.wifiMac, tried ? "อ่านไม่ได้" : "ยังไม่ได้อ่าน (เสียบอีกครั้ง)"),
    part("MAC ที่ใช้ต่อ Wi-Fi", x.wifiMacUsed, tried ? "ยังไม่ได้ต่อ Wi-Fi / อ่านไม่ได้" : "ยังไม่ได้อ่าน"),
    x.macSeenAt ? el("span", { text: "อ่านเมื่อ " + fmtTime(x.macSeenAt) }) : null,
    hist ? el("span", { text: "เคยใช้ " + x.macHist.length + " เลข", title: hist }) : null);
}
function renderRegistry() {
  const box = $("regList");
  if (!box) return;
  if (!$("tab-records").hidden && auth.me.role !== "local" && Date.now() - cloudAt >= 10000) loadCloudDevs().then(() => renderRegistry());
  const rows = registryRows();
  const q2 = ($("regFind") ? $("regFind").value : "").trim().toLowerCase();
  const shown = q2 ? rows.filter((x) => regMatch(x, q2)) : rows;
  const login = auth.me.role !== "local";
  $("regSum").textContent = rows.length ? `${rows.length} เครื่อง` + (login ? ` · ต่อได้ทุกคอม ${rows.filter((x) => x.hubKey === true).length} · ต่อได้คอมเดียว ${rows.filter((x) => x.hubKey === false).length}` : "") : "";
  box.replaceChildren(...(shown.length ? shown.map((x) => {
    const name = st.nameOf(x.serial) || x.name || "";
    const key = !login ? null : x.hubKey === true ? el("span", { class: "tag ok", text: "✓ อนุญาตแล้ว · ต่อได้ทุกคอม" })
      : x.hubKey === false ? el("span", { class: "tag warn", text: "⚠ อนุญาตแค่คอมเดียว", title: "เครื่องนี้รู้จักแค่กุญแจของเบราว์เซอร์ที่กด Allow ไว้ · แก้: เสียบที่คอมนั้นแล้วกด แชร์กุญแจ ADB หรือย้ายจากเว็บเก่า" })
      : el("span", { class: "tag sys", text: "ยังไม่รู้สถานะ (เสียบอีกครั้ง)" });
    const lock = x.fieldLock && x.fieldLock !== "ไม่ล็อก" ? el("span", { class: x.fieldLock === "ล็อก" ? "tag sys" : "tag", text: "🔒 " + x.fieldLock }) : null;
    const where = [x.here ? el("span", { class: "tag sys", text: "เคยเสียบคอมนี้" }) : null, login && x.cloud ? el("span", { class: "tag sys", text: "☁ ในระบบ" }) : null];
    const meta = [x.model, x.android && "Android " + x.android, x.battery && "แบต " + x.battery, x.storage, x.flash && "Flash " + x.flash].filter(Boolean).join(" · ");
    const seen = "เห็นล่าสุด " + (x.lastSeen ? fmtTime(x.lastSeen) : "-") + (x.lastUser ? " · โดย " + x.lastUser : "");
    const del = el("button", { class: "red", text: "ลบ", title: "ลบออกจากทะเบียน", onclick: async () => {
      if (!(await confirmBox(`ลบ ${name || x.serial} ออกจากทะเบียน${x.cloud && auth.me.role === "admin" ? " (คอมนี้และในระบบ)" : x.cloud ? " (เฉพาะคอมนี้ ในระบบเจ้าของเป็นคนลบ)" : ""}?`))) return;
      st.removeRegistry(x.serial);
      if (x.cloud && auth.me.role === "admin") { await auth.apiDel("/api/devices?serial=" + encodeURIComponent(x.serial)).catch(() => {}); cloudDevs = cloudDevs.filter((c) => c.serial !== x.serial); }
      renderRegistry();
    } });
    return el("div", { class: "regrow" },
      el("div", { class: "regmain" },
        el("div", { class: "regname" + (name ? "" : " noname"), text: name || "ยังไม่ตั้งชื่อ" }),
        el("div", { class: "regid", text: x.serial }),
        el("div", { class: "regtags" }, key, lock, ...where),
        el("div", { class: "mut regmeta", text: meta }),
        macLine(x),
        el("div", { class: "mut regmeta", text: seen })),
      del);
  }) : [el("div", { class: "mut", style: "padding:10px", text: rows.length ? "ไม่เจอเครื่องที่ค้นหา" : "ยังไม่มีเครื่อง" })]));
}
function renderHistory() {
  const h = st.history();
  $("histSum").textContent = h.length ? `ทั้งหมด ${h.length} ครั้ง ได้พื้นที่คืนรวม ${human(h.reduce((a, x) => a + (x.freedKb || 0), 0))}` : "";
  $("histTable").replaceChildren(...(h.length ? h.slice(0, 300).map((x) => el("tr", {},
    el("td", { text: fmtTime(x.time) }), el("td", { text: (x.model || "") + " " + (x.serial || "").slice(-6) }),
    el("td", { text: x.action + (x.how === "อัตโนมัติ" ? " (อัตโนมัติ)" : "") }),
    el("td", { text: (x.files || 0).toLocaleString() }), el("td", { text: human(x.freedKb) }))) : [el("tr", {}, el("td", { colspan: "5", class: "mut", text: "ยังไม่มีประวัติ" }))]));
}

/* =====================================================================
   Button actions
   ===================================================================== */
/* ---------- device tracker (ทดลอง · docs/ideas/wifi-tracker-app.md) ----------
 * The IDATA Tracker app (tracker-app/, built into the site as /tracker/idata-tracker.apk) reports every 3 minutes
 * which Wi-Fi access point the device is on. Installing it here also gives it what it needs: location permission
 * (Android requires it to read the access point), location switched on, no battery-saver stop, and this device's
 * own key from the server. Nothing here locks the device or touches MDM / iLauncher. */
const TRK_PKG = "th.flashbpl.idatatracker";
async function trackerApk() {
  const r = await fetch("/tracker/idata-tracker.apk", { cache: "no-store", credentials: "same-origin" });
  const b = r.ok ? await r.blob() : null;
  if (!b || b.size < 5000 || /html/.test(b.type)) throw new Error("ยังไม่มีไฟล์แอปติดตามในเว็บ (ระบบสร้างแอปตอนอัปเดตเว็บ) ลองใหม่อีกครั้งภายหลัง");
  return new File([b], "IDATA-Tracker.apk", { type: "application/vnd.android.package-archive" });
}
/** read-only: which app is on the screen and which device-control apps are installed (to tell IT who is blocking) */
async function whoBlocks() {
  let d;
  try { d = cur(); } catch (e) {}
  if (!d) { log("ยังไม่ได้เชื่อมต่อเครื่อง: เสียบสายแล้วกด เชื่อมต่อเครื่อง ก่อน"); return; }
  log("กำลังอ่านว่าใครบล็อก… (อ่านอย่างเดียว ไม่แก้อะไรในเครื่อง)");
  const q = async (c) => { try { const r = await d.sh(c); return (r.out || r.err || "").trim(); } catch (e) { return "(อ่านไม่ได้: " + e.message + ")"; } };
  const focus = await q("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'");
  const top = await q("dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity'");
  const pk = await q("pm list packages | grep -i -E 'launcher|mdm|kiosk|lockdown|policy|knox|afw|admin|guard|manage' | sort");
  const adm = await q("dumpsys device_policy | grep -i -E 'admin|ComponentInfo' | head -12");
  const mod = await q("getprop ro.product.model; getprop ro.build.version.release");
  const rep = ["IDATA TOOLS · หาว่าใครบล็อก (อ่านอย่างเดียว)", "รุ่น/Android: " + mod.replace(/\n/g, " · "), "", "หน้าจอที่ค้างอยู่ (ตัวบล็อก):", focus || "-", top || "", "", "แอปคุมเครื่องที่ติดตั้ง:", pk || "-", "", "Device admin:", adm || "-", "", "แอปที่ถูกบล็อก: " + TRK_PKG].join("\n");
  try { await navigator.clipboard.writeText(rep); } catch (e) {}
  await confirmBox(rep + "\n\n(คัดลอกไว้ให้แล้ว ส่งให้ Flash IT ได้เลย)", "", { info: true });
}
async function trackerInstall() {
  await run("ลงแอปติดตาม", async (job) => {
    const file = await trackerApk();
    const ts = await pickDevices("ลงแอปติดตามเครื่อง (ทดลอง)\nลงแอป + ให้สิทธิ์อ่าน Wi-Fi + เปิด Location + ไม่ให้ระบบประหยัดแบตปิดแอป\nแอปจะส่งว่าเครื่องเกาะ AP ไหน ทุก 3 นาที (ไม่เก็บ GPS หรือข้อมูลส่วนตัว)");
    if (!ts.length) return false;
    ts.forEach((d) => { if (!job.devs.includes(d)) { d.stopped = false; job.devs.push(d); } });
    const t0 = Date.now(), fails = [], done = [];
    await Promise.all(ts.map(async (d) => {
      const lock = !d.busy; if (lock) d.busy = "ลงแอปติดตาม";
      try {
        const tmp = "/data/local/tmp/idata-tracker.apk";
        setStatus(d, { title: "ส่งไฟล์แอป", big: "…", ring: 30 });
        await d.push(file, tmp);
        setStatus(d, { title: "กำลังติดตั้ง", big: "…", ring: 60 });
        let r = await d.sh(`pm install -r ${tmp}`);
        // built with another signing key (no fixed key set yet): remove the old copy, then install
        if (!/Success/i.test(r.out) && /UPDATE_INCOMPATIBLE|signatures do not match|INCONSISTENT_CERTIFICATES/i.test(r.out + r.err)) {
          await d.sh(`pm uninstall ${TRK_PKG}`);
          r = await d.sh(`pm install -r ${tmp}`);
        }
        await d.sh(`rm -f ${tmp}`);
        if (!/Success/i.test(r.out)) throw new Error((r.out + r.err).trim() || "install failed");
        setStatus(d, { title: "ให้สิทธิ์ + เปิด Location", big: "…", ring: 80 });
        const P = TRK_PKG;
        await d.sh([`pm grant ${P} android.permission.ACCESS_FINE_LOCATION`, `pm grant ${P} android.permission.ACCESS_COARSE_LOCATION`,
          `dumpsys deviceidle whitelist +${P}`, `cmd appops set ${P} RUN_IN_BACKGROUND allow`, `cmd appops set ${P} RUN_ANY_IN_BACKGROUND allow`,
          "settings put global wifi_sleep_policy 2", "settings put secure location_mode 3", "cmd location set-location-enabled true"].map((c) => c + " >/dev/null 2>&1").join("; "));
        const loc = ((await d.sh("settings get secure location_mode")).out || "").trim();
        const en = await auth.apiPost("/api/tracker/enroll", { serial: d.serial });
        await d.sh(`am start -n ${P}/.MainActivity --es url ${q(en.url)} --es key ${q(en.key)}`);
        if (loc === "0") log(`⚠️ ${label(d)}: เปิด Location ไม่ได้ (อาจถูกล็อกโดยระบบบริษัท) แอปจะอ่าน AP ไม่ได้ · เปิดเองที่เครื่อง หรือถาม Flash IT`);
        setStatus(d, { title: "รอแอปส่งข้อมูล", big: "…", ring: 90 });
        done.push(d);
      } catch (e) { fails.push(`${label(d)}: ${e.message}`); setStatus(d, { title: "ลงแอปติดตามไม่ได้", err: true, done: true }); }
      finally { if (lock && d.busy === "ลงแอปติดตาม") d.busy = null; }
    }));
    // the app sends its first report as soon as it opens: wait for it (up to 40 s)
    let seen = new Map();
    for (let i = 0; i < 8 && done.length && seen.size < done.length; i++) {
      await sleep(5000);
      try { for (const x of await auth.apiGet("/api/tracker")) if (x.last_at >= t0) seen.set(x.serial, x); } catch (e) {}
    }
    for (const d of done) {
      const x = seen.get(d.serial);
      if (!x) { log(`⚠️ ${label(d)}: ลงแอปแล้ว แต่ยังไม่ได้รับข้อมูลจากเครื่อง (เครื่องต่อ Wi-Fi/เน็ตอยู่ไหม?) · ดูที่ ประวัติ > ติดตามเครื่อง อีกครั้งในไม่กี่นาที`); setStatus(d, { title: "ยังไม่ส่งข้อมูล", err: true, done: true }); continue; }
      log(`${label(d)}: ลงแอปติดตามแล้ว ✓ ส่งข้อมูลได้ · ${x.bssid ? "AP " + x.bssid : x.loc === 0 ? "Location ปิด อ่าน AP ไม่ได้" : "ยังอ่าน AP ไม่ได้ (ไม่ได้ต่อ Wi-Fi?)"}`);
      setStatus(d, { title: "ติดตามแล้ว", big: "✓", ring: 100, done: true });
    }
    renderDevices();
    trkList = null; trkLoad(true);
    if (fails.length) throw new Error(fails.join("\n"));
  }, "INSTALL");
}

let trkSnap = "", trkList = null, trkAt = 0, trkMap = null, trkEdit = false, trkPane = "reg", trkHistC = null, trkSeq = 0;
let trkLiveAt = 0;
const trkUi = { pick: null, blink: null, apHot: "", zone: 0, serial: "", matches: null, q: "", route: false, range: "today", filt: "all", listQ: "" };
const TRK_EV = { install: "ลงแอป", boot: "เปิดเครื่อง", update: "อัปเดตแอป", ap: "ย้าย AP", off: "ปิดเครื่อง", low: "แบตใกล้หมด", plug: "เสียบชาร์จ", unplug: "ถอดชาร์จ", manual: "กดส่งเอง", open: "เปิดแอป", restart: "แอปเริ่มใหม่" };
// zones the owner drew (side 21, 14 boxes): position in % of the map; names and boxes are changed in ✏️ โซน / AP
const TRK_ZONES0 = [[107,29,173,63],[141,97,138,41],[285,35,68,80],[358,28,157,64],[521,30,42,88],[358,97,157,39],[117,150,162,96],[356,148,128,98],[487,138,76,135],[110,255,30,26],[110,287,37,78],[151,291,126,75],[281,290,74,80],[360,290,200,80]]
  .map(([x, y, w, h], i) => ({ n: i + 1, name: "", x: +((x - 105) / 462 * 100).toFixed(1), y: +((y - 28) / 346 * 100).toFixed(1), w: +(w / 462 * 100).toFixed(1), h: +(h / 346 * 100).toFixed(1), door: i >= 11, office: i === 10 }));
// first guess of which zone each access point is in (from the AP map and the zone drawing): check by walking
const TRK_AP_ZONE0 = { 1: 10, 2: 7, 3: 1, 4: 1, 5: 1, 6: 3, 7: 4, 8: 4, 9: 5, 10: 7, 11: 7, 12: 6, 13: 8, 14: 12, 15: 12, 16: 13, 17: 14, 18: 14, 19: 5, 20: 9, 21: 9, 22: 14, 23: 11, 24: 11 };
const trkMapNow = () => trkMap || { zones: TRK_ZONES0, aps: [], alias: {} };
const zoneName = (z) => z ? `โซน ${z.n}${z.name ? " · " + z.name : ""}` : "ไม่รู้โซน";
const trkZ = (n) => trkMapNow().zones.find((z) => z.n === n) || null;
// the office: a device here was brought in to be put away, charged or handed to an admin, so it is not "lost"
const trkOffice = (z) => !!z && (z.office || (!("office" in z) && z.n === 11));
const trkAp = (bssid) => matchAp(trkMapNow(), bssid);
const trkZoneOf = (x) => { const r = trkAp(x.bssid); return r ? trkZ(r.ap.zone) : null; };
// silent = 2 heartbeats missed; a device asleep on a shelf (screen off, not charging) may report only every ~9 min
const trkSilent = (x) => x.mon ? x.mon.st === "lost" : !x.fromAdb && Date.now() - (x.last_at || 0) > (x.screen === 0 && !x.charging ? 15 : 6) * 60000;
function trkAgo(t) {
  if (!t) return "-";
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "เมื่อกี้" : m < 60 ? m + " นาทีที่แล้ว" : m < 1440 ? Math.floor(m / 60) + " ชม. " + (m % 60) + " น." : Math.floor(m / 1440) + " วันที่แล้ว";
}
const trkDur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 1440 ? Math.floor(m / 1440) + " วัน " + Math.floor(m % 1440 / 60) + " ชม." : m >= 60 ? Math.floor(m / 60) + " ชม. " + (m % 60) + " น." : m + " น."; };
const trkName = (x) => st.nameOf(x.serial) || x.name || x.model || "เครื่อง";
/** ok / low battery / silent / in the office (office wins: those are never "lost") */
function trkKind(x, z) {
  if (trkOffice(z)) return "of";
  if (trkSilent(x)) return "bad";
  return x.battery != null && x.battery <= 15 && !x.charging ? "low" : "ok";
}
const TRK_KIND = { ok: "ปกติ", low: "แบตต่ำ", bad: "เงียบ", of: "ออฟฟิศ" };
// devices whose AP was read through ADB (Wi-Fi page) join the list when the tracker app has not reported them
function trkAll() {
  const have = new Set((trkList || []).map((x) => x.serial));
  let ex = [];
  try {
    const byS = new Map(registryRows().map((r) => [r.serial, r]));
    for (const x of trkList || []) { const r = byS.get(x.serial); if (r && r.apBssid && r.apAt > (x.last_at || 0)) { x.bssid = r.apBssid; x.rssi = r.apRssi; x.last_at = r.apAt; x.fromAdb = true; } }
    ex = registryRows().filter((r) => r.apBssid && !have.has(r.serial)).map((r) => ({ serial: r.serial, name: r.name, model: r.model, bssid: r.apBssid, rssi: r.apRssi, last_at: r.apAt, screen: 1, charging: 0, battery: null, fromAdb: true }));
  } catch (e) {}
  // devices the always-on bridge reads (🕒 ประวัติเครื่อง): the newest place wins
  const all2 = (trkList || []).concat(ex), by = new Map(all2.map((x) => [x.serial, x]));
  for (const m of mon.monDevs()) {
    if (!m.a) continue;
    const x = by.get(m.s), v = { bssid: m.a, rssi: m.r, last_at: m.at, battery: m.b, charging: m.c, fromAdb: true, mon: m };
    if (!x) all2.push({ serial: m.s, model: m.m, screen: 1, ...v }); else if (m.at > (x.last_at || 0)) Object.assign(x, v);
  }
  return all2;
}
function trkRows() { return trkAll().map((x) => { const z = trkZoneOf(x); return { x, z, kind: trkKind(x, z) }; }); }
function trkWhy(r) {
  const { x, z } = r;
  if (r.kind !== "bad") return "";
  return x.ev === "off" && x.ev_at >= x.last_at - 60000 ? "มีคนปิดเครื่อง" : x.battery != null && x.battery <= 10 ? "น่าจะแบตหมด" : z && z.door ? "น่าจะไปกับรถ" : "";
}
/** other zones whose access points the device also hears (strongest first): the device may stand at the border */
function trkWeak(x, mainN) {
  let near = []; try { near = JSON.parse(x.near || "[]"); } catch (e) {}
  const out = [];
  for (const [mac, rssi] of near) {
    const a = trkAp(mac), z = a && trkZ(a.ap.zone);
    if (!z || z.n === mainN || rssi < -82 || out.some((o) => o.z.n === z.n)) continue;
    out.push({ z, rssi });
  }
  return out.slice(0, 2);
}
/** colour on the map: connected teal · just off grey · past the limit red (never in the office) · searched / clicked / sent from the Wi-Fi page blinks yellow */
function trkDot(r) {
  const x = r.x, live = devices.get(x.serial);
  const c = live && !live.closed ? "" : x.mon ? (x.mon.up && x.mon.st !== "unk" ? "" : x.mon.st === "lost" ? "bad" : "off") : x.fromAdb ? (Date.now() - (x.last_at || 0) < 6 * 60000 ? "" : "off") : trkSilent(x) ? "bad" : "";
  const pick = trkUi.serial === x.serial || (trkUi.blink && trkUi.blink.has(x.serial)) || (trkUi.matches && trkUi.matches.includes(x.serial));
  return "tdot " + (c === "bad" && r.kind === "of" ? "off" : c) + (pick ? " blink" : "");
}
const trkBars = (rssi) => rssi == null ? 0 : rssi >= -55 ? 4 : rssi >= -65 ? 3 : rssi >= -75 ? 2 : 1;
const svgUse = (id, w, h, vb) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("width", w); s.setAttribute("height", h); s.setAttribute("viewBox", vb); const u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#" + id); s.append(u); return s; };
/** replaceChildren that skips null/false (replaceChildren(null) would write the word "null") */
const trkFill = (box, ...k) => box.replaceChildren(...k.flat().filter((c) => c != null && c !== false));
const trkBarsEl = (n, color) => el("span", { class: "tbars" }, ...[6, 10, 14, 16].map((h, i) => el("i", { style: `height:${h}px;${i < n ? "background:" + color : ""}` })));

async function trkLoad(force) {
  if (!$("tMap") || auth.me.role === "local") return;
  if (!force && trkList && Date.now() - trkAt < 30000) return trkRender();
  try {
    const [l, m] = await Promise.all([auth.apiGet("/api/tracker"), auth.apiGet("/api/tracker/map"), loadCloudDevs().catch(() => {})]);
    trkList = l; trkAt = Date.now();
    if (!trkEdit) trkMap = m && Array.isArray(m.zones) ? m : null;
  } catch (e) { $("tUpd").textContent = "โหลดไม่ได้: " + e.message; return; }
  trkRender();
}
function trkRender() {
  if (!$("tMap") || !trkList) return;
  const rows = trkRows();
  $("tUpd").textContent = "อัปเดต " + new Date(trkAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) + (trkUi.serial ? " · สด ทุก 10 วิ" : " · ทุก 60 วิ");
  const n = (k) => rows.filter((r) => r.kind === k).length;
  const kp = (v, label, color) => el("div", { class: "tkpi" }, el("b", { text: String(v), style: color ? "color:" + color : "" }), el("small", { text: label }));
  $("tKpis").replaceChildren(kp(rows.length, "ทั้งหมด"), kp(rows.filter((r) => !/ (off|bad)/.test(trkDot(r))).length, "ต่ออยู่", "var(--ok)"), kp(rows.filter((r) => / off/.test(trkDot(r))).length, "ดับอยู่", "#7f90a3"), kp(rows.filter((r) => / bad/.test(trkDot(r))).length, "หายเกินกำหนด", "var(--bd)"), kp(n("low"), "แบตต่ำ"), kp(n("of"), "🏢 ออฟฟิศ", "var(--of)"));
  const M = trkMapNow();
  $("tNoAp").hidden = M.aps.length > 0;
  if (!M.aps.length) $("tNoAp").textContent = auth.me.role === "admin" ? "ยังไม่มีตาราง AP: ไปที่ ✏️ โซน / AP แล้ววางรายการ AP (ชื่อ + MAC) เครื่องจึงจะขึ้นในโซน" : "เจ้าของยังไม่ได้ใส่ตาราง AP เครื่องจึงยังไม่ขึ้นในโซน";
  trkMapDraw(rows);
  trkPanelDraw(rows);
  trkAlerts(rows);
  trkListDraw(rows);
  if (trkPane === "edit") trkEditDraw();
}
function trkSel(rows) { return trkUi.serial ? rows.find((r) => r.x.serial === trkUi.serial) || null : null; }
/** center of a zone in the 462x346 drawing space the route line is drawn in */
const trkCtr = (z) => [(z.x + z.w / 2) * 4.62, (z.y + z.h / 2) * 3.46];
function trkMapDraw(rows) {
  const map = $("tMap"), M = trkMapNow(), sel = trkSel(rows);
  const by = new Map();
  for (const r of rows) { const k = r.z ? r.z.n : 0; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const weak = sel ? trkWeak(sel.x, sel.z && sel.z.n) : [];
  const routing = !!sel && trkUi.route, steps = routing && trkHistC && trkHistC.serial === sel.x.serial ? trkHistC.steps : null;
  map.querySelectorAll(".tz").forEach((e) => e.remove());
  map.classList.toggle("finding", !!sel && !routing);
  map.classList.toggle("routing", routing);
  map.querySelectorAll(".tapw,.tapc").forEach((e) => e.remove());
  const mw = map.clientWidth || 1080, mh = mw * 346 / 462, SL = 15;   // px per dot slot
  const mkDot = (r) => {
    const d = el("i", { class: trkDot(r), title: trkName(r.x) });
    d.dataset.s = r.x.serial;
    d.addEventListener("mouseenter", () => trkHover(r.x.serial, true)); d.addEventListener("mouseleave", () => trkHover(null));
    d.addEventListener("click", (e) => { e.stopPropagation(); trkSelect(r.x.serial); });
    return d;
  };
  // each device sits inside the ring of the AP it is connected to; the more devices, the stronger the ring
  const byAp = new Map();
  for (const r of rows) { const m = r.z && r.x.bssid ? trkAp(r.x.bssid) : null; if (m && m.ap.zone === r.z.n) { if (!byAp.has(m.ap)) byAp.set(m.ap, []); byAp.get(m.ap).push(r); } }
  const inRing = new Set([...byAp.values()].flat());
  const apn = {}; for (const ap of M.aps) apn[ap.zone] = (apn[ap.zone] || 0) + 1;
  const ringNeed = {};   // px a zone must offer to hold its biggest ring
  const rings = [...trkApPos()].map(([ap, pos]) => {
    const zz = trkZ(ap.zone), l = (byAp.get(ap) || []).slice().sort((a, b) => trkName(a.x).localeCompare(trkName(b.x), "th", { numeric: true }));
    let d = zz ? Math.max(40, Math.min(210, Math.min(zz.w * mw / 100 / Math.sqrt(apn[ap.zone]), zz.h * mh / 100 - 22) * 0.9)) : 120;   // ring stays inside its own zone
    const cap = (dd) => Math.floor(Math.PI * dd * 0.72 / SL) + Math.floor(Math.PI * dd * 0.4 / SL);
    if (l.length >= 6) d = Math.max(d, 96);   // crowded: bigger ring so every device and the name stay readable
    while (l.length > cap(d) && d < 320) d += 6;   // too many devices: the ring (and its zone) grows
    if (zz) { const b = ringNeed[zz.n] ||= [1e9, 1e9, -1e9, -1e9]; b[0] = Math.min(b[0], pos[0] * mw / 100 - d / 2); b[1] = Math.min(b[1], pos[1] * mh / 100 - d / 2); b[2] = Math.max(b[2], pos[0] * mw / 100 + d / 2); b[3] = Math.max(b[3], pos[1] * mh / 100 + d / 2); }
    return { ap, pos, d, l };
  });
  for (const { ap, pos, d, l } of rings) {
    const k = Math.min(1, l.length / 6);
    map.append(el("div", { class: "tapw" + (l.length ? " on" : ""), style: `left:${pos[0]}%;top:${pos[1]}%;width:${d}px;height:${d}px;--k:${k}` }, el("b", { text: ap.name, style: `font-size:${Math.max(11, Math.min(26, d * 0.17))}px` }), l.length ? el("small", { text: l.length + " เครื่อง" }) : null));
    if (!l.length) continue;
    const c1 = Math.floor(Math.PI * d * 0.72 / SL), n1 = Math.min(l.length, c1), n2 = l.length - n1, lay = el("div", { class: "tapc", style: `left:${pos[0]}%;top:${pos[1]}%;width:${d}px;height:${d}px` });
    l.forEach((r, i) => {
      const o = i < n1, n = o ? n1 : n2, j = o ? i : i - n1, R = d * (o ? 0.36 : 0.2), ang = -Math.PI / 2 + (j / n) * 2 * Math.PI + (o ? 0 : Math.PI / n);
      const dot = mkDot(r); dot.style.marginLeft = Math.round(Math.cos(ang) * R - 6) + "px"; dot.style.marginTop = Math.round(Math.sin(ang) * R - 6) + "px";
      lay.append(dot);
    });
    map.append(lay);
  }
  M.zones.forEach((z0) => {
    const ds = (by.get(z0.n) || []).filter((r) => !inRing.has(r));
    // a little bigger than the drawing, and grown further when its ring / dots would not fit (never past the map edge)
    const z = { ...z0 }, pad = 0.35; z.x = Math.max(0, z.x - pad); z.w = Math.min(100 - z.x, z.w + pad * 2); const padY = 0.5; z.y = Math.max(0, z.y - padY); z.h = Math.min(100 - z.y, z.h + padY * 2);
    let grown = false;
    const rb = ringNeed[z0.n];
    if (rb) {   // the rectangle always wraps its ring(s): moves and grows to match them (room on top for the zone number)
      const L = Math.max(0, Math.min(z.x * mw / 100, rb[0] - 10)), T = Math.max(0, Math.min(z.y * mh / 100, rb[1] - 26)), R = Math.min(mw, Math.max((z.x + z.w) * mw / 100, rb[2] + 10)), B = Math.min(mh, Math.max((z.y + z.h) * mh / 100, rb[3] + 10 + (ds.length ? 26 : 0)));
      if (Math.abs(L - z.x * mw / 100) + Math.abs(T - z.y * mh / 100) + Math.abs(R - (z.x + z.w) * mw / 100) + Math.abs(B - (z.y + z.h) * mh / 100) > 1) grown = true;
      z.x = L / mw * 100; z.y = T / mh * 100; z.w = (R - L) / mw * 100; z.h = (B - T) / mh * 100;
    }
    if (ds.length) {
      if (z.w * mw / 100 < SL * 3 + 14) { const nw = (SL * 3 + 14) / mw * 100; z.w = Math.min(nw, 100); z.x = Math.min(z.x, 100 - z.w); grown = true; }
      const cols = Math.max(1, Math.floor((z.w * mw / 100 - 14) / SL)), rws = Math.ceil(ds.length / cols), nh = (rws * SL + 40) / mh * 100;
      if (nh > z.h) { z.h = Math.min(nh, 100); z.y = Math.max(0, Math.min(z.y, 100 - z.h)); grown = true; }
    }
    const all = (by.get(z0.n) || []);
    const box = el("div", { class: "tz" + (grown ? " grown" : "") + (z.door ? " door" : "") + (trkOffice(z) ? " office" : "") + (sel && sel.z && sel.z.n === z.n && !routing ? " hit" : "") + (!routing && weak.some((w) => w.z.n === z.n) ? " weak" : "") + (trkUi.zone === z.n && !sel ? " sel" : "") + (trkUi.apHot && trkUi.zone === z.n ? " hot" : "") + (steps && steps.some((s) => s.z === z.n) ? " rt" : ""), style: `left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%`, title: zoneName(z0) },
      el("span", { class: "tn" }, String(z.n), el("i", { text: z.name || "" })),
      all.length ? el("span", { class: "tc", text: String(all.length) }) : null,
      el("div", { class: "td" }, ...ds.slice(0, 60).map(mkDot)));
    box.addEventListener("click", () => { trkUi.pick = null; trkUi.apHot = ""; trkUi.zone = trkUi.zone === z.n && !trkUi.serial ? 0 : z.n; trkUi.serial = ""; trkUi.matches = null; trkUi.route = false; $("tQ").value = ""; syncRouteChip(); trkRender(); });
    map.append(box);
  });
  map.querySelectorAll(".tapx,.tcall").forEach((e) => e.remove());
  const hot = trkUi.apHot && M.aps.find((p) => p.name === trkUi.apHot);
  if (hot && !sel) {
    const pos = trkApPos().get(hot), zz = trkZ(hot.zone);
    if (pos) {
      map.append(el("div", { class: "tapx", style: `left:${pos[0]}%;top:${pos[1]}%` }, el("i", { text: "📶" }), el("b", { text: hot.name })));
      map.append(el("div", { class: "tcall", style: `left:${Math.min(70, Math.max(2, pos[0] - 14))}%;top:${Math.min(80, pos[1] + 9)}%` }, "📍 อยู่ตรงนี้", el("small", { text: hot.name + " · " + zoneName(zz) })));
    }
  }
  const pin = $("tPin");
  pin.hidden = !(sel && sel.z && !routing);
  if (!pin.hidden) { pin.style.left = sel.z.x + sel.z.w / 2 + "%"; pin.style.top = sel.z.y + sel.z.h * 0.7 + "%"; $("tPinTag").textContent = trkName(sel.x); }
  const svg = $("tRoute");
  svg.replaceChildren();
  if (steps && steps.length) {
    const ns = "http://www.w3.org/2000/svg", mk = (t, a) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const seen = {}, pts = steps.map((s) => { seen[s.z] = (seen[s.z] || 0) + 1; const [cx, cy] = trkCtr(trkZ(s.z)), o = (seen[s.z] - 1) * 14; return [cx + o, cy + o * 0.6]; });
    const defs = mk("defs", {}), mkr = mk("marker", { id: "tar", viewBox: "0 0 8 8", refX: 6, refY: 4, markerWidth: 6, markerHeight: 6, orient: "auto" });
    mkr.append(mk("path", { d: "M0 0L8 4L0 8z", fill: "#7cc8ff" })); defs.append(mkr); svg.append(defs);
    pts.forEach((p, i) => { if (!i) return; const a = pts[i - 1], my = (a[1] + p[1]) / 2 - 10 - Math.min(14, Math.hypot(p[0] - a[0], p[1] - a[1]) / 6); svg.append(mk("path", { class: "rseg", "marker-end": "url(#tar)", d: `M${a[0]} ${a[1]} Q${(a[0] + p[0]) / 2} ${my} ${p[0]} ${p[1]}` })); });
    pts.forEach((p, i) => { const g = mk("g", { class: "rn" + (i === 0 ? " f" : i === pts.length - 1 ? " l" : "") }); g.append(mk("circle", { cx: p[0], cy: p[1], r: 7 })); const t = mk("text", { x: p[0], y: p[1] }); t.textContent = String(i + 1); g.append(t); svg.append(g); });
  }
}
/** hover on a dot (map) or a chip (right side): both light up together and the map shows the name tag */
function trkHover(serial, fromMap) {
  document.querySelectorAll(".tdot.hl,.tzc.hl,.tzchips button.hl").forEach((e) => e.classList.remove("hl"));
  const tag = $("tHov"); if (tag) tag.hidden = true;
  if (!serial) return;
  document.querySelectorAll('[data-s="' + serial + '"]').forEach((e) => e.classList.add("hl"));
  const dot = document.querySelector('#tMap .tdot[data-s="' + serial + '"]'), map = $("tMap");
  if (!dot || !map || !tag) return;
  const a = dot.getBoundingClientRect(), b = map.getBoundingClientRect(), x = trkAll().find((y) => y.serial === serial);
  tag.textContent = x ? trkName(x) : serial.slice(-6);
  tag.style.left = Math.min(b.width - 8, Math.max(8, a.left + a.width / 2 - b.left)) + "px"; tag.style.top = Math.max(18, a.top - b.top - 8) + "px"; tag.hidden = false;
}
/** right side for a picked zone: close-up of the zone with every device named, picked (blinking) ones first */
function trkZoneView(box, rows) {
  const z = trkZ(trkUi.zone), l = rows.filter((r) => r.z && r.z.n === trkUi.zone), pk = trkUi.pick || new Set();
  const mine = l.filter((r) => pk.has(r.x.serial)), rest = l.filter((r) => !pk.has(r.x.serial));
  const chip = (r) => { const b = el("button", { class: pk.has(r.x.serial) ? "pk" : "", onclick: () => trkSelect(r.x.serial) }, el("i", { class: trkDot(r) }), trkName(r.x), el("small", { text: r.kind === "bad" ? "เงียบ" : (r.x.charging ? "⚡ " : "") + (r.x.battery ?? "-") + "%" })); b.dataset.s = r.x.serial; b.addEventListener("mouseenter", () => trkHover(r.x.serial)); b.addEventListener("mouseleave", () => trkHover(null)); return b; };
  const zs = [...new Set(rows.filter((r) => pk.has(r.x.serial) && r.z).map((r) => r.z.n))];
  trkFill(box, el("h3", {}, (trkOffice(z) ? "🏢 " : "") + zoneName(z), el("small", { text: l.length + " เครื่อง" })),
    zs.length > 1 ? el("div", { class: "tzsw" }, ...zs.map((n) => el("button", { class: n === trkUi.zone ? "on" : "", text: zoneName(trkZ(n)), onclick: () => { trkUi.zone = n; trkRender(); } }))) : null,
    trkOffice(z) ? el("div", { class: "toffn", text: "เครื่องในโซนนี้ถูกเอาเข้าออฟฟิศ: เก็บ · ชาร์จ · ส่งแอดมิน ไม่นับเป็นเครื่องหาย และไม่แจ้งเตือนแม้จะเงียบ" }) : null,
    mine.length ? el("div", { class: "tzsec", text: "🟡 เครื่องที่ถามตำแหน่ง (กะพริบบนแผนที่) · " + mine.length }) : null,
    mine.length ? el("div", { class: "tzchips one" }, ...mine.map(chip)) : null,
    rest.length ? el("div", { class: "tzsec", text: (mine.length ? "เครื่องอื่นในโซนนี้ · " : "เครื่องในโซนนี้ · ") + rest.length }) : null,
    rest.length ? el("div", { class: "tzchips" }, ...rest.map(chip)) : null,
    !l.length ? el("div", { class: "tnote", text: "ไม่มีเครื่องในโซนนี้" }) : null,
    l.length ? el("div", { class: "thint", text: "ชี้ชื่อ = จุดบนแผนที่สว่างพร้อมป้ายชื่อ · ชี้จุดบนแผนที่ = ชื่อในรายการสว่าง · กดเพื่อดูละเอียด" }) : null);
}
function trkPanelDraw(rows) {
  const box = $("tPanel"), sel = trkSel(rows);
  if (sel) return trkUi.route ? trkRouteView(box, sel) : trkFoundView(box, sel);
  if (trkUi.matches) {
    const l = trkUi.matches.map((s) => rows.find((r) => r.x.serial === s)).filter(Boolean);
    box.replaceChildren(el("h3", {}, `พบ ${l.length} เครื่อง`, el("small", { text: "กดเพื่อดูตำแหน่ง" })),
      el("div", { class: "tzchips" }, ...l.slice(0, 80).map((r) => el("button", { onclick: () => trkSelect(r.x.serial) }, el("i", { class: trkDot(r) }), trkName(r.x), el("small", { text: zoneName(r.z).replace("โซน ", "โซน") })))));
    return;
  }
  if (trkUi.q) { trkFill(box, el("h3", { text: "ไม่พบเครื่อง “" + trkUi.q + "”" }), el("div", { class: "tnote", text: "ลองพิมพ์แค่เลขท้าย เช่น 0142 · หรือเครื่องนี้ยังไม่ได้ลงแอปติดตาม" })); return; }
  if (trkUi.apHot) {
    const z = trkZ(trkUi.zone), here = rows.filter((r) => { const m = trkAp(r.x.bssid); return m && m.ap.name === trkUi.apHot; }), near = rows.filter((r) => r.z && r.z.n === trkUi.zone && !here.includes(r));
    trkFill(box, el("h3", {}, "📍 " + trkUi.apHot + " · " + zoneName(z), el("small", { text: here.length + " เครื่องต่ออยู่" })),
      here.length ? el("div", { class: "tzchips" }, ...here.map((r) => el("button", { onclick: () => trkSelect(r.x.serial) }, el("i", { class: trkDot(r) }), trkName(r.x), el("small", { text: r.x.rssi != null ? r.x.rssi + " dBm" : "" })))) : el("div", { class: "tnote", text: "ตอนนี้ไม่มีเครื่องต่ออยู่ที่ AP นี้ (ในข้อมูลที่เว็บมี) · โซนนี้คือบริเวณที่ AP ตัวนี้ครอบคลุม" }),
      near.length ? el("div", { class: "thint", text: "เครื่องอื่นในโซนเดียวกัน: " + near.map((r) => trkName(r.x)).join(", ") }) : null);
    return;
  }
  if (trkUi.zone) return trkZoneView(box, rows);
  const none = rows.filter((r) => !r.z).length;
  trkFill(box, el("h3", { text: "🗺 ดูเครื่องในโซน" }), el("div", { class: "tnote", style: "font-size:15px", text: "กดโซนบนแผนที่ เพื่อดูชื่อเครื่องทั้งหมดในโซนนั้น หรือพิมพ์ชื่อ/เลขเครื่องในช่องค้นหาด้านบน" }),
    none ? el("div", { class: "tnote", text: `ไม่รู้โซน ${none} เครื่อง (AP ไม่อยู่ในตาราง / Location ปิด / ไม่ได้ต่อ Wi-Fi) · ดูได้ที่ 📋 รายชื่อเครื่อง` }) : null);
}
function trkFoundView(box, r) {
  const { x, z } = r, ap = trkAp(x.bssid), weak = trkWeak(x, z && z.n);
  const status = r.kind === "of" ? ["เข้าออฟฟิศแล้ว · ไม่แจ้งเตือน", "var(--of)"] : r.kind === "bad" ? [`เงียบ ${trkDur(Date.now() - x.last_at)} · ตำแหน่งล่าสุด`, "var(--bd)"] : [`ส่งข้อมูลอยู่ · ${trkAgo(x.last_at)}`, "var(--ok)"];
  const why = trkWhy(r);
  const why0 = !z ? (x.loc === 0 ? "Location ปิด อ่าน AP ไม่ได้" : x.wifi === 0 ? "Wi-Fi ปิด" : x.bssid ? "AP นี้ไม่อยู่ในตาราง AP" : "ไม่ได้ต่อ Wi-Fi") : "";
  box.replaceChildren(el("div", { class: "tfound" },
    svgUse("tpda", 44, 70, "0 0 34 54"),
    el("div", { class: "tsn", text: trkName(x) }), el("div", { class: "tnote", style: "margin:0", text: x.serial.slice(-6) + (x.app_ver ? " · แอป v" + x.app_ver : "") }),
    el("div", { style: "color:" + status[1], text: status[0] }),
    x.fromAdb ? el("div", { class: "tnote", style: "margin:2px 0", text: (() => { const dv = devices.get(x.serial), live = dv && !dv.closed; if (x.mon) return (x.mon.up ? "ตำแหน่งจากตัวกลาง · อ่านล่าสุด " : "ต่อไม่ได้แล้ว · ตำแหน่งล่าสุด ") + fmtTime(x.last_at); return live ? "ตำแหน่งจาก Wi-Fi debug · อ่านล่าสุด " + fmtTime(x.last_at) + " (ปัจจุบัน)" : "ไม่ได้ต่อแล้ว · ตำแหน่งล่าสุดก่อนหลุด " + fmtTime(x.last_at); })() }) : null, why ? el("span", { class: "ttag low", text: why }) : null,
    el("div", { class: "tzl s" }, el("span", { text: trkOffice(z) ? "🏢" : z ? "🎯" : "❓" }),
      el("div", {}, el("b", { text: zoneName(z) }), el("small", { text: !z ? why0 : trkOffice(z) ? "อยู่ในออฟฟิศ · เก็บ/ชาร์จ/ส่งแอดมิน" : (r.kind === "bad" ? "ที่อยู่ล่าสุด" : "สัญญาณแรงสุด · น่าจะอยู่ตรงนี้") + (ap ? " · " + ap.ap.name + (ap.how === "near" ? " (≈)" : "") : "") })),
      z ? trkBarsEl(trkBars(x.rssi), "var(--ok)") : null),
    ...weak.map((w) => el("div", { class: "tzl y" }, el("span", { text: "⚠️" }), el("div", {}, el("b", { text: zoneName(w.z) }), el("small", { text: "สัญญาณอ่อนติดมา · อาจอยู่แถวรอยต่อ" })), trkBarsEl(trkBars(w.rssi), "var(--wn)"))),
    el("div", { class: "tmeta" }, el("div", {}, el("b", { text: x.battery != null ? x.battery + "%" + (x.charging ? " ⚡" : "") : "-" }), el("small", { text: "แบต" })), el("div", {}, el("b", { text: x.screen === 1 ? "เปิด" : x.screen === 0 ? "ดับ" : "-" }), el("small", { text: "จอ" })), el("div", {}, el("b", { text: (x.model || "-").slice(0, 8) }), el("small", { text: "รุ่น" }))),
    x.ev ? el("div", { class: "tnote", text: `เหตุการณ์ล่าสุด: ${TRK_EV[x.ev] || x.ev} · ${trkAgo(x.ev_at)}` }) : null,
    monBtn(x.serial),
    el("div", { class: "thint", text: "อยากดูว่าเครื่องนี้เดินไปไหนมา · เปิดปุ่ม 🧭 เส้นทางเครื่อง เหนือแผนที่" })));
}
const TRK_RANGES = { "1h": ["1 ชม.", () => Date.now() - 3600e3], today: ["วันนี้", () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }], "3d": ["3 วัน", () => Date.now() - 3 * 86400e3], "14d": ["14 วัน", () => Date.now() - 14 * 86400e3] };
/** history rows -> places in order: one step per change of zone */
function trkSteps(rowsDesc) {
  const out = [];
  for (const h of [...rowsDesc].reverse()) {
    if (!h.bssid) continue;
    const a = trkAp(h.bssid), z = a && a.ap.zone;
    if (!z || !trkZ(z) || (out.length && out[out.length - 1].z === z)) continue;
    out.push({ t: h.at, z });
  }
  return out;
}
function trkRouteView(box, r) {
  const { x } = r, c = trkHistC;
  const back = el("button", { class: "tback", text: "‹ กลับไปผลค้นหา", onclick: () => { trkUi.route = false; syncRouteChip(); trkRender(); } });
  const rng = el("div", { class: "trng" }, ...Object.entries(TRK_RANGES).map(([k, [lab]]) => el("button", { class: k === trkUi.range ? "on" : "", text: lab, onclick: () => { trkUi.range = k; trkHistC = null; trkRender(); } })));
  if (!c || c.serial !== x.serial || c.range !== trkUi.range) {
    box.replaceChildren(back, el("h3", { text: "🕘 เส้นทาง " + trkName(x) }), rng, el("div", { class: "tnote", text: "กำลังโหลดประวัติ…" }));
    trkRouteLoad(x.serial, trkUi.range);
    return;
  }
  if (c.err) { box.replaceChildren(back, el("h3", { text: "🕘 เส้นทาง " + trkName(x) }), rng, el("div", { class: "tnote", text: "โหลดประวัติไม่ได้: " + c.err })); return; }
  const steps = c.steps, now = x.last_at || Date.now();
  box.replaceChildren(back, el("h3", {}, "🕘 เส้นทาง " + trkName(x), el("small", { text: steps.length + " จุด" })), rng,
    steps.length ? el("div", { class: "ttl" }, ...steps.map((s, i) => {
      const next = steps[i + 1], last = !next, z = trkZ(s.z);
      return el("div", { class: "st" + (i === 0 ? " f" : last ? " l" : ""), "data-i": String(i + 1) },
        el("span", { class: "tm", text: new Date(s.t).toLocaleString("th-TH", { day: c.range === "today" || c.range === "1h" ? undefined : "2-digit", month: c.range === "today" || c.range === "1h" ? undefined : "2-digit", hour: "2-digit", minute: "2-digit" }) }),
        el("b", { text: zoneName(z) }), el("small", { text: (last ? (r.kind === "bad" ? "เงียบ · ตำแหน่งล่าสุด" : "ตอนนี้อยู่ตรงนี้") : "อยู่ " + trkDur(next.t - s.t)) + (trkOffice(z) ? " · ออฟฟิศ" : "") }));
    })) : el("div", { class: "tnote", text: "ช่วงนี้ยังไม่มีการย้ายโซนที่ระบบรู้ (เครื่องอยู่ที่เดิม หรือ AP ยังไม่อยู่ในตาราง)" }),
    el("div", { class: "tnote", text: "เส้นลากจากโซนหนึ่งไปอีกโซนตามลำดับเวลา ไม่ใช่เส้นทางเดินจริง · ระบบเก็บประวัติ 14 วัน เฉพาะตอนเปลี่ยน AP" }));
}
async function trkRouteLoad(serial, range) {
  const seq = ++trkSeq;
  let rows = [], err = "";
  try { rows = await auth.apiGet("/api/tracker/hist?serial=" + encodeURIComponent(serial) + "&since=" + TRK_RANGES[range][1]()); } catch (e) { err = e.message; }
  if (seq !== trkSeq) return;
  trkHistC = { serial, range, err, steps: err ? [] : trkSteps(rows) };
  const x = trkAll().find((y) => y.serial === serial);
  const cz = x && trkZoneOf(x);
  if (cz && trkHistC.steps.length && trkHistC.steps[trkHistC.steps.length - 1].z !== cz.n) trkHistC.steps.push({ t: x.last_at, z: cz.n });
  trkRender();
}
function trkAlerts(rows) {
  const bad = rows.filter((r) => r.kind === "bad").sort((a, b) => (a.x.last_at || 0) - (b.x.last_at || 0)), low = rows.filter((r) => r.kind === "low").sort((a, b) => a.x.battery - b.x.battery);
  const all = [...bad, ...low];
  trkFill($("tAlerts"), el("h3", {}, "🚨 ต้องดู", el("small", { text: all.length ? all.length + " เครื่อง" : "" })),
    ...(all.length ? all.slice(0, 8).map((r) => {
      const why = trkWhy(r);
      return el("button", { class: "tal" + (r.kind === "low" ? " w" : ""), onclick: () => trkSelect(r.x.serial) }, el("span", { text: r.kind === "bad" ? "📴" : "🔋" }),
        el("div", {}, el("b", { text: trkName(r.x) + " · " + (r.kind === "bad" ? "เงียบ " + trkDur(Date.now() - r.x.last_at) : "แบต " + r.x.battery + "%") }), el("small", { text: `ล่าสุด ${zoneName(r.z)}${r.kind === "bad" && r.x.battery != null ? " · แบต " + r.x.battery + "%" : ""}${why ? " · " + why : ""}` })));
    }) : [el("div", { class: "tnote", text: rows.length ? "ไม่มีเครื่องที่ต้องดู ✓" : "ยังไม่มีเครื่องที่ลงแอปติดตาม · ไปที่ 📲 ลงแอป" })]),
    all.length > 8 ? el("div", { class: "tnote", text: `…และอีก ${all.length - 8} เครื่อง (ดูทั้งหมดที่ 📋 รายชื่อเครื่อง)` }) : null);
}
function trkListDraw(rows) {
  document.querySelectorAll("#tFilt button").forEach((b) => b.classList.toggle("on", b.dataset.f === trkUi.filt));
  const q = trkUi.listQ.trim().toLowerCase();
  const macBy = new Map(registryRows().map((r) => [r.serial, r]));
  const l = rows.filter((r) => (trkUi.filt === "all" || (trkUi.filt === "nz" ? !r.z : r.kind === trkUi.filt)) && (!q || (trkName(r.x) + " " + r.x.serial).toLowerCase().includes(q)))
    .sort((a, b) => ((b.kind === "bad") - (a.kind === "bad")) || (b.x.last_at || 0) - (a.x.last_at || 0));
  $("trkTable").replaceChildren(...(l.length ? l.slice(0, 500).map((r) => {
    const { x } = r, ap = trkAp(x.bssid), why = trkWhy(r);
    return el("tr", {},
      el("td", {}, el("b", { text: trkName(x) }), el("div", { class: "tnote", style: "margin:0", text: x.serial.slice(-6) + (x.app_ver ? " · v" + x.app_ver : "") })),
      trkMacCell(macBy.get(x.serial)),
      el("td", {}, el("span", { class: "ttag " + r.kind, text: TRK_KIND[r.kind] }), why ? el("div", { class: "tnote", style: "margin:2px 0 0", text: why }) : null),
      el("td", { text: zoneName(r.z) }),
      el("td", { text: x.loc === 0 ? "Location ปิด" : x.wifi === 0 ? "Wi-Fi ปิด" : ap ? ap.ap.name : x.bssid || "-", title: (x.bssid || "") + (x.rssi != null ? " · สัญญาณ " + x.rssi + " dBm" : "") }),
      el("td", { text: x.battery != null ? x.battery + "%" : "-" }),
      el("td", { text: trkAgo(x.last_at) }),
      el("td", { text: x.ev ? `${TRK_EV[x.ev] || x.ev} · ${trkAgo(x.ev_at)}` : "-" }),
      el("td", {}, el("button", { text: "ดูบนแผนที่", onclick: () => trkSelect(x.serial) })));
  }) : [el("tr", {}, el("td", { colspan: "9", class: "tnote", text: (trkList || []).length ? "ไม่มีเครื่องในหมวดนี้" : "ยังไม่มีเครื่องที่ลงแอปติดตาม · ไปที่ 📲 ลงแอป" }))]));
}
// Wi-Fi MAC kept in the device register (read over USB at the desk, from any computer); shown here to copy to Flash IT
function trkMacCell(r) {
  r = r || {};
  const copy = (m) => el("button", { class: "mini", text: "📋", title: "คัดลอก " + m, onclick: () => navigator.clipboard.writeText(m).then(() => log("คัดลอก MAC " + m + " แล้ว")).catch(() => log("คัดลอกไม่ได้ · MAC " + m)) });
  const lines = [];
  if (r.wifiMac) lines.push(el("div", {}, el("b", { text: r.wifiMac }), copy(r.wifiMac)));
  if (r.wifiMacUsed && r.wifiMacUsed !== r.wifiMac) lines.push(el("div", { class: "tnote", style: "margin:2px 0 0" }, el("span", { text: "ต่อ Wi-Fi: " + r.wifiMacUsed }), copy(r.wifiMacUsed)));
  if (lines.length) return el("td", {}, ...lines);
  return el("td", {}, el("span", { class: "tnote", style: "margin:0", text: (r.macTried || r.macSeenAt) ? "อ่านไม่ได้ · เสียบอีกครั้ง" : "เสียบสายที่โต๊ะอ่าน" }));
}
function trkSelect(serial) {
  trkUi.serial = serial; trkUi.zone = 0; trkUi.matches = null; trkUi.q = ""; trkLiveAt = 0; trkUi.pick = null;
  const x = trkAll().find((y) => y.serial === serial);
  $("tQ").value = x ? trkName(x) : "";
  trkPaneShow("map"); trkRender();
}
function trkSearch(raw) {
  const q = String(raw || "").trim().toLowerCase();
  trkUi.q = q; trkUi.serial = ""; trkUi.matches = null; trkUi.zone = 0; trkUi.apHot = ""; trkUi.blink = null; trkUi.pick = null;
  const apq = q.replace(/[\s_-]/g, "");
  const hitAp = apq && /ap/.test(apq) ? trkMapNow().aps.find((p) => p.name.toLowerCase().replace(/[\s_-]/g, "") === apq) || trkMapNow().aps.find((p) => p.name.toLowerCase().replace(/[\s_-]/g, "").endsWith(apq)) : null;
  if (hitAp) { trkUi.apHot = hitAp.name; trkUi.zone = hitAp.zone; trkUi.route = false; syncRouteChip(); return trkRender(); }
  if (q) {
    const m = trkAll().filter((x) => (trkName(x) + " " + x.serial).toLowerCase().includes(q));
    if (m.length === 1) { trkUi.serial = m[0].serial; trkLiveAt = 0; } else if (m.length > 1) trkUi.matches = m.map((x) => x.serial);
  }
  if (!trkUi.serial) { trkUi.route = false; syncRouteChip(); }
  trkRender();
}
function syncRouteChip() { const b = document.querySelector('#tChips [data-o="route"]'); if (b) b.classList.toggle("on", trkUi.route); }

/* AP positions: the owner's x/y (in % of the map), else spread inside the zone it belongs to */
function trkApPos() {
  const M = trkMapNow(), out = new Map(), by = {};
  for (const ap of M.aps) if (ap.x != null && ap.y != null) out.set(ap, [ap.x, ap.y]); else (by[ap.zone] = by[ap.zone] || []).push(ap);
  for (const [zn, l] of Object.entries(by)) {
    const z = trkZ(+zn); if (!z) continue;
    l.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    const tall = z.h * 3.46 > z.w * 4.62 * 1.2;
    l.forEach((ap, k) => { const f = (k + 1) / (l.length + 1); out.set(ap, tall ? [z.x + z.w / 2, z.y + z.h * f] : [z.x + z.w * f, z.y + z.h / 2]); });
  }
  return out;
}
function trkZonesInto(map, withNames) {
  map.querySelectorAll(".tz").forEach((e) => e.remove());
  return trkMapNow().zones.map((z) => { const b = el("div", { class: "tz" + (z.door ? " door" : "") + (trkOffice(z) ? " office" : ""), style: `left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%` }, el("span", { class: "tn" }, String(z.n), el("i", { text: withNames ? z.name || "" : "" }))); map.append(b); return [b, z]; });
}
function trkApOpen() {
  const M = trkMapNow(), pos = trkApPos(), rows = trkRows(), map = $("apMap");
  const cnt = new Map(); for (const r of rows) { const a = trkAp(r.x.bssid); if (a) cnt.set(a.ap, (cnt.get(a.ap) || 0) + 1); }
  trkZonesInto(map, true);
  map.querySelectorAll(".ap").forEach((e) => e.remove());
  const els = new Map();
  for (const ap of M.aps) {
    const p = pos.get(ap); if (!p) continue;
    const e = el("div", { class: "ap" + (cnt.get(ap) ? "" : " off"), style: `left:${p[0]}%;top:${p[1]}%` }, el("div", { class: "r" }), el("div", { class: "p" }), el("span", { class: "k", text: String(cnt.get(ap) || 0) }), el("span", { class: "t", text: ap.name.replace(/^21AP\s*/i, "AP") }));
    map.append(e); els.set(ap, e);
  }
  const quiet = M.aps.filter((a) => !cnt.get(a)).length;
  $("apSub").textContent = `${M.aps.length} ตัว · ตำแหน่งที่ยังไม่ได้ลากวางจะกระจายในโซนของมันเอง (แก้ที่ ✏️ โซน / AP)`;
  $("apSum").replaceChildren(...[[M.aps.length, "AP ทั้งหมด", ""], [M.aps.length - quiet, "มีเครื่องต่อ", "var(--ok)"], [quiet, "ไม่มีเครื่องต่อ", quiet ? "var(--bd)" : ""]].map(([v, l, c]) => el("div", {}, el("b", { text: String(v), style: c ? "color:" + c : "" }), el("small", { text: l }))));
  const groups = new Map(); for (const ap of M.aps) { (groups.get(ap.zone) || groups.set(ap.zone, []).get(ap.zone)).push(ap); }
  $("apList").replaceChildren(...(M.aps.length ? [...groups.keys()].sort((a, b) => a - b).map((zn) => el("div", { class: "tzg" },
    el("h4", {}, zn ? zoneName(trkZ(zn)) : "ยังไม่กำหนดโซน", el("span", { text: groups.get(zn).length + " AP" })),
    ...groups.get(zn).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).map((ap) => el("button", { class: "tapr" + (cnt.get(ap) ? "" : " off"), onclick: (ev) => { els.forEach((e, k) => e.classList.toggle("on", k === ap)); document.querySelectorAll("#apList .tapr").forEach((b) => b.classList.toggle("on", b === ev.currentTarget)); } },
      el("i"), el("div", {}, el("b", { text: ap.name }), el("small", { text: ap.mac })), el("em", { text: cnt.get(ap) ? cnt.get(ap) + " เครื่อง" : "ไม่มีเครื่องต่อ" }))))) : [el("div", { class: "tnote", text: "ยังไม่มีตาราง AP · เจ้าของใส่ได้ที่ ✏️ โซน / AP" })]));
  $("apOv").classList.add("show");
}

/* owner: drag a zone to move it, drag its corner to resize; drag an AP square to where it hangs */
function trkDragable(box, z, map) {
  box.classList.add("edit");
  const grip = el("i", { class: "tgrip" });
  box.append(grip);
  box.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".tap")) return;
    const r = map.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, o = { ...z }, size = e.target === grip;
    box.setPointerCapture(e.pointerId);
    const mv = (ev) => {
      const dx = (ev.clientX - sx) / r.width * 100, dy = (ev.clientY - sy) / r.height * 100;
      if (size) { z.w = +Math.max(3, Math.min(100 - z.x, o.w + dx)).toFixed(1); z.h = +Math.max(3, Math.min(100 - z.y, o.h + dy)).toFixed(1); }
      else { z.x = +Math.max(0, Math.min(100 - z.w, o.x + dx)).toFixed(1); z.y = +Math.max(0, Math.min(100 - z.h, o.y + dy)).toFixed(1); }
      Object.assign(box.style, { left: z.x + "%", top: z.y + "%", width: z.w + "%", height: z.h + "%" });
    };
    const up = () => { box.removeEventListener("pointermove", mv); box.removeEventListener("pointerup", up); };
    box.addEventListener("pointermove", mv); box.addEventListener("pointerup", up);
  });
}
function trkEditDraw() {
  const map = $("tEditMap"), M = trkMap;
  if (!M) return;
  $("tDirty").hidden = !trkDirty();
  map.querySelectorAll(".tap").forEach((e) => e.remove());
  trkZonesInto(map, true).forEach(([b, z]) => trkDragable(b, z, map));
  const pos = trkApPos();
  for (const ap of M.aps) {
    const p = pos.get(ap); if (!p) continue;
    const e = el("div", { class: "tap", style: `left:${p[0]}%;top:${p[1]}%`, title: ap.name + " · ลากไปวางตรงที่ติดตั้ง" }, el("span", { text: ap.name.replace(/^21AP\s*/i, "AP") }));
    e.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); e.setPointerCapture(ev.pointerId);
      const r = map.getBoundingClientRect();
      const mv = (m) => { ap.x = +Math.max(0, Math.min(100, (m.clientX - r.left) / r.width * 100)).toFixed(1); ap.y = +Math.max(0, Math.min(100, (m.clientY - r.top) / r.height * 100)).toFixed(1); e.style.left = ap.x + "%"; e.style.top = ap.y + "%"; };
      const up = () => { e.removeEventListener("pointermove", mv); e.removeEventListener("pointerup", up); };
      e.addEventListener("pointermove", mv); e.addEventListener("pointerup", up);
    });
    map.append(e);
  }
  trkEditor();
}
function trkEditStart() {
  if (auth.me.role !== "admin") return;
  trkEdit = true;
  trkMap = JSON.parse(JSON.stringify(trkMapNow()));
  trkMap.alias = trkMap.alias || {};
  trkSnap = JSON.stringify(trkMap);
  trkEditDraw();
}
const trkDirty = () => trkEdit && !!trkMap && JSON.stringify(trkMap) !== trkSnap;
/** leaving the editor with changes that are not saved: ask first (a pasted AP list is lost otherwise) */
async function trkMayLeave() {
  if (trkPane !== "edit" || !trkDirty()) return true;
  return confirmBox("ยังไม่ได้กด 💾 บันทึก\nถ้าออกตอนนี้ ที่แก้ไว้ (เช่น รายการ AP ที่วางไว้) จะหายทั้งหมด\n\nออกโดยไม่บันทึก?");
}
function trkEditor() {
  const M = trkMap;
  $("feZones").replaceChildren(...M.zones.map((z) => el("div", { class: "fezone" },
    el("span", { class: "tfn", text: String(z.n) }),
    (() => { const i = el("input", { type: "text", placeholder: "ชื่อโซน", maxlength: "30" }); i.value = z.name || ""; i.addEventListener("input", () => { z.name = i.value.trim(); }); i.addEventListener("change", trkEditDraw); return i; })(),
    (() => { const c = el("input", { type: "checkbox" }); c.checked = !!z.door; c.addEventListener("change", () => { z.door = c.checked; trkEditDraw(); }); return el("label", {}, c, " ประตูรถ"); })(),
    (() => { const c = el("input", { type: "checkbox" }); c.checked = trkOffice(z); c.addEventListener("change", () => { z.office = c.checked; trkEditDraw(); }); return el("label", {}, c, " ออฟฟิศ (ไม่เตือน)"); })(),
    el("button", { class: "red", text: "ลบ", onclick: () => { M.zones = M.zones.filter((y) => y !== z); M.aps.forEach((a) => { if (a.zone === z.n) a.zone = 0; }); trkEditDraw(); } }))));
  const zSel = (ap) => { const sel = el("select", {}, el("option", { value: "0", text: "-" }), ...M.zones.map((z) => el("option", { value: String(z.n), text: zoneName(z) }))); sel.value = String(ap.zone || 0); sel.addEventListener("change", () => { ap.zone = +sel.value; delete ap.x; delete ap.y; trkEditDraw(); }); return sel; };
  $("feAps").replaceChildren(...(M.aps.length ? M.aps.map((ap) => el("tr", {}, el("td", { text: ap.name }), el("td", { class: "mono", text: ap.mac }), el("td", {}, zSel(ap)),
    el("td", {}, el("button", { class: "red", text: "ลบ", onclick: () => { M.aps = M.aps.filter((y) => y !== ap); trkEditDraw(); } })))) : [el("tr", {}, el("td", { colspan: "4", class: "tnote", text: "ยังไม่มี: วางรายการด้านบนแล้วกด นำเข้า" }))]));
  // access point numbers devices report that are not in the table: match them by hand
  const unk = [...new Set((trkList || []).map((x) => x.bssid).filter((b) => b && !trkAp(b)))];
  $("feUnk").hidden = !unk.length;
  $("feUnkList").replaceChildren(...unk.map((b) => {
    const sel = el("select", {}, el("option", { value: "", text: "เลือก AP" }), ...M.aps.map((a) => el("option", { value: a.name, text: a.name })));
    sel.addEventListener("change", () => { if (sel.value) { M.alias[b] = sel.value; trkEditDraw(); } });
    const who = (trkList || []).filter((x) => x.bssid === b).map(trkName).join(", ");
    return el("div", { class: "row" }, el("span", { class: "mono", text: b }), el("span", { class: "tnote", style: "margin:0", text: who }), sel);
  }));
}
/** "BPL_AP-04 78:45:58:13:BA:1B" per line (any separator); a name already in the table gets the new number */
function trkImport() {
  const M = trkMap, txt = $("feImport").value;
  if (!M) return;
  let n = 0;
  for (const line of txt.split(/\n/)) {
    const m = line.match(/([0-9A-Fa-f]{2}(?:[:-][0-9A-Fa-f]{2}){5})/);
    if (!m) continue;
    const mac = m[1].toUpperCase().replace(/-/g, ":");
    const name = clipName(line.replace(m[1], "").replace(/[|,;\t]+/g, " "));
    if (!name) continue;
    const num = +((name.match(/AP[-_ ]?0*(\d+)/i) || [])[1] || 0);
    const z0 = TRK_AP_ZONE0[num] || (/office|meeting|ออฟฟิศ/i.test(name) ? 11 : 0);
    const ex = M.aps.find((a) => a.name === name || a.mac === mac);
    if (ex) { ex.name = name; ex.mac = mac; } else M.aps.push({ name, mac, zone: z0 });
    n++;
  }
  M.aps.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  $("feImport").value = "";
  log(n ? `นำเข้า AP ${n} ตัว (ยังไม่บันทึก: กด บันทึก)` : "ไม่เจอรายการ AP: แต่ละบรรทัดต้องมีชื่อ AP และเลข MAC");
  trkEditDraw();
}
const clipName = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 40);
async function trkSave() {
  if (!trkEdit) return;
  try {
    await auth.apiPost("/api/tracker/map", trkMap);
    trkEdit = false;
    log("บันทึกโซนและตาราง AP แล้ว");
    trkPaneShow("map");
    trkLoad(true);
  } catch (e) { log("บันทึกโซนไม่ได้: " + e.message); }
}
function trkEditCancel() { trkEdit = false; trkMap = null; trkPaneShow("map"); trkLoad(true); }
function trkAddZone() { const M = trkMap; if (!M) return; const n = Math.max(0, ...M.zones.map((z) => z.n)) + 1; M.zones.push({ n, name: "", x: 40, y: 40, w: 12, h: 12, door: false, office: false }); trkEditDraw(); }

/* ---- 🗺 AP floor plan: Flash IT says "it is on 21AP14" → type 14 → the spot lights up ---- */
const apUi = { hit: [], near: [] };
const SVGNS = "http://www.w3.org/2000/svg";
const sv = (tag, attrs, ...kids) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); e.append(...kids); return e; };
function apPlanDraw() {
  const svg = $("apSvg"); if (!svg) return;
  const { APS, PLAN_W, PLAN_H } = applan;
  const hit = new Set(apUi.hit), near = new Set(apUi.near), pick = hit.size > 0;
  svg.classList.toggle("pick", pick);
  const nodes = [sv("rect", { class: "hall", x: 100, y: 14, width: 860, height: 440, rx: 18 })];
  for (const m of applan.MARKS) nodes.push(sv("g", {}, sv("path", { class: "mka", d: `M${m.x} ${m.y - 26}l16 22h-9v18h-14v-18h-9z` }), sv("text", { class: "mk", x: m.x, y: m.y + 30 }, m.t)));
  const tags = [];
  for (const ap of APS) {
    const on = hit.has(ap.id), nb = near.has(ap.id);
    const g = sv("g", { class: "ap" + (on ? " hit" : "") + (nb ? " near" : ""), transform: `translate(${ap.x} ${ap.y})`, "data-id": ap.id, role: "button", tabindex: "0", "aria-label": applan.apName(ap) });
    g.append(sv("circle", { class: "ring", r: 26 }), sv("circle", { class: "c", r: on ? 27 : 20 }), sv("text", { class: "n" }, applan.apDot(ap)));
    if (ap.label) g.append(sv("text", { class: "nm", y: 40 }, ap.label));
    g.addEventListener("click", () => apPick([ap.id]));
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); apPick([ap.id]); } });
    nodes.push(g);
    if (on) {
      const t = applan.apName(ap).replace("21AP ", "").replace("21", ""), w = Math.max(80, t.length * 14 + 24), up = ap.y > 120;
      tags.push(sv("g", { class: "tag", transform: `translate(${Math.min(Math.max(ap.x, w / 2 + 4), PLAN_W - w / 2 - 4)} ${up ? ap.y - 58 : ap.y + 62})` }, sv("rect", { x: -w / 2, y: -18, width: w, height: 36, rx: 18 }), sv("text", {}, t)));
    }
  }
  svg.replaceChildren(...nodes, ...tags);
  $("apChipsAll").replaceChildren(...APS.map((ap) => el("button", { class: (hit.has(ap.id) ? "on " : "") + (ap.label ? "wide" : ""), text: ap.label ? (ap.id === "MEET" ? "ห้องประชุม" : "ออฟฟิศ") : ap.id, title: applan.apName(ap), onclick: () => apPick([ap.id]) })));
  $("apClear").hidden = !pick && !$("apQ").value;
  const card = $("apCard");
  if (!pick) {
    const q = $("apQ").value.trim();
    card.replaceChildren(el("div", { class: "apres" }, q
      ? el("div", { class: "none", text: `ไม่เจอ AP ที่ตรงกับ "${q}" · AP มีเลข 1 ถึง 22 กับห้องประชุม/ออฟฟิศ` })
      : el("div", { class: "empty" }, "เวลา IT ตอบกลับมาว่าเครื่องอยู่ ", el("b", { text: "AP ไหน" }), el("br"), "พิมพ์เลข AP ในช่องค้นหาด้านบน", el("br"), "จุดนั้นจะสว่างบนผัง บอกว่าอยู่บริเวณไหน")));
    return;
  }
  const list = apUi.hit.map((id) => APS.find((a) => a.id === id));
  if (list.length > 1) { card.replaceChildren(el("div", { class: "apres" }, el("div", { class: "where", text: `IT บอกมา ${list.length} AP · กดดูทีละตัว` }), el("div", { class: "multi" }, ...list.map((ap) => el("button", { onclick: () => apPick([ap.id]) }, applan.apName(ap), el("small", { text: ap.g })))))); return; }
  const ap = list[0], nb = applan.nearest(ap, 2);
  card.replaceChildren(el("div", { class: "apres" },
    el("div", { class: "tnote", style: "margin:0", text: "เครื่องอยู่ที่" }),
    el("div", { class: "big", text: applan.apName(ap) }),
    el("div", { class: "where", text: applan.whereIs(ap) }),
    ap.note ? el("div", { class: "note", text: ap.note }) : null,
    el("div", { class: "nb" }, "AP ข้างเคียง:", ...nb.map((n) => el("button", { text: applan.apTitle(n), title: "กดดู " + applan.apName(n), onclick: () => apPick([n.id]) }))),
    el("div", { class: "tnote", text: "เครื่องอาจอยู่ในวงสัญญาณของ AP นี้ ห่างได้ราว 20-30 เมตร · ไปดูแถวนั้นก่อน ถ้าไม่เจอลอง AP ข้างเคียง" })));
}
function apPick(ids) {
  const aps = ids.map((id) => applan.APS.find((a) => a.id === id)).filter(Boolean);
  apUi.hit = aps.map((a) => a.id);
  apUi.near = aps.length === 1 ? applan.nearest(aps[0], 2).map((a) => a.id) : [];
  if (aps.length === 1) $("apQ").value = applan.apName(aps[0]);
  apPlanDraw();
}
function apSearch() {
  const q = $("apQ").value, aps = applan.parseAps(q);
  apUi.hit = aps.map((a) => a.id);
  apUi.near = aps.length === 1 ? applan.nearest(aps[0], 2).map((a) => a.id) : [];
  apPlanDraw();
}
/* page switching: 🛠 เครื่องมือ ⇄ 📍 Tracker, and the four panes inside Tracker */
function trkPaneShow(name) {
  if (name === "edit" && auth.me.role !== "admin") name = "map";
  if (trkPane === "edit" && name !== "edit" && trkEdit) { trkEdit = false; trkMap = null; trkLoad(true); }   // leaving the editor unsaved drops the changes
  trkPane = name;
  document.querySelectorAll("#tSub button").forEach((b) => b.classList.toggle("on", b.dataset.ts === name));
  document.querySelectorAll(".tpane").forEach((p) => (p.hidden = p.dataset.tp !== name));
  if (name === "edit") trkEditStart();
  if (name === "ap") apPlanDraw();
  if (name === "map" || name === "list") trkLoad();
  if (name === "mon") mon.paneOpen();
  if (name === "reg") loadCloudDevs().then(trkRegDraw).catch(trkRegDraw);
}
/* ---- device + MAC list for Flash IT (the main Tracker view): every device ever plugged, with its Wi-Fi MAC ---- */
function trkRegLine(r) {
  const name = st.nameOf(r.serial) || r.name || r.model || "เครื่อง";
  const macs = [r.wifiMac ? "MAC จริง " + r.wifiMac : "", r.wifiMacUsed && r.wifiMacUsed !== r.wifiMac ? "MAC ที่ใช้ต่อ " + r.wifiMacUsed : ""].filter(Boolean).join(" · ") || "ยังไม่มี MAC";
  return `${name} · เลขเครื่อง ${r.serial} · ${r.model || "-"} · ${macs}`;
}
function trkRegDraw() {
  const tb = $("trkReg"); if (!tb) return;
  const rows = registryRows();
  const q = (trkUi.listQ || "").trim().toLowerCase();
  const shown = (q ? rows.filter((r) => regMatch(r, q)) : rows);
  const withMac = rows.filter((r) => r.wifiMac || r.wifiMacUsed).length;
  if ($("tRegSum")) $("tRegSum").textContent = rows.length ? `${rows.length} เครื่อง · มี MAC ${withMac} · ยังไม่มี ${rows.length - withMac}` : "";
  tb.replaceChildren(...(shown.length ? shown.map((r) => el("tr", { class: (r.wifiMac || r.wifiMacUsed) ? "" : "nomac" },
    el("td", {}, el("b", { text: st.nameOf(r.serial) || r.name || r.model || "เครื่อง" }), el("div", { class: "tnote", style: "margin:0", text: r.serial.slice(-6) + (r.model ? " · " + r.model : "") })),
    trkMacCell(r),
    el("td", { text: r.macSeenAt ? "MAC " + fmtTime(r.macSeenAt) : r.lastSeen ? "เห็น " + fmtTime(r.lastSeen) : "-" }),
    el("td", { text: r.lastUser || (r.here ? "คอมนี้" : "-") }),
    el("td", {}, el("button", { class: "mini", text: "📋 ถาม IT", title: "คัดลอกข้อมูลเครื่องนี้ไปถาม IT", onclick: () => navigator.clipboard.writeText(trkRegLine(r)).then(() => log("คัดลอกข้อมูลเครื่องแล้ว")).catch(() => log("คัดลอกไม่ได้")) })))) :
    [el("tr", {}, el("td", { colspan: "5", class: "tnote", text: rows.length ? "ไม่พบเครื่องที่ค้นหา" : "ยังไม่มีเครื่องในทะเบียน · เสียบเครื่องที่โต๊ะเพื่อบันทึก" }))]));
}
/* ---------- Wi-Fi page: devices reached through the local bridge (tools/adb-bridge.mjs) and the computer's adb server ---------- */
// a message on the Wi-Fi page itself (the log is on the other page) and in the log
let wfShowT = 0;
const wfShow = (t, bad) => { const m = $("wfMsg"); if (m) { m.classList.add("fresh"); clearTimeout(wfShowT); wfShowT = setTimeout(() => m.classList.remove("fresh"), 7000); m.hidden = false; m.textContent = t; m.style.color = bad ? "#ff7a6b" : "#6fd49a"; } };
const wfSay = (t, bad) => { log(t); wfShow(t, bad); };
const OPEN_MS = 30000;      // connecting to one wireless device takes this long at most
/** is it charging, from the words the battery was read with */
const CHG = /^กำลังชาร์จ/;
const wifi = { show: ["on", "off"].includes(localStorage.getItem("wfShow")) ? localStorage.getItem("wfShow") : "all", delWay: new Map(), lockWay: "suspend", drops: [], again: new Set(), ask: new Set(), whyS: new Map(), shut: new Map(), calls: 0, fast: false, fails: new Map(), going: new Set(), soon: new Map(), why: new Map(), direct: false, addrs: new Map(), denied: new Set(), isNew: new Set(), add: { on: false, hint: "", cards: new Map(), done: [], run: new Set(), boot: new Map() }, selMode: false, pop: "", dens: "auto", order: localStorage.getItem("wfOrder") === "zone" ? "zone" : "name", released: new Set(), view: "live", filt: "all", q: "", lost: new Map(), tried: new Map(), setupOpen: false, auto: false, runAt: 0, miss: new Map(), gate: "", up: null, list: [], sel: new Set(), busy: new Set(), loading: false };
// a device of the wireless system that is on the cable right now stays on the Wi-Fi page
const wifiDevs = () => [...devices.values()].filter((d) => (d.via === "wifi" || (wifi.direct && wifi.addrs.has(d.serial))) && !d.closed);
const wfAddr = (d) => d.addr || wifi.addrs.get(d.serial) || "";
const NEW_MS = 24 * 3600000;
const BLIP_MS = 90000;      // a link that broke this short ago is being called again, not lost yet
/** every device of the wireless system -> where it was reached last (this computer, another one, or the always-on bridge: newest wins) */
function wifiKnown() {
  const best = new Map(), put = (s, a, t) => { if (a && /:55[5-8]\d$/.test(a) && !(best.has(s) && best.get(s)[1] >= t)) best.set(s, [a, t]); };
  wifi.isNew.clear(); const out = new Set();
  for (const r of registryRows()) { if (wifiOut(r)) out.add(r.serial); put(r.serial, r.wifiAddr, r.wifiAddrAt || 1); if (r.wifiSince && Date.now() - r.wifiSince < NEW_MS) wifi.isNew.add(r.serial); }
  for (const d of mon.monDevs()) if (!out.has(d.s)) put(d.s, d.ip, d.at || 1);
  wifi.addrs = new Map([...best].map(([s, x]) => [s, x[0]]));
}
/** the bridge that keeps the history gets the shared key from any page opened on its computer (after a restart too) */
async function bridgeSync(give) {
  if (auth.me.role !== "local") await Promise.race([keysReady, sleep(8000)]);
  const h = await adb.bridgeHello(give);
  if (h) { st.save("bridgeSeen", true); if (h.app) st.save("bridgeApp", true); }
  // this computer keeps the history with last version's bridge (it tells the server about changes only once a minute): said on the settings page, to the owner
  if (h !== undefined) $("setUpd").hidden = !(h && h.mon && !h.share);
  return h;
}
setInterval(() => { if (st.load("bridgeSeen", false) && auth.me.role !== "local" && !document.body.classList.contains("mode-wifi")) bridgeSync().catch(() => {}); }, 60000);
async function wifiLoadDirect(autoConnect) {
  await loadCloudDevs(120000);      // runs every 6 s: a device added on another computer shows within 2 minutes, or at once with "search"
  wifiKnown();
  wifi.list = [...wifi.denied].filter((s) => wifi.addrs.has(s) && !devices.has(s)).map((s) => ({ serial: wifi.addrs.get(s), state: "unauthorized", model: st.nameOf(s) || s.slice(-6) }));
  if (!autoConnect) return;
  wifiNext();
}
/** Call the next devices. The installed bridge from before 2026-12-22 afternoon answers a call only after it reached the device, and
 *  the browser makes one call at a time: one device that is away holds up all others. So with it one by one, likely ones first */
function wifiNext() {
  if (!wifi.direct || !document.body.classList.contains("mode-wifi") || (!wifi.fast && wifi.add.run.size)) return;      // one line only (old bridge): adding by cable goes first
  const lanes = wifi.fast ? 6 : 1, now = Date.now(), up = new Set(mon.monDevs().filter((d) => d.up).map((d) => d.s));
  const used = new Set(wifiDevs().filter((d) => d.via === "wifi").map((d) => d.addr)), soon = (s) => now < (wifi.soon.get(s) || 0), bad = (s) => wifi.fails.get(s) || 0;
  const wait = (s) => (wifi.denied.has(s) ? 300000 : soon(s) ? 8000 : wifi.fast || up.has(s) ? 30000 : 30000 * Math.min(4, Math.max(1, bad(s))));
  const rank = (s) => (soon(s) ? 0 : up.has(s) ? 1 : 2 + bad(s));
  const todo = [...wifi.addrs].filter(([s, a]) => !wifi.going.has(s) && !devices.has(s) && !used.has(a) && now - (wifi.tried.get(a) || 0) > wait(s)).sort((x, y) => rank(x[0]) - rank(y[0]));
  while (todo.length && wifi.calls < lanes) wifiOpen(...todo.shift());
}
/** why a device did not come over Wi-Fi: into the log once per reason, so a photo of the log tells what is wrong */
/** the button "ลองต่อเลย" on a lost device: next in line, now, and the answer is said out loud */
function wifiTry(s) {
  wifi.soon.set(s, Date.now() + 60000); wifi.fails.delete(s); wifi.why.delete(s); wifi.whyS.delete(s); wifi.denied.delete(s); wifi.tried.delete(wifi.addrs.get(s)); wifi.ask.add(s);
  wfSay("กำลังลองต่อ " + (st.nameOf(s) || s.slice(-6)) + " ... (ไม่เกิน 20 วินาที)");
  wifiNext(); wifiAllDraw();
}
function wifiWhy(s, e, ms) {
  // (a bridge from before 2026-12-22 afternoon does not say whether it or the device is the one that is not there)
  const a = wifi.addrs.get(s); let k = whyKind({ message: e && e.message, far: (e && e.far) || !wifi.fast, ms: e && e.ms != null ? e.ms : ms });
  // what was heard from the device itself counts for why it went off; with this computer's own network down every device looks closed
  if (k === "away" || (k === "shut" && (wifiDevs().some((x) => x.via === "wifi") || mon.needsCable(s)))) cards.called(s, k);
  // a closed wireless port stays closed until the cable comes in, also while the device sleeps or is out of reach afterwards
  if (k === "shut") wifi.shut.set(s, a); else if (k === "away" && wifi.shut.get(s) === a) k = "shut";
  const w = k === "deny" ? "" : SAY[k] || String(e && e.message), nm = st.nameOf(s) || s.slice(-6), asked = wifi.ask.delete(s);
  if (w) wifi.whyS.set(s, WHY[k] || w);
  if (w && asked) { wifi.why.set(s, w); return wfSay(nm + ": ยังต่อไม่ได้ · " + w, true); }
  if (!w || wifi.why.get(s) === w) return;
  wifi.why.set(s, w); log((st.nameOf(s) || s.slice(-6)) + ": ต่อไร้สายยังไม่ได้ · " + w + " · จะลองใหม่ให้เอง");
}
/** back after a drop: the device itself knows best why (kept on this computer, shown and downloaded at ตั้งค่า › 🩺) */
async function dropWhy(d, t) {
  await sleep(3000);
  const r = await Promise.race([d.sh(WHY_CMD), sleep(20000).then(() => null)]); if (!r || d.closed) return;
  const now = Date.now(), w = readWhy(r.out, now - t), many = new Set(wifi.drops.filter((x) => x[0] !== d.serial && Math.abs(x[1] - t) < 20000).map((x) => x[0])).size;
  const off = w.k === "boot" ? bootText(await Promise.race([d.sh(BOOT_CMD).then((x) => readBoot(x.out), () => null), sleep(10000).then(() => null)])) : "", why = whyText(w) + (off ? " · " + off : "");
  st.save("dropWhy", [...st.load("dropWhy", []), { t: now, s: d.serial, ms: now - t, many, why, ...w }].slice(-200));
  log(`${label(d)}: ที่หลุดเมื่อกี้ = ${why}${many ? ` · หลุดพร้อมกันอีก ${many} เครื่อง` : ""}`);
}
/** out of the wireless list: nothing on the device or in its history is deleted */
const wifiOut = (r) => !!(r && r.wifiAddrAt && !r.wifiAddr);
async function wifiRemove(s) {
  const a = wifi.addrs.get(s), nm = st.nameOf(s) || s.slice(-6);
  if (!a || !(await confirmBox(`เอา ${nm} ออกจากระบบไร้สาย?\n\nเว็บจะเลิกต่อและเลิกเตือนเครื่องนี้ทุกคอม · ประวัติไม่ถูกลบ\nเอากลับได้ด้วยปุ่ม ↩ ที่คอมนี้ หรือเสียบสายแล้วกด ＋ เพิ่มเครื่อง`))) return;
  try { if (auth.me.role !== "local") await auth.apiDel("/api/mon?keep=1&serial=" + encodeURIComponent(s)); } catch (e) { return wfSay("เอาออกไม่สำเร็จ: " + e.message, true); }
  const now = Date.now(), reg = st.registry(), c = cloudDevs.find((x) => x.serial === s);
  reg[s] = { serial: s, ...(reg[s] || {}), wifiWas: a, wifiAddrAt: now }; delete reg[s].wifiAddr; st.save("registry", reg);
  if (c) { c.wifi_addr = null; c.wifi_at = now; }
  wfzap.forget(s);
  for (const m of [wifi.lost, wifi.miss, wifi.why, wifi.whyS, wifi.shut, wifi.soon, wifi.fails, wifi.ask, wifi.denied, wifi.again]) m.delete(s);
  wifiKnown(); wfSay("เอา " + nm + " ออกจากระบบไร้สายแล้ว"); wifiDraw(true); wifiAllDraw(); mon.load();
}
function wifiPutBack(r) {
  st.updateRegistry(r.serial, { wifiAddr: r.wifiWas, wifiAddrAt: Date.now() }); wifi.tried.delete(r.wifiWas); wifi.fails.delete(r.serial); wifi.soon.set(r.serial, Date.now() + 60000);
  wifiKnown(); wfSay("เอา " + (st.nameOf(r.serial) || r.serial.slice(-6)) + " กลับเข้าระบบไร้สายแล้ว"); wifiAllDraw(); wifiNext();
}
/** one device, on its own and never without a limit: a device that hangs half-way must not keep the others from coming back */
async function wifiOpen(s, a) {
  wifi.going.add(s); wifi.tried.set(a, Date.now()); const gone = wifi.lost.get(s);
  let d = null, over = false; const t0 = Date.now();
  const limit = sleep(OPEN_MS).then(() => { throw new Error("TIMEOUT"); }); limit.catch(() => {});
  try {
    const open = adb.openDirect(a); open.then((x) => { if (over) x.close(); }, () => {});
    wifi.calls++;
    try { d = await Promise.race([open, limit]); } finally { wifi.calls--; }
    wifi.fails.delete(s); wifi.again.delete(s); setTimeout(wifiNext, 0);      // the line is free: the next device
    wifi.denied.delete(s); wifi.miss.clear(); st.updateRegistry(d.serial, { wifiAddr: a, wifiAddrAt: Date.now() });
    // on the list = connected; reading its details and counting files goes on by itself
    const add = addDevice(d); add.catch(() => {});
    await Promise.race([add, limit, (async () => { while (!over && !devices.has(d.serial)) await sleep(200); })()]);
    wifi.why.delete(s); wifi.whyS.delete(s); wifi.shut.delete(s); wifi.ask.delete(s); wifi.soon.delete(s);
    wfSay("ต่อไร้สายแล้ว: " + label(devices.get(d.serial) || d));
    if (gone) trace(s, `กลับมา · หลุดไป ${Math.round((Date.now() - gone.at) / 1000)} วิ · โทรติดใน ${Date.now() - t0} ms`);
    if (gone && d.serial === s && Date.now() - gone.at > BLIP_MS) dropWhy(d, gone.at).catch(() => {});
  } catch (e) {
    if (!d) wifi.fails.set(s, (wifi.fails.get(s) || 0) + 1);
    // it took the call but said nothing: probably still in a session that broke off. The bridge clears that with the next call, so call again now, once
    if (!d && wifi.clear && /TIMEOUT|UNPLUGGED/.test(e.message) && !wifi.again.has(s)) { wifi.again.add(s); wifi.tried.delete(a); } else wifi.again.delete(s);
    wifiWhy(s, e, Date.now() - t0);
    if (gone) trace(s, `ต่อกลับไม่ได้ (${e.message}, ${Date.now() - t0} ms)`);
    if (d && devices.get(d.serial) !== d) { Promise.resolve(d.close()).catch(() => {}); }
    if (e.message !== "NEEDS_ALLOW") wifi.miss.set(s, Date.now());
    else { wifi.miss.clear(); if (!wifi.denied.has(s)) wfSay((st.nameOf(s) || s.slice(-6)) + ": ยังไม่ได้อนุญาตกุญแจกลาง · เสียบสายเพิ่มที่ปุ่ม ＋ เพิ่มเครื่อง 1 ครั้ง", true); wifi.denied.add(s); }
  } finally { over = true; wifi.going.delete(s); wifiDraw(); wifiNext(); }
}

/* ---------- adding a device to the wireless system: only here, never by itself on the cable page ---------- */
function wifiAddMode(on) { Object.assign(wifi.add, { on, hint: "", cards: new Map() }); if (on) wifi.view === "all" && wifiView("live"); wifiAddDraw(); if (on) for (const d of usbAll()) if (!d.closed) wifiAddStep(d); if (on) autoConnect(); }      // also one added before: it is tried again and the answer shown
/** one card per device, in the order they were plugged in: several on the cable at once each show their own step (1 cable, 2 being added, 3 done) */
function wifiAddSay(s, step, msg, bad) {
  const A = wifi.add, was = A.cards.get(s);
  if (step === 1) A.hint = "";
  if (was && was.out) A.cards.delete(s);      // plugged in again: a new card at the end
  A.cards.set(s, { step, msg, bad: !!bad, sub: "", out: false, at: Date.now() });
  wifiAddDraw();
  if (msg) log("เพิ่มเข้าระบบไร้สาย · " + (st.nameOf(s) || s.slice(-6)) + ": " + msg + (step === 3 ? " · ถอดสายได้" : ""));
}
/** take back what was said about a device (only = just that message) */
const addDrop = (s, only) => { const m = wifi.add.cards, c = m.get(s); if (c && (!only || c.msg === only)) { m.delete(s); wifiAddDraw(); } };
/** a finished device whose cable is out leaves its card. Looked at a moment later: opening the port makes the cable drop and come back by itself */
function wifiAddOut() {
  if (wifi.add.on) setTimeout(async () => {
    const there = new Set((await adb.knownDevices()).map((u) => u.serial)); let ch = false;
    for (const [s, c] of wifi.add.cards) if (c.step === 3 && !c.out && !there.has(s) && !usbAll().some((d) => d.serial === s && !d.closed)) c.out = ch = true;
    if (ch) wifiAddDraw();
  }, 3000);
}
const addKind = (c) => (c.bad ? "bad" : c.step === 3 ? "ok" : "now");
function wifiAddDraw() {
  const box = $("wfAdd"); if (!box) return;
  const A = wifi.add; box.hidden = !A.on; $("wfAddBtn").classList.toggle("on", A.on);
  if (!A.on) return;
  // the buttons stay the same ones: the cards are drawn again several times a second, and a click must not fall in between
  if (!box.firstChild) box.append(el("div", { class: "wfah" }, el("b", { text: "เพิ่มเครื่องเข้าระบบไร้สาย · เสียบพร้อมกันหลายเครื่องได้" }), el("button", { class: "go", text: "เลือกเครื่อง", onclick: () => actions.connect() }), el("button", { text: "ปิด", onclick: () => wifiAddMode(false) })), el("div", {}));
  const cards = [...A.cards].filter(([, c]) => !c.out), n = (k) => cards.filter(([, c]) => addKind(c) === k).length;
  const pulled = A.done.filter((s) => !A.cards.has(s) || A.cards.get(s).out);
  const sum = [["ok", "✓ ถอดได้ "], ["now", "⏳ กำลังทำ "], ["bad", "! ต้องแก้ "]].filter(([k]) => n(k));
  trkFill(box.lastChild,
    sum.length ? el("div", { class: "wfasum" }, ...sum.map(([k, t]) => el("span", { class: k, text: t + n(k) }))) : null,
    A.hint ? el("div", { class: "wfam bad", text: A.hint }) : null,
    cards.length ? el("div", { class: "wfacs" }, ...cards.map(([s, c]) => {
      const k = addKind(c), name = st.nameOf(s), allow = c.msg === ALLOW_TIP;
      return el("div", { class: "wfac " + k, "data-serial": s },
        el("div", { class: "n" }, el("b", { text: name || "เครื่อง " + s.slice(-6) }), name ? el("span", { text: s.slice(-6) }) : null),
        el("div", { class: "s", text: k === "bad" ? "! ต้องแก้" : k === "ok" ? "✓ ถอดสายได้" : allow ? "👆 กด Allow ที่เครื่อง" : "⏳ อย่าเพิ่งถอด" }),
        el("p", { text: c.msg || c.sub || "กำลังเริ่ม ..." }),
        A.boot.has(s) ? el("div", { class: "wfab " + bootTone(A.boot.get(s).r) }, el("small", { text: "ดับครั้งล่าสุด" }), el("b", { text: bootText(A.boot.get(s).r) }), A.boot.get(s).at ? el("small", { text: "เปิดกลับมา " + fmtTime(A.boot.get(s).at) }) : null) : null,
        allow ? el("button", { text: "ยกเลิกการรอ", onclick: () => adb.cancelWait(s) }) : null,
        el("div", { class: "wfap3" }, ...[1, 2, 3].map((i) => el("u", { class: i < c.step || k === "ok" ? "ok" : i === c.step ? k : "" }))));
    })) : el("div", { class: "wfam", text: "เสียบสายได้เลย กี่เครื่องก็ได้ · เครื่องที่ไม่ขึ้นเอง = คอมนี้ยังไม่เคยเสียบ: กด เลือกเครื่อง 1 ครั้งต่อเครื่อง (จำให้ทั้งแบบสายและไร้สาย)" }),
    pulled.length ? el("div", { class: "wfam" }, "ถอดสายแล้ว " + pulled.length + " เครื่อง: ", ...pulled.flatMap((s, i) => { const b = A.boot.get(s), w = b && bootShort(b.r); return [(i ? ", " : "") + (st.nameOf(s) || s.slice(-6)), w ? el("span", { class: "wfabs " + bootTone(b.r), text: " (" + w + ")" }) : null]; }).filter(Boolean)) : null);
}
/** a bridge from before 2026-12-22 afternoon makes one call at a time: devices added together take turns, or the ones waiting would run out of time */
let addLine = Promise.resolve();
const addCall = (fn) => { if (wifi.fast) return fn(); const p = addLine.then(fn); addLine = p.catch(() => {}); return p; };
/** the cable can go dead without a word: no step of adding may wait for ever */
const inTime = (p, ms = 10000) => { p.catch(() => {}); return Promise.race([p, sleep(ms).then(() => { throw new Error("NO_ANSWER"); })]); };
async function wifiAddStep(d) {
  const A = wifi.add, s = d.serial;
  if (!A.on || A.run.has(s)) return;
  A.run.add(s);
  let step = "";
  try {
    if (d.hubKey === false) return wifiAddSay(s, 2, "เครื่องนี้รู้จักแค่กุญแจของคอมนี้ คอมอื่นจะต่อไม่ได้ · ให้เจ้าของกด แชร์กุญแจ ADB (ตั้งค่า > บัญชีของฉัน) แล้วเสียบใหม่", true);
    wifiAddSay(s, 2, "");
    const sub = (t) => { const c = A.cards.get(s); step = t; if (c && c.step === 2 && !c.bad) { c.sub = t; wifiAddDraw(); } };
    sub("กำลังเช็ก Wi-Fi ที่เครื่อง");
    // older Android (95W) lets Wi-Fi sleep with the screen off once the cable is out: 2 = never (what the Tracker install sets too)
    if ((await inTime(d.sh("getprop ro.sys.safemode"))).out.trim() === "1") return wifiAddSay(s, 2, "เครื่องอยู่ใน Safe mode (มุมล่างซ้ายของจอ) · รีสตาร์ตเครื่อง 1 ครั้งให้หายก่อน แล้วเสียบใหม่ (เพิ่มตอนนี้ พอรีสตาร์ตก็ต้องเพิ่มใหม่อยู่ดี)", true);
    // Good to have, not needed for adding. A 95W answered everything else at once but took over 10 s for its Wi-Fi report (log 2026-12-25); that was
    // called "the cable does not answer" and it could never be added. Late = left out, as long as the cable itself still answers
    let late = false;
    const extra = async (what, p, ms) => {
      try { return await inTime(p, ms); }
      catch (e) {
        if (d.closed) throw e;
        if (e.message !== "NO_ANSWER") return null;
        await inTime(d.sh("echo ok"), 5000);
        late = true; log(`${label(d)}: ${what} ช้าเกิน ${ms / 1000} วิ · ข้ามไปก่อน (สายปกติ เพิ่มต่อได้)`); return null;
      }
    };
    // why it was off the last time, on its card: read now, because opening the port makes the cable drop for a moment
    A.boot.delete(s);
    const b = await extra("อ่านเหตุที่ดับ", d.sh(BOOT_CMD + "; echo @@; cat /proc/uptime"), 5000), br = b && readBoot(b.out), up = b && parseFloat(b.out.split("@@")[4]);
    if (br) { A.boot.set(s, { r: br, at: up > 0 ? Date.now() - up * 1000 : 0 }); wifiAddDraw(); }
    await extra("ตั้งไม่ให้ Wi-Fi หลับ", (async () => {
      const was = (await d.sh("settings get global wifi_sleep_policy")).out.trim();
      if (was !== "2") { await d.sh("settings put global wifi_sleep_policy 2"); const is = (await d.sh("settings get global wifi_sleep_policy")).out.trim(); log(`${label(d)}: ตั้งไม่ให้ Wi-Fi หลับตอนจอดับ ${is === "2" ? "แล้ว" : "ไม่สำเร็จ"} (ค่าเดิม ${was || "ว่าง"})`); }
    })(), 10000);
    late = false;
    const a = await extra("อ่านชื่อ Wi-Fi", adb.wifiAp(d), 6000), on = (a && a.ssid) || "";
    ssidSeen(s, on);
    await extra("อ่านเลข MAC", readWifiMac(d, late), 6000);
    if (on) sub("เครื่องเกาะ Wi-Fi " + on);
    const r = await inTime(adb.enableWifiPort(d, 5555, sub), 20000);
    if (!r.ip && on) { const m = registryRows().find((x) => x.serial === s) || {}; return wifiAddSay(s, 2, `เกาะ Wi-Fi ${on} แล้วแต่ยังไม่ได้ IP · ปิด-เปิด Wi-Fi ที่เครื่อง ถ้ายังไม่ได้ ให้ IT เช็กว่าลงทะเบียน MAC นี้แล้วหรือยัง: ${m.wifiMacUsed || m.wifiMac || "อ่าน MAC ไม่ได้"}`, true); }
    if (!r.ip) return wifiAddSay(s, 2, "เครื่องยังไม่ได้ต่อ Wi-Fi ของฮับ · ต่อ Wi-Fi ที่เครื่องก่อน แล้วเสียบใหม่", true);
    if (r.restarted) d.rebooting = true;   // the USB link drops for a moment on purpose: no "dropped" warning
    d.wifiPort = true;
    const addr = r.ip + ":" + r.port;
    if (wifi.direct) {      // really try it before saying "done"
      let err = null, fresh = r.restarted, who = [];
      for (let i = 0; i < 5; i++) {
        await sleep(i ? 2000 : r.restarted ? 1500 : 0);
        // the port is on but the device does not answer: another computer (or a dead link) holds it. Restart the port over the cable, once
        if (i === 1 && !fresh && !d.closed && !d.busy && err.message !== "OTHER") {
          fresh = true;
          who = await inTime(adb.portPeers(d, r.port)).catch(() => []);
          log(`${label(d)}: พอร์ตไร้สายไม่ตอบ · ${who.length ? "มีคอม " + who.join(", ") + " จับอยู่" : "ไม่เห็นคอมไหนจับอยู่"} · เปิดพอร์ตใหม่ให้`);
          d.rebooting = true;
          await inTime(adb.enableWifiPort(d, r.port, sub, true), 20000);
          await sleep(1500);
        }
        sub(`ลองต่อผ่าน Wi-Fi ครั้งที่ ${i + 1} จาก 5 · อย่าเพิ่งถอดสาย`);
        try { const t = await addCall(() => adb.openDirect(addr, 5000 + i * 1500)), same = t.serial === s; await t.close(); err = same ? null : new Error("OTHER"); break; } catch (e) { err = e; if (e.message === "NEEDS_ALLOW") break; }
      }
      if (err) return wifiAddSay(s, 2, err.message === "NEEDS_ALLOW" ? "เครื่องยังไม่ได้อนุญาตกุญแจกลาง · ถอดสาย กด เลือกเครื่อง แล้วกด Allow ที่เครื่อง" : err.message === "NO_BRIDGE" ? "คอมนี้ไปไม่ถึงเครื่อง (" + r.ip + ") · " + (wifiOdd(s) || (on ? "เครื่องเกาะ Wi-Fi " + on : "เช็กว่าเครื่องต่อ Wi-Fi ของฮับ")) : err.message === "OTHER" ? "ที่อยู่ " + addr + " เป็นของเครื่องอื่น · ปิด-เปิด Wi-Fi ที่เครื่องแล้วเสียบใหม่" : "เจอเครื่องแต่เครื่องไม่ตอบ" + (who.length ? " · คอมที่จับอยู่: " + who.join(", ") : "") + " · รีสตาร์ตเครื่องแล้วเสียบใหม่", true);
    }
    const now = Date.now(), had = registryRows().find((x) => x.serial === s) || {};
    st.updateRegistry(s, { wifiAddr: addr, wifiAddrAt: now, wifiSince: had.wifiSince || now, ...(wifi.direct ? { wifiOkAt: now } : {}) });
    wifi.denied.delete(s); wifi.tried.delete(addr); wifiKnown();
    A.done = [...new Set([...A.done, s])];
    wifiAddSay(s, 3, wifi.direct ? "ใช้ได้ทั้งไร้สายและเสียบสาย" + (on && ssidUsual() && ssidBase(on) !== ssidUsual() ? " · แต่" + wifiOdd(s) : "") : "จำที่อยู่แล้ว · คอมนี้ยังไม่ได้เปิดตัวกลางรุ่นใหม่ จึงยังไม่ได้ลองต่อ");
    wifiAddOut();
    bridgeSync(true).catch(() => {});      // the always-on bridge looks for it at once
    renderAll();
  } catch (e) { if (e.message === "NO_ANSWER") log(`${label(d)}: ค้างตอน "${step}"`); wifiAddSay(s, 2, e.message === "UNPLUGGED" ? "สายหลุดหรือถูกถอดก่อนเสร็จ · เสียบใหม่อีกครั้ง" : e.message === "NO_ANSWER" ? "เครื่องไม่ตอบทางสาย · ถอดสายแล้วเสียบใหม่ ถ้ายังไม่ได้ให้รีสตาร์ตเครื่อง" : "ไม่สำเร็จ: " + (e.message || e) + " · เสียบใหม่อีกครั้ง", true); }
  finally { A.run.delete(s); wifiNext(); }
}
/** adb started by mistake earlier (see wifiLoad) goes on calling the devices until it is stopped: done once per computer, never while a cable is in use */
async function adbLeftover() {
  if (st.load("adbOff", false) || adbLeftover.on || all().some((d) => d.via !== "wifi")) return;
  adbLeftover.on = true;
  try { await adb.stopServer(); st.save("adbOff", true); } finally { adbLeftover.on = false; }
}
async function wifiLoad(autoConnect) {
  if (wifi.loading) return;
  wifi.loading = true;
  try {
    const h = await bridgeSync();
    // undefined = no answer in time: nothing has changed, and it is certainly no reason to call it the old bridge
    if (h !== undefined) { wifi.direct = !!h; wifi.fast = !!(h && h.fast); wifi.clear = !!(h && h.clear); wifi.calm = !!(h && h.calm && (!h.mon || h.w95));
      // this computer has had the new program: never go back to adb, which signs with this computer's own key and makes every device ask "Allow"
      wifi.up = wifi.direct || (!st.load("bridgeV2", false) && await adb.bridgeUp());
      if (wifi.direct) { st.save("bridgeV2", true); adbLeftover(); }
    }
    wifi.list = [];
    if (wifi.direct) await wifiLoadDirect(autoConnect);
    else if (wifi.up) {
      // one link per device: a device reached twice (Wireless debugging name AND ip:5555) makes adb drop one of the two again and again
      const ipOf = (a) => String(a || "").replace(/:\d+$/, "");
      let cur = []; try { cur = await adb.wifiDevices(); } catch (e) { /* ignore */ }
      const regAddr = new Map(registryRows().map((r) => [r.serial, r.wifiAddr]));
      const ips = new Set([...wifiDevs().map((d) => ipOf(regAddr.get(d.serial))), ...wifiDevs().map((d) => ipOf(d.addr)), ...cur.filter((x) => x.state === "device").map((x) => ipOf(x.serial))]);
      await adb.mdnsConnect(ips);
      // mDNS finds nothing on some networks: try the last address each Wi-Fi device was reached at
      for (const r of registryRows()) {
        const a = r.wifiAddr || (r.via === "wifi" && r.addr);
        if (!a || ips.has(ipOf(a)) || Date.now() - (wifi.tried.get(a) || 0) < 30000) continue;
        wifi.tried.set(a, Date.now()); ips.add(ipOf(a));
        try { await adb.connectWifi(a); } catch (e) { /* gone: the device shows as Wi-Fi lost */ }
      }
      try { wifi.list = await adb.wifiDevices(); } catch (e) { log("อ่านรายการเครื่อง Wi-Fi ไม่สำเร็จ: " + (e.message || e)); }
    }
  } finally { wifi.loading = false; }
  if (wifi.up) wifi.runAt = 0; else if (wifi.auto && st.load("bridgeApp", false)) bridgeOpen();
  wifi.auto = false;
  wifiDraw();
  if (wifi.up && !wifi.direct && wifi.list.some((x) => x.state === "unauthorized") && Date.now() - (wifi.allowSay || 0) > 20000) { wifi.allowSay = Date.now(); wfSay("เครื่องรอการอนุญาต: กด Allow ที่หน้าจอเครื่อง แล้วระบบจะต่อให้เอง", true); }
  if (autoConnect && wifi.up && !wifi.direct) {
    const have = new Set(wifiDevs().map((d) => d.addr));
    for (const x of wifi.list) if (x.state === "device" && !have.has(x.serial) && !wifi.busy.has(x.serial)) wfOpen(x.serial);
  }
}
async function wfOpen(addr) {
  wifi.busy.add(addr); wifiDraw();
  try {
    const d = await adb.openWifi(addr);
    const got = await addDevice(d);
    wfSay("ต่อผ่าน Wi-Fi แล้ว: " + label(got || d));
  } catch (e) {
    if (e.message === "NEEDS_ALLOW") wfSay("เครื่อง " + addr + " ยังไม่ไว้ใจกุญแจของคอมนี้: กด Allow ที่หน้าจอเครื่อง แล้วกด ค้นหาเครื่อง", true);
    else wfSay("ต่อ " + addr + " ผ่าน Wi-Fi ไม่สำเร็จ: " + (e.message || e), true);
  } finally { wifi.busy.delete(addr); wifiDraw(); }
}
// what a device is doing, from the name of its running job: del (delete) · unlock · work (anything else) · "" idle
const wfKind = (d) => (!d.busy ? "" : /ลบ|ล้าง/.test(d.busy) ? "del" : /ปลดล็อก/.test(d.busy) ? "unlock" : /ล็อก/.test(d.busy) ? "lock" : "work");
// S success · T trash · F fail · P photos (only for a device with no success/fail files)
/** the padlock on a card: closed = has to leave iLauncher before deleting, open = outside now */
const wfNeed = (d) => { const k = ilNeed(d), t = IL_TILE[k]; return t ? el("em", { class: "wfneed " + k, title: t[0], role: "img", "aria-label": t[0] }, cards.padlock()) : null; };
function wfBadges(d) {
  const s = d.info.storage;
  if (!s || s.counting || !s.success) return el("div", { class: "wfbd" }, el("span", { class: "z", text: "นับไฟล์ ..." }));
  const n = (k) => (s[k] ? s[k][0] : 0), mk = (c, t, k, title) => el("span", { class: c + (n(k) ? " on" : ""), title }, el("b", { text: t }), document.createTextNode(n(k).toLocaleString()));
  const out = [mk("s", "S", "success", "รูปที่ส่งแล้ว (success)"), mk("t", "T", "trash", "ถังขยะ"), mk("f", "F", "fail", "ยังไม่ส่ง (fail)")];
  if (s.photo && !s.success[0] && !s.fail[0]) out.push(mk("p", "P", "photo", "รูปในเครื่อง (DCIM/Pictures)"));
  return el("div", { class: "wfbd" }, ...out);
}
const onPhone = /Android|iPhone|iPad/i.test(navigator.userAgent);
/** open the bridge program (idata-bridge://, set up by its installer) in a hidden frame, so the page itself never moves away */
function bridgeOpen() {
  wifi.runAt = Date.now();
  let f = $("wfRun"); if (!f) document.body.append(f = el("iframe", { id: "wfRun", "aria-hidden": "true", tabindex: "-1" }));
  f.src = "about:blank"; setTimeout(() => { f.src = "idata-bridge://open"; }, 0);
  for (let i = 1; i <= 9; i++) setTimeout(() => { if (wifi.runAt && !wifi.up && document.body.classList.contains("mode-wifi")) wifiLoad(true); }, i * 1600);
  wifiDraw();
}
/** what stands between this computer and the devices: "off" = no bridge open · "net" = it reaches none of them · "" = all fine */
function wifiBlock() {
  if (wifi.up === false) return "off";
  if (!wifi.direct || !wifi.addrs.size || wifiDevs().some((d) => d.via === "wifi") || wifi.denied.size || wifi.add.on) return "";
  return [...wifi.miss.keys()].filter((s) => wifi.addrs.has(s)).length >= Math.min(6, wifi.addrs.size) ? "net" : "";
}
function wifiGate() {
  const box = $("wfGate"), k = wifiBlock(), M = mon.monData(), on = M && !M.silent ? mon.monDevs().filter((d) => d.up).length : -1;
  const had = st.load("bridgeApp", false), age = wifi.runAt ? Date.now() - wifi.runAt : -1, run = age < 0 ? "" : age < 15000 ? "wait" : "fail";
  document.querySelector("#wifiApp .wfx").classList.toggle("gated", !!k); box.hidden = !k;
  const sig = [k, on, had, run].join(); if (sig === wifi.gate) return; wifi.gate = sig; if (!k) return;
  const go = el("button", { class: had ? "go" : "", text: "▶ เปิดโปรแกรม", onclick: bridgeOpen }), get = el("button", { class: had ? "" : "go", text: had ? "⬇ โหลดใหม่ (ถ้าเปิดไม่ขึ้น)" : "⬇ โหลดโปรแกรมคอมทั่วไป (ครั้งแรกของคอมนี้)", onclick: () => mon.secondPc() });
  const top = k === "net" ? [
    el("h2", { text: on === 0 ? "ตอนนี้ยังไม่มีเครื่องไหนต่อ Wi-Fi อยู่" : "คอมนี้ต้องต่อเครือข่ายของคลังเท่านั้น" }),
    el("p", { text: on === 0 ? "โปรแกรมบนคอมนี้เปิดอยู่แล้ว · เครื่องอาจปิดอยู่ หรือรีสตาร์ตแล้วต้องเสียบเพิ่มใหม่" : (on > 0 ? `คอมหลักต่ออยู่ ${on} เครื่อง แต่คอมนี้ต่อไม่ได้สักเครื่อง` : "คอมนี้ต่อเครื่องไม่ได้สักเครื่อง") + " · น่าจะอยู่คนละเครือข่าย ให้ต่อ Wi-Fi หรือสาย LAN ของคลัง แล้วเว็บจะต่อเครื่องให้เอง" }),
    el("div", { class: "wfgo" }, el("button", { class: "go", text: "🔄 ลองใหม่", onclick: () => { wifi.miss.clear(); wifi.tried.clear(); wifiLoad(true); } }))
  ] : onPhone ? [el("h2", { text: "สั่งงานไร้สายได้เฉพาะบนคอม" }), el("p", { text: "เปิดเว็บนี้บนคอม Windows หรือ Mac ที่ต่อเครือข่ายของคลัง" })] : [
    el("h2", { text: had ? "โปรแกรมตัวกลางยังไม่เปิด" : "คอมนี้ยังไม่ได้เปิดโปรแกรมตัวกลาง" }),
    el("p", { text: "ต้องเปิดโปรแกรมนี้ก่อน ถึงจะลบรูปหรือสั่งงานไร้สายได้ · คอมต้องต่อเครือข่ายของคลังด้วย" }),
    el("div", { class: "wfgo" }, ...(had ? [go, get] : [get, go])),
    el("div", { class: "wfst", role: "status", text: run === "wait" ? "กำลังเปิดโปรแกรม… ถ้าเบราว์เซอร์ถาม ให้ติ๊ก \"อนุญาตเสมอ\" แล้วกด เปิด" : run === "fail" ? "ยังไม่เห็นโปรแกรม · ถ้าคอมนี้ยังไม่เคยลง หรือลงไว้นานแล้ว ให้กดโหลด แล้ว" + (mon.onMac ? "ทำตามขั้นตอนที่ขึ้น" : "ดับเบิลคลิกไฟล์ที่ได้") : "" }),
    el("p", { text: had ? "ครั้งหน้าเข้าหน้านี้ เว็บจะเปิดโปรแกรมให้เอง" : (mon.onMac ? "🍎 โหลดแล้ววางคำสั่งใน Terminal (เว็บบอกทีละขั้น)" : "โหลดแล้วดับเบิลคลิกไฟล์") + " รอจนขึ้นว่า \"เสร็จแล้ว\" หน้านี้จะต่อให้เอง · ทำครั้งเดียวต่อคอม ครั้งหน้าเว็บเปิดโปรแกรมให้" })
  ];
  box.replaceChildren(...top, el("div", { class: "wfelse" }, el("p", { text: k === "net" ? "งานอื่นทำได้จากเครือข่ายไหนก็ได้" : "งานอื่นไม่ต้องใช้โปรแกรมนี้" }), el("div", { class: "wrow" },
    ...(auth.me.role === "local" ? [] : [el("button", { text: "ดูตำแหน่งเครื่อง (Tracker)", onclick: () => goMode("trk") }), el("button", { text: "ศูนย์สถานะ", onclick: () => goMode("wall") })]), el("button", { text: "ทำงานแบบเสียบสาย", onclick: () => goMode("tools") }))));
}
let wfSig = "", wfZoneAt = 0, wfZoneBy = new Map();
/** serial -> { n: zone number, ap: access point name }, from the newest place known (Tracker, the bridge, a read through this computer). While choosing
 *  devices nothing is read again, so the cards do not move under the mouse */
function wfZones() {
  if (Date.now() - wfZoneAt > 3000 && !(wifi.selMode && wfZoneAt)) { wfZoneAt = Date.now(); wfZoneBy = new Map(trkAll().map((x) => { const m = trkAp(x.bssid); return [x.serial, m ? { n: m.ap.zone, ap: m.ap.name } : {}]; })); }
  return wfZoneBy;
}
/** the devices of the wireless system this page cannot use now, for the grey cards. Reads the whole list of devices: once a second is enough while numbers run */
let wfLostBy = ["", 0, []];
function wfLost(force) {
  if (wifi.up === false) return [];
  const key = [[...wifiDevs()].map((d) => d.serial), [...wifi.lost.keys()], [...wifi.ask], wifi.addrs.size].join(); if (!force && key === wfLostBy[0] && Date.now() - wfLostBy[1] < 1000) return wfLostBy[2];
  wfLostBy = [key, Date.now(), wifiAllRows().filter((x) => x.r && (x.k === "lost" || x.k === "cable" || (x.k === "found" && (wifi.addrs.has(x.r.serial) || wifi.lost.has(x.r.serial)))))]; return wfLostBy[2];
}
/** it may only be that this page has not reached it yet: nobody says "gone" about it */
const wfWaits = (x) => x.k === "found" && !cards.dropOf(x.r.serial);
const wfPlaceOf = (p) => (p.n ? "โซน " + p.n + (p.ap ? " · " + p.ap : "") : p.ap || "ยังไม่รู้โซน");
const wfPin = (serial) => el("button", { class: "wfb map", title: "หาตำแหน่งเครื่องนี้ในแผนที่ Tracker", "aria-label": "ดูตำแหน่ง", onclick: (e) => { e.stopPropagation(); wifiLocate([serial]); } }, cards.icon("pin"));
/** battery on a card: while it charges a drawn battery fills again and again (CSS .wfchg), so it is seen from a distance */
const wfBatt = (b) => { const n = b ? +b.level : 0; return !b || b.level === "" ? null : CHG.test(b.status || "") ? el("span", { class: "wfchg bt", title: "กำลังชาร์จ" }, el("i"), n + "%") : el("span", { class: "bt" + (n <= 15 ? " lo" : n < 40 ? " am" : "") }, cards.battIcon(n), n + "%"); };
const battSig = ({ serial, info: { battery: b } }) => (b ? [b.level, b.status, wifi.pop === serial && Math.round(b.temp)] : 0);      // the heat is only on the open card
/** the card of a connected device. tight = a low card: battery and place share a line */
function wfTile(d, tight, p) {
  const k = wfKind(d), b = wfBatt(d.info.battery), resting = d.resting, place = el("span", { class: "g zn" + (p.n || p.ap ? "" : " un"), text: wfPlaceOf(p) });
  const net = d.via === "wifi" ? el("span", { class: "wfb", title: resting ? (isTaken(d) ? "คอมอื่นกำลังใช้อยู่ · รอคิว" : "พร้อมใช้ · พักสายให้คอมหลักดูอยู่ สั่งงานได้เลย เว็บจะต่อให้เอง") : "ต่อผ่าน Wi-Fi " + d.addr }, cards.icon(resting ? "rest" : "wifi")) : el("span", { class: "wfb cable", title: "ตอนนี้เสียบสายอยู่ · ยังอยู่ในระบบไร้สาย" }, cards.icon("plug"));
  const id = el("span", { class: "g" }, d.info.model ? el("span", { class: "md", text: d.info.model + " · " }) : null, d.serial.slice(-6));
  const boot = /รีสตาร์ต/.test(d.busy || "");
  return [el("div", { class: "nm" }, el("span", { class: "g", text: st.nameOf(d.serial) || d.info.model || "เครื่อง" }), wifi.isNew.has(d.serial) ? el("em", { class: "wfnew", text: "NEW", title: "เพิ่งเพิ่มเข้าระบบไร้สาย (ป้ายหายเองใน 24 ชม.)" }) : null, el("em", { class: "wfdone", text: "ลบเสร็จ" }), k === "del" ? cards.icon("trash", 17, "bin") : null, wfNeed(d)),
    el("div", { class: "mt" }, b, tight && !k ? place : id, net, tight && !k ? wfPin(d.serial) : null),
    ...(k ? [k === "del" ? el("span", { class: "flys", "aria-hidden": "true" }, el("i"), el("i"), el("i")) : null, el("div", { class: "st" }, boot ? cards.icon("boot", 15, "spin") : null, el("span", { class: "g" }), el("b")), el("div", { class: "pg" }, el("u"))]
      : [tight ? null : el("div", { class: "mt" }, place, wfPin(d.serial)), wfBadges(d)])].filter(Boolean);
}
/** the numbers of a running job: written into the card that is there, so that its movement does not begin anew each time */
function wfTileRun(t, d) {
  const x = d.status || { title: shortJob(d.busy || "") }, n = x.ring != null ? Math.round(x.ring) : 0, big = x.big != null ? String(x.big) : "", left = wfKind(d) === "del" && !x.done && /^[\d,]+$/.test(big);
  const a = t.querySelector(".st .g"), b = t.querySelector(".st b"), u = t.querySelector(".pg u"); if (!a) return;
  a.textContent = left ? "กำลังลบ " + n + "%" : x.title || ""; b.textContent = left ? "เหลือ " + big : big; u.style.width = n + "%"; t.querySelector(".st").title = [x.title, big, x.unit].filter(Boolean).join(" ");
}
/** what is known about a device that is not connected: [sign, headline, small line, is it red] */
function wfGoneWhy(x) {
  const s = x.r.serial, o = cards.dropOf(s), m = mon.monDevs().find((y) => y.s === s), at = (o && o.at) || (wifi.lost.get(s) || {}).at || (m && !m.up && m.t) || 0;
  const b = o && o.b != null ? o.b : m && m.b != null ? m.b : null, since = at ? cards.ago(Date.now() - at) : "", hm = (t) => new Date(t).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }), small = [since, b != null ? "แบต " + b + "%" : ""].filter(Boolean).join(" · ") || "ยังไม่รู้ว่าหลุดเมื่อไหร่";
  if (o && o.boot) return ["boot", "กำลังรีสตาร์ต", "รอเครื่องกลับมา", "boot"];
  if (o && o.p) return ["power", cards.shutText(o), `ดับ ${hm(o.at)} · ${o.h ? since : `หลังกด ${Math.max(1, Math.round((o.at - o.p) / 1000))} วิ`}`, "shut"];
  if (o && o.u) return ["batt", cards.CUT, `ดับ ${hm(o.at)} · แบตก่อนดับ ${o.b}%`, "shut"];
  if (wfWaits(x)) return ["wifi", x.t, small === "ยังไม่รู้ว่าหลุดเมื่อไหร่" ? "ยังไม่ได้ต่อกับหน้านี้" : small, "wait"];
  if (x.k === "cable") return ["plug", "ต้องเสียบสายใหม่", small, ""];
  if (x.k === "found") return ["wifi", "สายขาด กำลังต่อใหม่", small, "wait"];
  if (o ? o.low : b != null && b <= 10 && !(m && m.c)) return ["batt", "น่าจะแบตหมด", `แบตล่าสุด ${b}%` + (since ? " · " + since : ""), ""];
  return ["nowifi", o ? "หลุด ไม่มีเตือนก่อน" : "หลุด", small, ""];
}
function wfGoneTile(x, tight, p) {
  const s = x.r.serial, [ic, t, sub, c] = wfGoneWhy(x), ack = cards.unseen(s);
  return [el("div", { class: "nm" }, el("span", { class: "g", text: x.name })), el("div", { class: "why " + c }, el("span", { class: "g", text: t, title: x.w || x.t }), cards.icon(ic, 16, c === "boot" ? "spin" : "")),
    tight && ack ? null : el("div", { class: "mt" }, el("span", { class: "g", text: sub })), ack ? el("button", { class: "ack", text: "รับทราบ", title: "เก็บไว้ในประวัติ แล้วเลิกเตือนสีแดง", onclick: (e) => { e.stopPropagation(); cards.seen(s); } }) : tight ? null : el("div", { class: "mt" }, el("span", { class: "g", text: wfPlaceOf(p) }), wfPin(s))].filter(Boolean);
}
/** one element per device that stays as long as what it shows stays: nothing blinks or starts over because another card changed */
const wfNodes = new Map();
function wfNode(key, sig, cls, make) {
  let x = wfNodes.get(key); if (!x) wfNodes.set(key, x = { n: el("div", { class: "wfdev", "data-serial": key, tabindex: "0", role: "button", onclick: () => wfTileClick(key), onkeydown: (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === x.n) { e.preventDefault(); wfTileClick(key); } } }), sig: "" });
  for (const [c, on] of Object.entries(cls)) x.n.classList.toggle(c, !!on);
  if (x.sig !== sig) { x.sig = sig; const keep = x.n.querySelector(".pwrx"); x.n.replaceChildren(...make()); if (keep && !cls.off) x.n.append(keep); }
  return x.n;
}
function wifiDraw(force) {
  if (!$("wfList")) return;
  const pill = $("wfBridge");
  pill.className = "wpill " + (wifi.up === null ? "wn" : wifi.up ? "ok" : "bd");
  pill.textContent = wifi.up === null ? "ตัวกลาง: กำลังตรวจ" : wifi.up ? "ตัวกลางเชื่อมแล้ว" : "ยังไม่เจอตัวกลาง";
  $("wfSetup").hidden = !wifi.setupOpen;
  // an old bridge that lets go too early: every computer, and it gets in the way of the work here. A newer one for the main computer is only told on the settings page
  $("wfUpd").hidden = !(wifi.up && wifi.direct && !wifi.calm);
  $("wfOldBridge").hidden = !(wifi.up && !wifi.direct); $("wfOldMain").hidden = auth.me.role !== "admin";
  wifiGate();
  $("wfBridgeNote").textContent = wifi.up ? "กดเครื่องเพื่อดูละเอียด · กด ☑ เลือก เพื่อทำหลายเครื่อง" : "";
  // by name: AREA01, AREA02 … BULKY01 … stand together (case and spaces do not count). By zone: new ones first, as before
  const byName = wifi.order === "name", conn = wifiDevs(), have = new Set(conn.map((d) => d.addr));
  for (const x of [...wifi.sel]) if (!conn.some((d) => d.serial === x)) wifi.sel.delete(x);
  const lostAll = wfLost(force), canJoin = new Set(wifi.list.filter((y) => y.state === "device").map((y) => y.serial)), lost = lostAll.filter((x) => !canJoin.has(x.addr) && !have.has(x.addr));
  const stg = $("wfStage"), zoneBy = wfZones(), pOf = (s) => zoneBy.get(s) || {};
  for (const d of conn) { const b = d.info.battery, p = pOf(d.serial); cards.watch(d.serial, { batt: b && b.level !== "" ? +b.level : null, chg: !!b && CHG.test(b.status || ""), il: ilNeed(d), zone: p.n || 0, zn: p.n ? wfPlaceOf(p).slice(5) : "", del: wfKind(d) === "del", bad: !!(d.status && d.status.err) }); }
  // which cards: connected now (with the ones somebody switched off, until that was seen) · all · only the ones that are gone
  const grey = lost.filter((x) => wifi.show !== "on" || cards.unseen(x.r.serial)), live = wifi.show === "off" ? [] : conn, greyAt = new Set(grey.map((x) => x.addr));
  const others = wifi.show === "off" ? [] : wifi.list.filter((y) => !have.has(y.serial) && !greyAt.has(y.serial));
  const sig = JSON.stringify([conn.map((d) => pOf(d.serial)), grey.map((x) => [x.r.serial, x.name, x.k, wfGoneWhy(x), pOf(x.r.serial), cards.unseen(x.r.serial)]), lost.length, lost.filter(wfWaits).length, wifi.show, wifi.up, wifi.direct, wifi.isNew.size, wifi.view, wifi.lost.size, [...wifi.sel], wifi.selMode, wifi.pop, wifi.dens, wifi.order, stg ? [stg.clientWidth, stg.clientHeight] : 0, conn.map((d) => [d.serial, d.via, d.resting, d.busy, d.status && [d.status.title, d.status.big, d.status.unit, d.status.ring], d.info.storage, battSig(d), st.nameOf(d.serial), d.info.screenOn, d.info.locked, d.info.settingsLocked, d.info.kiosk, ilNeed(d), delMust(d), !d.info.il]), ilToday() ? 1 : 0, others.map((x) => [x.serial, x.state]), [...wifi.busy]]);
  if (wifi.view === "all") wifiAllDraw();
  const ds = conn.filter((d) => wifi.sel.has(d.serial));
  $("wfDock").hidden = !ds.length;
  if ($("wfStage")) $("wfStage").classList.toggle("selmode", wifi.selMode);
  document.querySelector("#wifiApp .wfx").classList.toggle("hasdock", ds.length > 0);
  $("wfSelMode").classList.toggle("on", wifi.selMode); $("wfSelMode").textContent = wifi.selMode ? "☑ กำลังเลือก (กดเพื่อปิด)" : "☑ เลือก";
  $("wfDens").textContent = wifi.dens === "big" ? "⊟ ย่อการ์ด" : "⊞ ขยายการ์ด";
  $("wfOrd").textContent = byName ? "🔤 เรียงตามชื่อ" : "🗺 เรียงตามโซน";
  wfside.draw(force);
  if (!force && sig === wfSig) return;
  wfSig = sig;
  const byKind = (k) => conn.filter((d) => wfKind(d) === k).length;
  sky($("wfSky")); cards.drawFeed();
  const nLost = lost.filter((x) => !wfWaits(x)).length;
  $("wfSeg").replaceChildren(...[["on", "ตอนนี้", conn.length, "เฉพาะเครื่องที่ต่ออยู่ตอนนี้"], ["all", "ทั้งหมด", conn.length + lost.length, "รวมเครื่องที่หลุด เป็นการ์ดสีเทา"], ["off", "หลุด", nLost, "เฉพาะเครื่องที่ไม่ได้ต่ออยู่"]].map(([k, t, n, title]) => el("button", { class: (wifi.show === k ? "on " : "") + (k === "off" && n ? "bad" : ""), "data-show": k, "aria-pressed": String(wifi.show === k), title,
    onclick: () => { wifi.show = k; localStorage.setItem("wfShow", k); wifiDraw(true); const b = $("wfSeg").querySelector(`[data-show=${k}]`); if (b) b.focus({ preventScroll: true }); } }, t, el("b", { text: String(n) }))));
  // one list, left to right and down: by name, or by zone with the new ones first
  const nm = (x) => x.nm.toUpperCase().replace(/\s+/g, ""), byNm = (a, b) => nm(a).localeCompare(nm(b), "en", { numeric: true }) || a.s.localeCompare(b.s), fresh = (x) => (wifi.isNew.has(x.s) ? 1 : 0), zn = (x) => pOf(x.s).n || 999;
  const list = [...live.map((d) => ({ s: d.serial, d, nm: st.nameOf(d.serial) || d.info.model || "" })), ...grey.map((x) => ({ s: x.r.serial, x, nm: x.name }))].sort(byName ? byNm : (a, b) => fresh(b) - fresh(a) || zn(a) - zn(b) || byNm(a, b));
  const grid = $("wfList"), L = wfLayout(list.length + others.length), act = document.activeElement;
  const tiles = list.map(({ s, d, x }) => {
    const p = pOf(s), ticked = wifi.sel.has(s), pop = wifi.pop === s;
    if (x) return wfNode(s, JSON.stringify(["off", x.name, x.w, x.t, wfGoneWhy(x), p, L.tight, cards.unseen(s)]), { off: 1, gone: 1, shut: wfGoneWhy(x)[3] === "shut", wait: wfGoneWhy(x)[3] === "wait", sel: 0, pop, del: 0, lock: 0, unlock: 0, work: 0, zap: 0, pwr: 0, loud: 0 }, () => wfGoneTile(x, L.tight, p));
    const k = wfKind(d), t = wfNode(s, JSON.stringify([st.nameOf(s), d.info.model, d.via, d.addr, d.resting, wifi.isNew.has(s), k, k && /รีสตาร์ต/.test(d.busy), k ? 0 : d.info.storage, battSig(d).slice ? battSig(d).slice(0, 2) : 0, ilNeed(d), p, L.tight]),
      { off: 0, gone: 0, shut: 0, wait: 0, sel: ticked, pop, del: k === "del", lock: k === "lock", unlock: k === "unlock", work: k === "work" }, () => wfTile(d, L.tight, p));
    t.title = wfAddr(d) + (wifi.selMode ? " · กดเพื่อเลือก/เอาออก" : " · กด หรือลากการ์ด เพื่อดูรายละเอียด"); if (k) wfTileRun(t, d); return t;
  });
  for (const s of wfNodes.keys()) if (!list.some((x) => x.s === s)) wfNodes.delete(s);
  for (const x of others) {
    const busy = wifi.busy.has(x.serial);
    const note = x.state === "device" ? (busy ? "กำลังต่อ ..." : "พบเครื่อง ยังไม่ได้ต่อ") : x.state === "unauthorized" ? (wifi.direct ? "ยังไม่ได้อนุญาตกุญแจกลาง · กด ＋ เพิ่มเครื่อง" : "กด Allow ที่หน้าจอเครื่อง") : "หลุด · ปิด-เปิด Wireless debugging ที่เครื่องใหม่";
    tiles.push(el("div", { class: "wfdev off", "data-serial": x.serial },
      el("div", { class: "nm" }, el("span", { class: "g", text: x.model || "เครื่อง" })), el("div", { class: "mt" }, el("span", { class: "g", text: x.serial })), el("div", { class: "mt", title: note }, el("span", { class: "g", text: note })),
      x.state === "device" && !busy ? el("button", { class: "wfconn", text: "ต่อ", onclick: () => wfOpen(x.serial) }) : null));
  }
  grid.classList.toggle("tight", L.tight); grid.style.gridTemplateColumns = `repeat(${L.cols}, minmax(0, 1fr))`; grid.style.gridAutoRows = L.th + "px";
  if (!tiles.length) grid.replaceChildren(el("div", { class: "wnote none", text: wifi.up === false || wifi.up === null ? "รอตัวกลาง" : wifi.show === "off" ? "ไม่มีเครื่องหลุด" : lost.length ? "ตอนนี้ยังไม่มีเครื่องต่ออยู่" : "ยังไม่มีเครื่องไร้สาย · กด ＋ เพิ่มเครื่อง แล้วเสียบสาย" }));
  else if (tiles.length !== grid.children.length || tiles.some((t, i) => grid.children[i] !== t)) { const had = grid.contains(act); grid.replaceChildren(...tiles); if (had && act.isConnected) act.focus({ preventScroll: true }); }
  $("wfSum").textContent = conn.length + " เครื่อง"; $("wfSum").hidden = !conn.length;
  const nIn = conn.filter((d) => ilNeed(d) === "in").length, nOut = conn.filter((d) => ilNeed(d) === "out").length, nAsk = conn.filter((d) => !d.info.il && !d.resting).length;
  $("wfIl").hidden = !(nIn || nOut); $("wfIl").textContent = [`🚪 ต้องออก iLauncher ก่อนลบ ${nIn}`, nOut ? `ออกอยู่ ${nOut}` : "", nAsk ? `กำลังเช็กอีก ${nAsk}` : ""].filter(Boolean).join(" · ");
  // the box at the top says what is going on: the lines to the cards begin there
  const KIND4 = [["del", "trash", "กำลังลบ"], ["lock", "lock", "กำลังล็อก"], ["unlock", "unlock", "กำลังปลดล็อก"], ["work", "work", "กำลังทำงาน"]].filter(([k]) => byKind(k)), [hk, hi, ht] = KIND4[0] || ["pc", "pc", "เชื่อมต่อแล้ว"];
  const sub = [`ต่ออยู่ ${conn.length} เครื่อง`, ...KIND4.slice(1).map(([k, , t]) => t + " " + byKind(k))].join(" · "), hub = $("wfNodes").firstElementChild, hsig = [hk, byKind(hk), sub].join();
  if (!hub || hub.dataset.k !== hsig) $("wfNodes").replaceChildren(el("div", { class: "wfnode on " + hk, id: "wfN-" + hk, "data-k": hsig }, cards.icon(hi, 28), el("div", {}, el("b", { text: ht + (KIND4.length ? ` ${byKind(hk)} เครื่อง` : "") }), el("small", { text: sub }))));
  $("wfFindB").hidden = !conn.length && !lost.length;
  // popup with everything about one device (and its tools)
  const pd = conn.find((d) => d.serial === wifi.pop), pg = pd ? null : lostAll.find((x) => x.r.serial === wifi.pop), pop = $("wfDetail");
  if (!pd && !pg) wifi.pop = "";
  if (pd || pg) {
    const at = [...pop.querySelectorAll(".wfcol,.wfcard")].map((e) => e.scrollTop), btns = () => [...pop.querySelectorAll("button")], fi = pop.contains(document.activeElement) ? btns().indexOf(document.activeElement) : -1, same = pop.dataset.of === wifi.pop, first = pop.hidden;
    const lg = pop.querySelector(".lg"), lgTop = lg ? lg.scrollTop : 0;
    cards.bigShow(pop); pop.hidden = false; pop.dataset.of = wifi.pop; pop.replaceChildren(pd ? wfCard(pd) : wfGoneCard(pg));
    if (same && !first) { [...pop.querySelectorAll(".wfcol,.wfcard")].forEach((e, i) => (e.scrollTop = at[i] || 0)); const l2 = pop.querySelector(".lg"); if (l2) l2.scrollTop = lgTop; if (fi >= 0 && btns()[fi]) btns()[fi].focus({ preventScroll: true }); }
  } else pop.hidden = true;
  // bottom bar: file numbers of the selection (the bar is only shown while something is selected)
  $("wfScope").textContent = ds.length ? "เลือก " + ds.length + " เครื่อง" : "";
  const dOut = ds.filter(delMust).length; $("wfOutRow").hidden = !dOut; $("wfOutN").textContent = `🚪 ต้องออก iLauncher ก่อนลบ ${dOut} เครื่อง · ลบได้เลย ${ds.length - dOut} เครื่อง`;
  if (ds.some((d) => !d.info.storage)) ["wfCS", "wfCT", "wfCF"].forEach((k) => ($(k).textContent = "กำลังนับ..."));
  else if (ds.length) {
    const counting = ds.some((d) => d.info.storage.counting);
    const sum = (k) => ds.reduce((a, d) => [a[0] + (d.info.storage[k] || [0])[0], a[1] + (d.info.storage[k] || [0, 0])[1]], [0, 0]);
    const f = (x) => (counting ? "กำลังนับ..." : x[0].toLocaleString() + " ไฟล์ · " + human(x[1]));
    $("wfCS").textContent = f(sum("success")); $("wfCT").textContent = f(sum("trash")); $("wfCF").textContent = f(sum("fail"));
  }
  wifiLines();
}
function wfTileClick(serial) {
  if (wifi.selMode && !devices.has(serial)) return;      // a grey card cannot be given work
  if (wifi.selMode) { if (wifi.sel.has(serial)) wifi.sel.delete(serial); else wifi.sel.add(serial); }
  else wifi.pop = wifi.pop === serial ? "" : serial;
  wifiDraw(true);
  // looked at closely: ask again how it stands with iLauncher, somebody may have left or entered it at the device
  const d = devices.get(serial);
  if (wifi.pop === serial && !wifi.selMode && d && !d.closed && !d.busy && !d.resting && (d.info.il || []).length) ilState(d).then((s) => { if (!d.busy) ilKeep(d, s); }).catch(() => {});
}
/** how the cards fill the frame: as many columns as fit, rows as high as the frame allows. Too many for it: narrower, then lower cards, then the list scrolls */
function wfLayout(n) {
  const w = $("wfWrap"), W = w.clientWidth - 4, H = w.clientHeight - 4, gap = WF_GAP, big = wifi.dens === "big", phone = matchMedia("(max-width:860px)").matches;
  let out = null;
  for (const tw of big ? [250] : phone ? [156] : [190, 174, 158]) {
    const cols = Math.max(1, Math.floor((W + gap) / (tw + gap))), rows = Math.max(1, Math.ceil(n / cols)), th = Math.floor((H - (rows - 1) * gap) / rows);
    out = { cols, rows, th: Math.min(big ? 128 : 116, th), tight: false };
    if (big || phone) return { ...out, th: big ? 128 : 102 };
    if (th >= 98) return out;
  }
  return out.th >= 74 ? { ...out, tight: true } : { ...out, tight: true, th: 74 };
}
const WF_GAP = 10;
/** Every device this hub knows, and only this: can THIS page use it now? wifi / usb = yes · found = being called · lost = was connected before, not
 *  reached now · cable = only a cable brings it back · off = not in the wireless system. Every page opens its own links each time it is opened, so
 *  "not connected yet" says nothing about the device: whether it really dropped, and when, is on Tracker › ประวัติเครื่อง (the main computer) */
function wfStateOf(r) {
  const s = r.serial, d = devices.get(s), a = wifi.addrs.get(s), l = wifi.lost.get(s);
  if (d && !d.closed) return d.via === "wifi" ? ["wifi", d.resting ? (isTaken(d) ? "คอมอื่นกำลังใช้อยู่ · รอคิว" : "พร้อมใช้ · พักสายให้คอมหลัก") : "Wi-Fi ต่ออยู่"] : ["usb", a ? "เสียบสายอยู่ · อยู่ในระบบไร้สาย" : "USB ต่ออยู่"];
  if (wifi.released.has(s)) return ["off", "พักโหมด Wi-Fi (ใช้สาย USB)"];
  if (wifiOut(r)) return ["off", "เอาออกแล้ว"];
  if (wifi.ask.has(s)) return ["found", "กำลังลองต่อ ..."];
  if (!l && !a && r.via !== "wifi") return ["off", "ไม่ได้ใช้ไร้สาย"];
  if (wifi.up === false) return ["found", "รอเปิดโปรแกรมตัวกลาง"];
  if (wifi.up && !wifi.direct) return ["lost", "เคยต่อ · ตอนนี้ต่อไม่ได้"];      // the old program: the page does not call devices by itself
  if (wifi.direct) {
    const here = wifiDevs().filter((x) => x.via === "wifi"), sees = mon.seesNow(s);
    if (wifi.denied.has(s)) return ["cable", "ต้องเสียบสายใหม่ · เครื่องยังไม่รู้จักกุญแจของฮับ"];
    if (!a) return ["cable", "ต้องเสียบสายใหม่ · เว็บไม่รู้ IP"];
    if (here.some((x) => x.addr === a)) return ["cable", "ต้องเสียบสายใหม่ · IP เดิมเป็นของเครื่องอื่นแล้ว"];
    // "refused at once" is believed only when this computer reaches others: with its own network down every device looks like that
    const far = sees ? "" : mon.needsCable(s);
    if (far === "key") return ["cable", "ต้องเสียบสายใหม่ · เครื่องยังไม่รู้จักกุญแจของฮับ"];
    if (far || (!sees && wifi.shut.get(s) === a && here.length)) return ["cable", "ต้องเสียบสายใหม่ · โหมดไร้สายปิดอยู่", WHY.shut];
    { const o = cards.dropOf(s); if (o && o.p && (!sees || Date.now() - o.at < 2 * BLIP_MS)) return ["lost", cards.shutText(o)]; }      // the main computer notices it only later
    if (sees && (l || wifi.fails.get(s))) return ["found", "เครื่องปกติ · หน้านี้กำลังต่อใหม่ ..."];
    if (l ? Date.now() - l.at > BLIP_MS : wifi.fails.get(s)) return ["lost", "เคยต่อ · ตอนนี้ต่อไม่ได้"];
  }
  return ["found", "กำลังต่อ ..."];
}
/** a row that is not connected, whatever the reason */
const wfGone = (x) => x.k === "lost" || x.k === "found" || x.k === "cable";
/** last known place { ap, at } of a device, or null: what this page read itself or what the main computer read, whichever is newer */
function wfPlace(r) {
  const m = mon.monDevs().find((y) => y.s === r.serial);
  return m && m.a && m.at > (r.apAt || 0) ? { ap: m.a, at: m.at } : r.apBssid ? { ap: r.apBssid, at: r.apAt || 0 } : null;
}
// in words: AP name + zone + the time it was read
function wfWhere(r) {
  const p = wfPlace(r); if (!p) return "ยังไม่รู้";
  const m = trkAp(p.ap), dv = devices.get(r.serial), live = dv && !dv.closed;
  return (m ? m.ap.name + " · " + zoneName(trkZ(m.ap.zone)) : "AP " + p.ap) + " · " + (live ? "ปัจจุบัน " : "เห็นล่าสุด ") + fmtTime(p.at);
}
function wifiAllRows() {
  const rows = registryRows().map((r) => { const [k, t, w] = wfStateOf(r); return { k, t, w: w || wifi.whyS.get(r.serial) || "", r, name: st.nameOf(r.serial) || r.name || r.model || "เครื่อง", addr: (devices.get(r.serial) || {}).addr || (wifi.lost.get(r.serial) || {}).addr || wifi.addrs.get(r.serial) || r.addr || r.wifiAddr || "", seen: r.viaAt || r.lastSeen || 0 }; });
  // devices the computer's adb sees on the network that are not connected here yet
  const have = new Set(wifiDevs().map((d) => d.addr));
  for (const x of wifi.list.filter((y) => !have.has(y.serial)))
    rows.push({ k: x.state === "device" ? "found" : "lost", t: x.state === "device" ? "พบในวง Wi-Fi · ยังไม่ได้ต่อ" : x.state === "unauthorized" ? "รอ Allow ที่เครื่อง" : "เคยต่อ · ตอนนี้ต่อไม่ได้", r: null, name: x.model || "เครื่องที่ยังไม่รู้จัก", addr: x.serial, seen: Date.now(), net: x });
  const ord = { cable: 0, lost: 1, found: 2, wifi: 3, usb: 4, off: 5 };
  return rows.sort((a, b) => ord[a.k] - ord[b.k] || b.seen - a.seen);
}
/** what can be done with a device that is not connected: on its line in the table and on its big card */
function wfGoneBtns(x) {
  if (!x.r) return [];
  const s = x.r.serial, on = (fn) => (e) => { e.stopPropagation(); fn(); }, p = wfPlace(x.r), ap = p && trkAp(p.ap), seen = ap ? { t: ap.ap.name, n: "เห็นล่าสุด " + fmtTime(p.at), go: ap.ap.name, at: p.at, dots: [] } : null;
  return [wfGone(x) && !wifi.ask.has(s) && wifi.direct && wifi.addrs.has(s) ? el("button", { class: "wftry", text: "🔄 ลองต่อเลย", onclick: on(() => wifiTry(s)) }) : null,
    !(x.net && x.net.state === "device") ? monBtn(s) : null,
    wfGone(x) && find.mayCall(s) ? el("button", { class: "wfcall", text: "📞 เรียกเบอร์", title: "เครื่องหลุดหรือเปิดใหม่ ใช้มือถือ Android เดินเรียกเบอร์บลูทูธ (ทดลอง)", onclick: on(() => find.openCall(s, seen, x.name)) }) : null,
    auth.me.role === "admin" || auth.me.role === "local" ? (wfGone(x) && wifi.addrs.has(s) ? el("button", { class: "wfout", text: "✕ เอาออก", title: "เลิกต่อและเลิกเตือนเครื่องนี้ ประวัติไม่ถูกลบ", onclick: on(() => wifiRemove(s)) })
      : wifiOut(x.r) && x.r.wifiWas ? el("button", { class: "wfout", text: "↩ เอากลับ", onclick: on(() => wifiPutBack(x.r)) }) : null) : null].filter(Boolean);
}
function wifiAllDraw() {
  if (!$("wfTb")) return;
  const all2 = wifiAllRows(), cnt = (k) => all2.filter((x) => x.k === k).length;
  const chips = [["all", "ทั้งหมด", all2.length], ["wifi", "ต่ออยู่"], ["found", "กำลังต่อ"], ["lost", "เคยต่อ ตอนนี้ต่อไม่ได้"], ["cable", "ต้องเสียบสายใหม่"], ["usb", "เสียบสายอยู่"], ["off", "ไม่ได้ใช้ไร้สาย"]].map(([k, t, n]) => [k, t, n ?? cnt(k)]);
  $("wfChips").replaceChildren(...chips.map(([k, t, n]) => el("button", { class: wifi.filt === k ? "on" : "", onclick: () => { wifi.filt = k; wifiAllDraw(); } }, t, el("b", { text: String(n) }))));
  const q2 = wifi.q.trim().toLowerCase();
  const shown = all2.filter((x) => (wifi.filt === "all" || x.k === wifi.filt) && (!q2 || [x.name, x.r && x.r.model, x.r && x.r.serial, x.addr].join(" ").toLowerCase().includes(q2)));
  const th = $("wfThSel"); if (th) th.hidden = !wifi.selMode;
  const canSel = (x) => x.r && devices.get(x.r.serial) && !devices.get(x.r.serial).closed && devices.get(x.r.serial).via === "wifi";
  $("wfTb").replaceChildren(...(shown.length ? shown.map((x) => el("tr", { class: x.k + (wifi.selMode && x.r && wifi.sel.has(x.r.serial) ? " sel" : ""), onclick: () => { if (wifi.selMode && canSel(x)) { if (wifi.sel.has(x.r.serial)) wifi.sel.delete(x.r.serial); else wifi.sel.add(x.r.serial); wifiDraw(true); wifiAllDraw(); } } },
    wifi.selMode ? el("td", { class: "wfck", text: !canSel(x) ? "—" : wifi.sel.has(x.r.serial) ? "☑" : "☐", title: canSel(x) ? "เลือก/เอาออก" : "เลือกไม่ได้ (ไม่ได้ต่อ Wi-Fi อยู่)" }) : null,
    el("td", {}, el("b", { text: x.name }), el("div", { class: "sub", text: x.r ? [x.r.model, x.r.serial].filter(Boolean).join(" · ") : "" })),
    el("td", {}, el("span", { class: "wst " + x.k, text: x.t }), wfGone(x) && x.w ? el("div", { class: "sub", text: x.w }) : null),
    el("td", { text: x.addr || "-" }),
    el("td", { text: x.seen ? fmtTime(x.seen) : "-" }),
    el("td", {}, x.r && wfPlace(x.r) ? el("div", { class: "wfwh" }, el("span", { text: wfWhere(x.r) }), el("button", { class: "wfpin", text: "📍", title: "ดูบนแผนที่ Tracker", onclick: () => wifiLocate([x.r.serial]) })) : el("span", { class: "sub", text: "ยังไม่รู้ตำแหน่ง" })),
    el("td", {}, x.net && x.net.state === "device" ? el("button", { text: "ต่อ", onclick: () => wfOpen(x.net.serial) }) : null, ...wfGoneBtns(x)))) :
    [el("tr", {}, el("td", { colspan: "7", class: "wnote", text: all2.length ? "ไม่พบเครื่องที่ค้นหา" : "ยังไม่มีเครื่องในทะเบียน" }))]));
}
function wifiView(v) {
  wifi.view = v;
  $("wfAll").hidden = v !== "all"; $("wfStage").hidden = v !== "live"; if (v !== "live") $("wfDetail").hidden = true;
  document.querySelectorAll("#wifiApp .live-only").forEach((b) => (b.hidden = v !== "live"));
  if (v === "all") wifi.pop = "";
  $("wfVLive").classList.toggle("on", v === "live"); $("wfVAll").classList.toggle("on", v === "all");
  if (v === "all") { loadCloudDevs().finally(wifiAllDraw); trkMapLoad().then(wifiAllDraw); wifiAllDraw(); } else wifiDraw(true);
}
/** from the status centre: straight to this device's card on the wireless page, where files are deleted and the rest is done */
let wfGoN = 0;
async function wfGo(serial) {
  await goMode("wifi"); if (!document.body.classList.contains("mode-wifi")) return;
  const n = ++wfGoN, here = () => n === wfGoN && document.body.classList.contains("mode-wifi"), has = () => wifiDevs().some((d) => d.serial === serial);
  wifiView("live"); if (!has()) wfSay("กำลังหา " + (st.nameOf(serial) || serial) + " ...");
  for (let up = 0, i = 0; up < 24 && i < 240 && here() && !has(); i++) { await new Promise((res) => setTimeout(res, 500)); if (wifi.up) up++; }      // 12 s for the links to open, counted from when the bridge program answers
  if (!here()) return;
  if (has()) { wifi.selMode = false; wifi.pop = serial; $("wfMsg").hidden = true; wifiDraw(true); return; }
  wifi.q = $("wfQ").value = serial; wifi.filt = "all"; wifiView("all");
  wfSay((st.nameOf(serial) || serial) + " ยังไม่ได้ต่อไร้สายกับคอมนี้ จึงยังลบหรือสั่งงานไม่ได้", true);
}
/** the big card of a device that is not connected: what was known last, its history, and the ways to get it back */
function wfGoneCard(x) {
  const r = x.r, s = r.serial, [ic, t, sub, c] = wfGoneWhy(x), o = cards.dropOf(s), m = mon.monDevs().find((y) => y.s === s), hms = (v) => new Date(v).toLocaleTimeString("th-TH"), kv = (k, v) => [el("span", { text: k }), el("b", { text: v })];
  const at = (o && o.at) || (wifi.lost.get(s) || {}).at || (m && !m.up && m.t) || 0, b = o && o.b != null ? o.b + "%" : m && m.b != null ? m.b + "%" : r.battery ? String(r.battery) : "-";
  const say = o && o.u ? `${t} · ดับกะทันหัน · ${sub} · ไม่มีคนกดปิด (เดา) · เสียบสายแล้วจะรู้เหตุจริง` : c === "shut" ? `${t} · กดปุ่ม ${hms(o.p)} · ดับ ${hms(o.at)}` : o && !o.boot && c !== "wait" ? `${t} · ${sub} · ก่อนหลุดไม่มีเสียงเตือนกดปุ่มปิดเครื่อง` : t + " · " + sub;
  return el("div", { class: "wfcard gone" }, el("h3", {}, el("span", { text: x.name }), el("button", { class: "wfx2", text: "✕", title: "ปิด", "aria-label": "ปิดการ์ด", onclick: () => { wifi.pop = ""; wifiDraw(true); } })),
    el("div", { class: "sub", text: [r.model, "รหัส " + s].filter(Boolean).join(" · ") }),
    el("div", { class: "wfsay " + c }, cards.icon(ic, 20, c === "boot" ? "spin" : ""), el("span", { text: say }), cards.unseen(s) ? el("button", { text: "รับทราบ", onclick: () => cards.seen(s) }) : null),
    el("div", { class: "wftwo" }, el("div", { class: "wfcol" }, el("div", { class: "kv" }, ...kv("สถานะ", x.t), ...(x.w ? kv("เพราะ", x.w) : []), ...kv("หลุดเมื่อ", at ? fmtTime(at) : "ยังไม่รู้"), ...kv("แบตก่อนหลุด", b), ...kv("ที่อยู่ในเครือข่าย", x.addr || "-"), ...kv("ระบบ", r.android ? "Android " + r.android : "-"), ...kv("ล็อกออกงาน", r.fieldLock || "-"), ...kv("ตำแหน่งล่าสุด", wfWhere(r)))), wfhist.logBox(s)),
    el("div", { class: "wftools" }, el("div", { class: "wfg" }, el("h4", {}, el("span", { text: "ตามเครื่องกลับมา" })), el("div", { class: "g n3" }, ...wfGoneBtns(x), el("button", { text: "🗺 ดูตำแหน่ง", onclick: () => wifiLocate([s]) })))));
}
/** the big card of one connected device: how it stands, its history and every tool for it */
function wfCard(d) {
  const i = d.info, s = i.storage, b = i.battery, fs = flashState(d);
  const pct = s && s.total ? Math.round((s.used / s.total) * 100) : 0;
  const ip = (String(wfAddr(d)).match(/^(\d+\.\d+\.\d+\.\d+)/) || [])[1];
  const kv = (k, v) => [el("span", { text: k }), el("b", { text: v })];
  const ok = s && !s.counting;
  const fl = (k, lbl, cls) => el("div", { class: cls || "" }, el("b", { text: ok && s[k] ? s[k][0].toLocaleString() : "…" }), document.createTextNode(lbl + (ok && s[k] ? " · " + human(s[k][1]) : "")));
  const locked = (i.locked || []).length || i.settingsLocked;
  const k = wfKind(d), r = registryRows().find((x) => x.serial === d.serial);
  const only = (fn) => () => wifiOnTicked(fn, [d.serial]);
  const only1 = (fn) => (e) => { const b = e.currentTarget; b.disabled = true; fn().finally(() => { b.disabled = false; }); };
  const mode = el("select", { class: "wfsel", title: "วิธีล็อก Settings", onchange: (e) => { wifi.lockWay = e.target.value; } }, ...[["suspend", "พัก Settings"], ["disable", "ปิด Settings"]].map(([v, t]) => el("option", { value: v, text: t, ...(v === wifi.lockWay ? { selected: "" } : {}) })));
  // one frame per kind of tool: heading, how it stands now, buttons of one size
  const grp = (t, n, now, ...kids) => el("div", { class: "wfg" }, el("h4", {}, el("span", { text: t }), now ? el("em", { text: now }) : null), el("div", { class: "g n" + n }, ...kids));
  const hasIl = i.kiosk || (i.il || []).length > 0, need = ilNeed(d), code = ilToday(), al = pwrlive.alertOf(d.serial);
  // a device that refuses deleting inside iLauncher starts with "leave first"; what was chosen by hand stays. Outside already: nothing to leave
  const wayOut = () => delOut(d), del = (k) => only(() => actions[k](!!wayOut()));
  return el("div", { class: "wfcard" },
    el("h3", {}, el("span", { text: st.nameOf(d.serial) || i.model || "เครื่อง" }), el("span", { class: "wfb" }, cards.icon(d.via === "wifi" ? "wifi" : "plug")),
      need ? el("span", { class: "wfil " + need, title: need === "in" ? "ตอนอยู่ใน iLauncher เครื่องนี้ไม่ยอมให้ลบไฟล์ · เลือก ออก iLauncher ก่อนลบ ในช่อง ลบไฟล์ แล้วกดลบได้เลย" : "เสร็จแล้วกด ↩ กลับเข้า" }, cards.padlock(17), need === "in" ? "ต้องออก iLauncher ก่อนลบ" : "ออก iLauncher อยู่ · ลบได้") : null,
      el("button", { class: "wfx2", text: "✕", title: "ปิด", "aria-label": "ปิดการ์ด", onclick: () => { wifi.pop = ""; wifiDraw(true); } })),
    el("div", { class: "sub", text: [i.model, i.profile && i.profile.name, "รหัส " + d.serial].filter(Boolean).join(" · ") }),
    al ? el("div", { class: "wfsay shut" }, cards.icon("bell", 20, al.on ? "bell" : ""), el("span", { text: `มีคนกดปุ่มปิดเครื่อง ${new Date(al.at).toLocaleTimeString("th-TH")}` }), ...pwrlive.buttons(d.serial)) : null,
    el("div", { class: "wftwo" }, el("div", { class: "wfcol" },
    k && d.status ? el("div", { class: "now", text: "▶ " + [d.status.title, d.status.big != null ? d.status.big : "", d.status.unit || ""].filter((v) => v !== "").join(" ") }) : null,
    mayLive() ? el("button", { class: "wflive", text: "🖥 ดู / คุมจอสด", onclick: () => startLive(d) }) : null,
    mayAi() ? el("button", { class: "wfai", text: "🩺 ถามหมอ AI", title: "เห็นเฉพาะเจ้าของ", onclick: () => startDoctor(d) }) : null,
    s ? el("div", {}, el("div", { class: "big", text: human(s.used) + " (" + pct + "%)" }), el("div", { class: "bar " + (pct > 85 ? "bad" : pct > 70 ? "warn" : "") }, el("u", { style: "width:" + pct + "%" })),
      el("div", { class: "sub", text: "เหลือว่าง " + human(s.total - s.used) + " จาก " + human(s.total) })) : el("div", { class: "sub", text: "กำลังอ่านที่เก็บ ..." }),
    el("div", { class: "files" + (ok && s.photo ? "" : " n3") }, fl("success", " ส่งแล้ว"), fl("trash", " ขยะ"), fl("fail", " ยังไม่ส่ง", "f"), ok && s.photo ? fl("photo", " รูปในเครื่อง", "p") : null),
    el("div", { class: "kv" },
      ...kv("การเชื่อมต่อ", (d.via === "wifi" ? "Wi-Fi · " : "เสียบสายอยู่ · Wi-Fi ") + (ip || wfAddr(d))), ...kv("พอร์ต / ชื่อใน adb", String(wfAddr(d))),
      ...kv("แบตเตอรี่", b ? b.level + "%" + (b.status ? " · " + b.status : "") : "-"),
      ...kv("สุขภาพแบต", b ? (b.health || "-") + (b.temp ? " · " + b.temp + "°C" : "") : "-"),
      ...kv("ระบบ", i.android ? "Android " + i.android : "-"),
      ...kv("Flash Kit", i.flash ? (i.flash.length ? i.flash.map((f) => f.ver || f.pkg).join(", ") + (fs === "old" ? " (เก่า)" : "") : "ไม่มี") : "-"),
      ...(i.boot ? [...kv("ดับครั้งล่าสุด", bootText(i.boot)), ...kv("เปิดกลับมาเมื่อ", i.bootAt ? fmtTime(i.bootAt) : "-")] : []),
      ...kv("หน้าจอ", i.screenOn === false ? "ดับอยู่" : i.screenOn ? "เปิดอยู่" : "-"),
      ...kv("ล็อกออกงาน", locked ? "ล็อกอยู่" : "ไม่ล็อก"),
      ...kv("iLauncher", i.kiosk ? "ใช้อยู่" : (i.il || []).length ? "ออกอยู่ (มีแอป)" : ilMaybe(d) ? "ยังไม่รู้จัก" : "ไม่มี"), ...(hasIl || !i.home ? [] : kv("แอปหน้าหลัก", i.home)),
      ...(find.mayFind() ? kv("เบอร์บลูทูธ", find.btText(d.serial)) : []),
      ...kv("ตำแหน่งล่าสุด", wfWhere(r || { serial: d.serial })))), wfhist.logBox(d.serial)),
    el("div", { class: "wftools" }, grp("ลบไฟล์", 2, "",
      hasIl ? el("select", { class: "wfsel wide", title: "วิธีลบ", onchange: (e) => wifi.delWay.set(d.serial, e.target.value) },
        ...[["", "ลบแบบธรรมดา"], ["out", "ออก iLauncher ก่อนลบ แล้วกลับเข้าให้เอง"]].map(([v, t]) => el("option", { value: v, text: t, ...((v === "out") === !!wayOut() ? { selected: "" } : {}), ...(v && !i.kiosk ? { disabled: "" } : {}) }))) : null,
      el("button", { class: "go", text: "ลบรูปที่ส่งแล้ว", onclick: del("success") }), el("button", { text: "ล้างถังขยะ", onclick: del("trash") }),
      el("button", { class: "amber", text: "ลบ fail (ยังไม่ส่ง)", onclick: del("fail") }), el("button", { class: "red", text: "ลบทั้งหมด", onclick: del("all") })),
    hasIl ? grp("iLauncher", canShare() ? 3 : 2, i.kiosk ? "ใช้อยู่" : "ออกอยู่",
      code ? el("div", { class: "wfcode" }, el("span", { text: "🔑 รหัสวันนี้" }), el("b", { text: ilShow ? code : "●".repeat(Math.min(code.length, 8)) }),
        el("button", { text: ilShow ? "ซ่อน" : "แสดง", onclick: () => { ilShow = !ilShow; renderIl(); wifiDraw(true); } }), el("button", { text: "✎ เปลี่ยน", onclick: ilCodeSet }))
        : el("button", { class: "amber wide", text: "🔑 ใส่รหัส iLauncher วันนี้", onclick: ilCodeSet }),
      el("button", { text: "🚪 ออก", title: "ออก iLauncher · ใช้รหัสวันนี้", onclick: only(() => actions.ilOut()) }),
      el("button", { text: "↩ กลับเข้า", title: "กลับเข้า iLauncher", onclick: only(() => actions.ilBack()) }),
      canShare() ? el("button", { text: "👆 สอนวิธีออก", title: "ทำที่เครื่องเอง 1 ครั้ง เว็บดูแล้วจำ", onclick: only(() => ilTeachRun(true)) }) : null) : null,
    ilMaybe(d) && canShare() ? grp("iLauncher", 1, "ยังไม่รู้จัก", el("button", { text: "👆 สอนวิธีออก", title: `หน้าหลัก ${i.home} · ทำที่เครื่องเอง 1 ครั้ง เว็บดูแล้วจำ แล้วปุ่ม ออก / กลับเข้า จะขึ้นให้`, onclick: only(() => ilTeachRun(true)) })) : null,
    grp("ล็อกออกงาน", 3, locked ? "ล็อกอยู่" : "ไม่ล็อก", mode,
      el("button", { class: "blue", text: "🔒 ล็อก", onclick: () => wifiLockDo(mode.value, [d.serial]) }),
      el("button", { class: "lime", text: "🔓 ปลดล็อก", onclick: only(() => actions.lockRelease()) })),
    grp("ดูแลเครื่อง", 3, "",
      el("button", { text: "🗺 ดูตำแหน่ง", onclick: () => wifiLocate([d.serial]) }),
      monBtn(d.serial),
      find.mayFind() ? el("button", { text: find.finding(d.serial) ? "📶 กำลังหาอยู่" : "📶 เดินหา", title: "ให้เครื่องส่งสัญญาณบลูทูธ แล้วเดินหาด้วยมือถือ (ทดลอง)", onclick: () => find.openFind(d) }) : null,
      find.mayFind() ? el("button", { class: "bt1", text: find.btOn(d.serial) ? "ปิดบลูทูธ" : "🔵 เปิดบลูทูธ", title: "เปิดบลูทูธค้างไว้ เผื่อเครื่องหายแล้วเรียกเบอร์ได้ (ทดลอง)", onclick: only1(() => find.btSwitch(d)) }) : null,
      el("button", { text: "🔔 หาเครื่องนี้", onclick: () => signalDevice(d).catch((e) => wfSay("ส่งสัญญาณไม่ได้: " + (e.message || e), true)) }),
      el("button", { text: "🪫 เตือนแบต / ห้ามใช้", title: "แบตถึงกำหนดและไม่ได้ชาร์จ จอกะพริบ สั่น ขึ้นข้อความ และดับจอจนกว่าจะชาร์จได้ (ถ้าเปิดไว้) · เลือกได้ว่าเครื่องไหนใช้", onclick: () => battWarn([d.serial]).catch((e) => wfSay(e.message, true)) }),
      el("button", { text: "⬆ ลง Flash Kit", onclick: () => flashInstall([d]) }),
      el("button", { text: "✎ ตั้งชื่อ", onclick: () => nameDevice(d).then(() => wifiDraw(true)) }),
      el("button", { text: "🔄 นับไฟล์", onclick: () => refreshStorage(d).then(() => wifiDraw(true)).catch(() => {}) })),
    grp("จอ และปุ่มเปิด/ปิดเครื่อง", 2, r && r.awake ? "ค้างจออยู่" : "",
      el("button", { text: "💡 ค้างจอ", title: "จอไม่ดับตอนชาร์จ และ Wi-Fi ไม่หลับ", onclick: () => wifiAwake([d.serial], true) }),
      el("button", { text: "💤 ปล่อยจอ", title: "คืนค่าเดิม", onclick: () => wifiAwake([d.serial], false) }),
      el("button", { text: "🚨 เตือนกดพาวเวอร์", title: "กดปุ่มพาวเวอร์ค้างแล้วเสียงเตือนดังพร้อมพูดอังกฤษ (ทดลอง) · เลือกได้ว่าเครื่องไหนใช้", onclick: () => pwrAlarm([d.serial]).catch((e) => wfSay(e.message, true)) }),
      el("button", { text: "✅ เปิดเมนูคืน", title: "เครื่องที่เคยปิดเมนูปุ่มพาวเวอร์จากเว็บ: เปิดเมนูคืน", onclick: only(() => actions.pwrAllow()) }),
      el("button", { class: "wide", text: "🖼 ตั้งภาพหน้าจอ", title: "เลือกรูปจากคอม แล้วตั้งเป็นภาพหน้าจอเครื่องนี้ผ่าน Wi-Fi", onclick: () => wifiWall([d.serial]) }))));
}
/** the search box in the middle: what matches lights up, everything else steps back. Returns serial -> "hit" / "near", or null when nothing is typed */
function wfFindMark() {
  const q = $("wfFind").value.trim(), tiles = [...document.querySelectorAll("#wfList .wfdev:is(:not(.off),.gone)")], stage = $("wfStage"), note = $("wfFindN");
  stage.classList.toggle("finding", !!q); $("wfFindX").hidden = !q;
  const m = findNames(tiles.map((t) => { const d = devices.get(t.dataset.serial); return { s: t.dataset.serial, n: st.nameOf(t.dataset.serial) || (d && d.info.model) || "" }; }), q), il = q === IL_FIND;
  if (il) { m.clear(); for (const t of tiles) { const d = devices.get(t.dataset.serial), k = d ? ilNeed(d) : ""; if (k) m.set(t.dataset.serial, k === "in" ? "hit" : "near"); } }
  for (const t of document.querySelectorAll("#wfList .wfdev")) { t.classList.toggle("hit", m.get(t.dataset.serial) === "hit"); t.classList.toggle("near", m.get(t.dataset.serial) === "near"); }
  note.replaceChildren(); if (!q) return null;
  const n = (k) => [...m.values()].filter((v) => v === k).length;
  if (m.size) note.append(...[["hit", il ? "ต้องออกก่อนลบ" : "ตรง", n("hit")], ["near", il ? "ออกอยู่" : "ใกล้เคียง", n("near")]].filter((x) => x[2]).map(([c, t, v]) => el("span", { class: c, text: t + " " + v + " เครื่อง" })));
  else {
    // not connected now: say so instead of "not found" when the hub knows it
    const all = wifiAllRows().filter((x) => x.r), o = findNames(all.map((x) => ({ s: x.r.serial, n: x.name })), q), x = all.find((y) => o.get(y.r.serial) === "hit") || all.find((y) => o.has(y.r.serial));
    note.append(el("span", { class: "no", text: x ? x.name + " ตอนนี้ไม่ได้ต่อ" : "ไม่พบชื่อนี้" })); if (x) note.append(el("button", { text: "ดูในเครื่องทั้งหมด ›", onclick: () => wfGo(x.r.serial) }));
  }
  return m;
}
/** what moves between the box at the top and the cards: lightning to a device that came (back), and lines from the search box to what was found */
function wifiLines() {
  const svg = $("wfNet"), stage = $("wfStage"), wrap = $("wfWrap");
  if (!svg || !stage || !document.body.classList.contains("mode-wifi")) return;
  svg.replaceChildren(); const found = wfFindMark(), zaps = new Map();
  for (const r of document.querySelectorAll("#wfList .wfdev[data-serial]")) {
    const s = r.dataset.serial; cards.marks(r, s); if (r.classList.contains("off")) continue;
    const d = devices.get(s), z = wfzap.zapOf(s, !!d && d.via !== "wifi", r.getClientRects().length > 0, wifiLines);
    wfzap.zapMark(r, z); pwrlive.mark(r, s); if (z) zaps.set(r, s);
  }
  if (!stage.clientWidth) return;
  const sr = stage.getBoundingClientRect(), NS = "http://www.w3.org/2000/svg", off = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - sr.left, r: r.right - sr.left, t: r.top - sr.top, b: r.bottom - sr.top }; };
  const w = off(wrap), y = w.t - 5, inView = (c) => c.t > w.t - 8 && c.t < w.b - 12;
  if (found) {
    const box = off($("wfFindI"));
    for (const r of [...document.querySelectorAll("#wfList .wfdev.near, #wfList .wfdev.hit")].sort((a, b) => a.classList.contains("hit") - b.classList.contains("hit"))) {
      const c = off(r); if (!inView(c)) continue;
      const hit = r.classList.contains("hit"), p = document.createElementNS(NS, "path"), dp = round(wayTo(box, c, y, WF_GAP));
      p.setAttribute("d", dp); p.setAttribute("class", "fl find " + (hit ? "hit" : "near")); p.dataset.s = r.dataset.serial; svg.append(p);
      if (hit && !matchMedia("(prefers-reduced-motion:reduce)").matches) { const c2 = document.createElementNS(NS, "circle"), m = document.createElementNS(NS, "animateMotion"); c2.setAttribute("r", "4.5"); c2.setAttribute("fill", "#fff"); for (const [k, v] of [["dur", "1.2s"], ["repeatCount", "indefinite"], ["path", dp]]) m.setAttribute(k, v); c2.append(m); svg.append(c2); }
    }
    return;
  }
  const hub = off($("wfTarget"));
  for (const [r, s] of zaps) { const c = off(r); if (inView(c)) wfzap.zapLine(svg, s, wayTo(hub, c, y, WF_GAP)); }
}
window.addEventListener("resize", () => { if (document.body.classList.contains("mode-wifi")) wifiDraw(true); });
// run a normal job (delete, unlock) on the ticked Wi-Fi devices only: the job reads its devices at the moment it starts
// keep the screen on / Wi-Fi at full power, so a sleeping device does not lose its Wi-Fi link (the screen only stays on while charging)
async function wifiAwake(serials, on) {
  const ds = serials.map((s) => devices.get(s)).filter((d) => d && !d.closed);
  if (!ds.length) return wfSay("กด ☑ เลือก แล้วคลิกเครื่องที่ต้องการก่อน", true);
  for (const d of ds) {
    try {
      const r = registryRows().find((x) => x.serial === d.serial) || {};
      const prev = await adb.keepAwake(d, on, r.awakePrev);
      st.updateRegistry(d.serial, { awake: on, awakePrev: on ? prev : null });
      wfSay(label(d) + (on ? ": ค้างจอแล้ว (จอไม่ดับตอนชาร์จ · Wi-Fi ไม่หลับ) · กด ปล่อยจอ เพื่อคืนค่าเดิม" : ": ปล่อยจอแล้ว คืนค่าเดิมของเครื่อง"));
    } catch (e) { wfSay(label(d) + ": ตั้งค้างจอไม่สำเร็จ: " + (e.message || e), true); }
  }
}
function wifiLockDo(mode0, serials) {
  return wifiOnTicked(() => run("ล็อกออกงาน", async () => {
    const picked = targets();      // read before any await: wifiOnTicked puts the selection back right away
    await loadCloudDevs();
    const mode = mode0 === "disable" ? "disable" : "suspend", ts = picked.filter((d) => d.via !== "wifi" || cabled(d.serial));
    for (const d of picked) if (!ts.includes(d)) wfSay(label(d) + ": " + NO_CABLE, true);
    if (!ts.length) return false;
    const what = mode === "disable" ? "ล็อกปกติ: ปิดแอปที่เลือก และปิด Settings ทั้งหมด (ไอคอน Settings หายไป)\n⚠️ ถ้าเครื่องรีสตาร์ตจะค้างหน้าแฟลช ต้องเสียบสาย USB แล้วกด ปลดล็อก (หน้า USB)" : "พัก Settings: ปิดแอปที่เลือก และพัก Settings (ไอคอนเป็นสีเทา กดเข้าไม่ได้ เครื่องเปิดติดปกติ) · Android 9 ขึ้นไป";
    if (!(await confirmBox(`ล็อกออกงาน ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])} ผ่าน Wi-Fi?\n${what}\nไม่ได้ถอนแอป กด ปลดล็อก แล้วกลับมาเหมือนเดิม`))) return false;
    const fails = [];
    await Promise.all(ts.map(async (d) => { const f = await lockDevice(d, { mode, noKeyOk: true }); if (f.length) fails.push(label(d) + ": " + f.join(", ")); }));
    renderAll();
    if (fails.length) log("บางแอปปิดไม่ได้ (ระบบบริษัทหรือระบบเครื่องกันไว้): " + fails.join(" / "));
  }), serials);
}
function wifiOnTicked(fn, serials) {
  const ds = (serials || [...wifi.sel]).map((s) => devices.get(s)).filter((d) => d && !d.closed);
  if (!ds.length) { wfSay("กด ☑ เลือก แล้วคลิกเครื่องที่ต้องการก่อน", true); return; }
  const saved = [...group];
  group.clear(); ds.forEach((d) => group.add(d.serial));
  try { return fn(); } finally { group.clear(); saved.forEach((s) => group.add(s)); }
}
setInterval(() => { if (document.body.classList.contains("mode-wifi") && !document.hidden && !wifi.loading) wifiLoad(true); }, 6000);
// jobs change a device's status many times a second: redraw only when something on the page changed
setInterval(() => { if (document.body.classList.contains("mode-wifi") && !document.hidden) wifiDraw(); }, 500);

/** leaving the Wi-Fi page: close the Wi-Fi devices and stop adb on this computer, which gives the USB cable back to the page */
async function wifiRelease() {
  if (!wifi.up || wifi.direct) return;      // straight links do not hold the cable: nothing to let go
  const ds = wifiDevs();
  if (ds.some((d) => d.busy)) { log("ยังมีงานผ่าน Wi-Fi ทำอยู่ ยังไม่ปล่อยสาย USB · รอเสร็จแล้วสลับหน้าอีกครั้ง"); return; }
  ds.forEach((d) => { d.released = true; wifi.released.add(d.serial); });
  await Promise.all(ds.map((d) => d.close().catch(() => {})));
  await adb.stopServer();
  wifi.up = null; wifi.list = []; wfSig = "";
  log("ปล่อยสาย USB แล้ว (หยุด adb บนคอมนี้) · เสียบสายแล้วกดเชื่อมต่อได้เลย · กลับมาหน้า Wi-Fi เครื่อง Wi-Fi จะต่อให้เอง");
}
/** the menu: asks first when leaving would lose something */
async function goMode(m) {
  if (!(await trkMayLeave())) return;
  // only the bridge from before 2026-12-22 holds the USB cable; the new one stays connected on every page
  const n = m === "tools" && wifi.up && !wifi.direct ? wifiDevs().filter((d) => d.via === "wifi").length : 0;
  if (n && !(await confirmBox(`ไปหน้าเสียบสาย?\nคอมนี้ใช้ตัวกลางรุ่นเก่า เครื่องไร้สาย ${n} เครื่องจะหลุด เพื่อคืนสาย USB ให้หน้าเสียบสาย\n\nกลับมาหน้าไร้สาย เครื่องจะต่อให้เอง · โหลดตัวกลางรุ่นใหม่แล้วจะไม่หลุดอีก`))) return;
  setMode(m);
}
function setMode(m) {
  if ((m === "trk" || m === "wall") && auth.me.role === "local") m = "tools";
  if (m === "set" && auth.me.role !== "admin") m = "tools";
  const wasWifi = document.body.classList.contains("mode-wifi");
  document.body.classList.toggle("mode-trk", m === "trk");
  document.body.classList.toggle("mode-wifi", m === "wifi");
  document.body.classList.toggle("mode-wall", m === "wall");
  document.body.classList.toggle("mode-set", m === "set");
  $("setMsg").textContent = "";
  document.querySelectorAll("#modeSw button").forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
  try { history.replaceState(null, "", m === "trk" ? "#tracker" : m === "wifi" ? "#wifi" : m === "wall" ? "#status" : m === "set" ? "#settings" : location.pathname + location.search); } catch (e) {}
  const br = document.querySelector(".brand > div");
  if (br) br.firstChild.textContent = m === "trk" ? "IDATA TRACKER" : m === "wifi" ? "IDATA ไร้สาย" : m === "wall" ? "ศูนย์สถานะ" : m === "set" ? "ตั้งค่า" : "IDATA TOOLS";
  if (m === "trk") { trkPaneShow(trkPane); trkLoad(true); }
  if (m === "set") { mon.paneOpen(); renderUsers(); drawLiveSet(); drawAiSet(); if (st.load("bridgeSeen", false)) bridgeSync().catch(() => {}); }
  else if (m === "wall") wall.open(); else if (m !== "tools") mon.load();
  if (m === "wifi") { if (!wasWifi) wifi.auto = true; wifiLoad(true); }
  else if (m === "tools") wifiRelease();   // Wi-Fi stays connected while the Tracker is open; the cable comes back on the USB page
}
// live follow: a device being watched reports every 15 s (the app learns it at its next report), the page refreshes every 10 s
setInterval(() => {
  if (!document.body.classList.contains("mode-trk") || trkPane !== "map" || trkEdit || document.hidden || auth.me.role === "local" || !trkUi.serial) return;
  if (Date.now() - trkLiveAt > 60000) { trkLiveAt = Date.now(); auth.apiPost("/api/tracker/live", { serial: trkUi.serial }).catch(() => {}); }
  trkLoad(true);
}, 10000);
setInterval(() => {
  if (!document.body.classList.contains("mode-trk") || trkEdit || document.hidden || auth.me.role === "local") return;
  if (trkPane === "reg") loadCloudDevs().then(trkRegDraw).catch(() => {});
  else if (trkPane === "map" || trkPane === "list") trkLoad(true);
}, 60000);
/** "history" button of one device: only for devices the always-on bridge has seen */
function monBtn(serial) {
  return mon.monDevs().some((d) => d.s === serial) ? el("button", { class: "mini", text: "🕒 ประวัติ", title: "ดูว่าเครื่องนี้ไปไหนมา ชาร์จ / หลุดเมื่อไหร่", onclick: async (e) => { e.stopPropagation(); if (!(await trkMayLeave())) return; setMode("trk"); trkPaneShow("mon"); mon.pick(serial); } }) : null;
}
const openHist = async () => { if (!(await trkMayLeave())) return; setMode("trk"); trkPaneShow("mon"); };
function trkInit() {
  mon.initMonitor({ dropNotes: () => st.load("dropWhy", []), linked: (s) => { const d = devices.get(s); return !!d && !d.closed && !d.resting; }, el, auth, st, log, trkAp, trkZ, zoneName, trkMapNow, registryRows, trkSelect, confirmBox, appName, fmtTime, download, mapLoad: trkMapLoad, onData: () => { battFromMain(); wall.draw(); if (document.body.classList.contains("mode-trk") && trkList && !trkEdit && trkPane === "map") trkRender(); },
    openPane: openHist,
    ban: (p) => { st.saveBanned([...new Set([...st.banned(), p])]); loadBannedText(); } });
  wall.initWall({ el, files: (s) => filesOf.get(s) || (devices.get(s) && devices.get(s).info.storage) || null, data: mon.monData, err: mon.monErr, load: mon.load, nameOf: mon.nameOf, map: trkMapNow, zoneOf: (b) => { const m = b && trkAp(b); return m ? trkZ(m.ap.zone) : null; },
    apOf: (b) => { const m = trkAp(b); return m ? m.ap.name : ""; }, aps: () => [...trkApPos()].map(([a, [x, y]]) => ({ name: a.name, zone: a.zone, x, y, own: a.x != null })),
    wifi: wfGo, open: async (s) => { setMode("trk"); await trkLoad(true); trkSelect(s); } });
  document.querySelectorAll("#modeSw button").forEach((b) => b.addEventListener("click", () => goMode(b.dataset.mode)));
  document.querySelectorAll("#tSub button").forEach((b) => b.addEventListener("click", async () => { if (await trkMayLeave()) trkPaneShow(b.dataset.ts); }));
  let tm = 0;
  $("tQ").addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(() => trkSearch($("tQ").value), 250); });
  $("tQ").addEventListener("keydown", (e) => { if (e.key === "Enter") { clearTimeout(tm); trkSearch($("tQ").value); } });
  document.querySelectorAll("#tChips [data-o]").forEach((b) => b.addEventListener("click", () => {
    const o = b.dataset.o;
    if (o === "ap") return trkApOpen();
    if (o === "route") {
      if (!trkUi.serial) { $("tPanel").append(el("div", { class: "tnote", style: "color:var(--wn)", text: "ค้นหาเครื่องก่อน แล้วค่อยเปิดเส้นทาง" })); return; }
      trkUi.route = !trkUi.route; syncRouteChip(); return trkRender();
    }
    b.classList.toggle("on"); $("tMap").classList.toggle(o === "dots" ? "nodots" : "nonames", !b.classList.contains("on"));
  }));
  document.querySelectorAll("#tFilt button").forEach((b) => b.addEventListener("click", () => { trkUi.filt = b.dataset.f; trkRender(); }));
  wfside.initSide({ el, st, appName: (p) => appName(p) || p, devs: () => wifiDevs().map((d) => ({ s: d.serial, name: st.nameOf(d.serial) || d.info.model || "เครื่อง", i: d.info })),
    mon: (s) => { const M = mon.monData(); return M && !M.silent ? M.devs.find((x) => x.s === s) : null; }, cfg: () => (mon.monData() || {}).cfg || {},
    picked: (s) => (wifi.selMode ? (wifi.sel.has(s) ? "sel" : "") : wifi.pop === s ? "sel" : ""), pick: (s) => { if (wifi.view !== "live") wifiView("live"); wfTileClick(s); } });
  if ($("wfFind")) {
    $("wfCodeShow").addEventListener("click", () => { ilShow = !ilShow; renderIl(); if (wifi.pop) wifiDraw(true); });
    let sc = 0; $("wfWrap").addEventListener("scroll", () => { cancelAnimationFrame(sc); sc = requestAnimationFrame(wifiLines); });
    cards.initDrag($("wfList"), $("wfDetail"), { can: (s) => !wifi.selMode && wfNodes.has(s), open: (s) => { wifi.pop = s; wifiDraw(true); }, close: () => { wifi.pop = ""; wifiDraw(true); } });
    document.addEventListener("keydown", (e) => {
      const b = $("wfDetail"); if (e.key !== "Escape" || !wifi.pop || b.hidden || e.target === $("wfFind") || e.target.closest("#wfRank")) return;
      const r = b.getBoundingClientRect(), top = document.elementFromPoint(Math.min(innerWidth - 2, r.left + r.width / 2), Math.min(innerHeight - 2, r.top + r.height / 2)); if (b.contains(top)) { wifi.pop = ""; wifiDraw(true); }      // a box lying over the card is closed first, by its own
    }, true);
    $("wfIl").addEventListener("click", () => { $("wfFind").value = $("wfFind").value.trim() === IL_FIND ? "" : IL_FIND; if (wifi.view !== "live") wifiView("live"); wifiLines(); });
    $("wfFind").addEventListener("input", wifiLines); $("wfFindX").addEventListener("click", () => { $("wfFind").value = ""; wifiLines(); $("wfFind").focus(); });
    $("wfFind").addEventListener("keydown", (e) => {
      if (e.key === "Escape") { $("wfFind").value = ""; wifiLines(); }
      if (e.key === "Enter") { const t = document.querySelector("#wfList .wfdev.hit") || document.querySelector("#wfList .wfdev.near"); if (t) t.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    });
  }
  if ($("wfQ")) $("wfQ").addEventListener("input", () => { wifi.q = $("wfQ").value; wifiAllDraw(); });
  $("tListQ").addEventListener("input", () => { trkUi.listQ = $("tListQ").value; trkRender(); });
  if ($("tRegQ")) $("tRegQ").addEventListener("input", () => { trkUi.listQ = $("tRegQ").value; trkRegDraw(); });
  $("apQ").addEventListener("input", apSearch);
  $("apClear").addEventListener("click", () => { $("apQ").value = ""; apSearch(); $("apQ").focus(); });
  $("apX").addEventListener("click", () => $("apOv").classList.remove("show"));
  $("apOv").addEventListener("click", (e) => { if (e.target === $("apOv")) $("apOv").classList.remove("show"); });
  document.querySelectorAll("#apChips button").forEach((b) => b.addEventListener("click", () => { b.classList.toggle("on"); $("apOv").classList.toggle("no" + b.dataset.a, !b.classList.contains("on")); }));
  if (location.hash === "#tracker") setMode("trk");
  if (location.hash === "#wifi") setMode("wifi");
  if (location.hash === "#status") setMode("wall");
  if (location.hash === "#settings") setMode("set");
  $("setZone").addEventListener("click", () => { setMode("trk"); trkPaneShow("edit"); });
}

/** the power menu back on, where this site once switched it off (cable page and Wi-Fi page) */
const powerMenuRun = () => run("เปิดเมนูปุ่มพาวเวอร์คืน", async () => {
  const ts = targets().filter(Boolean), fails = [];
  if (!ts.length) return false;
  await Promise.all(ts.map(async (d) => {
    try {
      const r = await powerMenuBack(d);
      if (r === "fail") throw new Error("เครื่องไม่รับค่า");
      if (r === "none") { log(label(d) + ": เครื่องนี้ไม่เคยถูกปิดเมนูจากเว็บ ไม่ได้แก้อะไร"); return; }
      log(label(d) + ": เปิดเมนูปุ่มพาวเวอร์คืนแล้ว");
      setStatus(d, { title: "เปิดเมนูคืนแล้ว", big: "คืนแล้ว", done: true });
    } catch (e) { fails.push(label(d) + ": " + e.message); setStatus(d, { title: "ไม่สำเร็จ", err: true, done: true }); }
  }));
  if (fails.length) throw new Error(fails.join("\n"));
});

/** Alarm on a held power button (try-out, src/pwralarm.js): the box where the devices are ticked. -> { op: "on" | "off" | "try", secs, serials } or null */
function pwrBox(ticked) {
  return oneDialog(() => new Promise((resolve) => {
    const ds = all().sort((a, b) => label(a).localeCompare(label(b), "th", { numeric: true })), count = el("b", {});
    const secs = el("select", { id: "pwrSecs" }, ...pwra.SECS.map((n) => el("option", { value: String(n), text: n + " วินาที" })));
    secs.value = String(st.load("pwrSecs", pwra.DEF)); if (!secs.value) secs.value = String(pwra.DEF);
    const quick = el("div", { class: "battnote", id: "pwrQuick", style: "color:#ffcf5a", text: "⚠️ ต่ำกว่า 0.5 วิ: กดเปิด/ปิดจอตามปกติก็อาจดังและถูกจดลงประวัติ" }), warn = () => (quick.hidden = +secs.value >= pwra.QUICK); secs.addEventListener("change", warn); warn();
    const vol = el("select", { id: "pwrVol" }, ...pwra.VOLS.map(([n, t]) => el("option", { value: String(n), text: t }))); vol.value = String(st.load("pwrVol", 100)); if (!vol.value) vol.value = "100";
    const rows = ds.map((d) => {
      const c = el("input", { type: "checkbox", "data-s": d.serial }), s = el("small", { text: "กำลังอ่าน ..." });
      c.checked = ticked.includes(d.serial); c.addEventListener("change", paint);
      Promise.race([pwra.state(d).catch(() => null), sleep(8000).then(() => null)]).then((x) => { s.textContent = pwra.stateText(x); });
      return { d, c, row: el("label", {}, c, el("span", {}, label(d) + (d.info.model && st.nameOf(d.serial) ? " · " + d.info.model : ""), s)) };
    });
    const allBox = el("input", { type: "checkbox", id: "pwrAll" });
    allBox.addEventListener("change", () => { rows.forEach((r) => (r.c.checked = allBox.checked)); paint(); });
    const end = (v) => { $("dlg").hidden = true; $("dlgOk").hidden = false; $("dlgList").replaceChildren(); $("dlgErr").textContent = ""; $("dlgNo").onclick = null; resolve(v); };
    const go = (op) => () => {
      const serials = rows.filter((r) => r.c.checked).map((r) => r.d.serial);
      if (!serials.length) { $("dlgErr").textContent = "ติ๊กเครื่องที่ต้องการก่อน"; return; }
      if (op === "on") { st.save("pwrSecs", +secs.value); st.save("pwrVol", +vol.value); }
      end({ op, secs: +secs.value, vol: +vol.value, serials });
    };
    function paint() { const n = rows.filter((r) => r.c.checked).length; count.textContent = `เลือก ${n} จาก ${rows.length} เครื่อง`; allBox.checked = n === rows.length; $("dlgErr").textContent = ""; }
    $("dlgText").textContent = "🚨 เสียงเตือนเมื่อกดปุ่มพาวเวอร์ค้าง (ทดลอง)";
    $("dlgInput").hidden = true; $("dlgCheckRow").hidden = true; $("dlgOk").hidden = true;
    $("dlgList").replaceChildren(el("div", { class: "battbox" },
      el("div", { class: "battlv pwrlv" }, el("label", {}, "ดังเมื่อกดค้าง", secs), el("label", {}, "ความดัง", vol)), quick,
      el("div", { class: "mut battnote", text: "ไซเรน + เสียงพูดอังกฤษ 3 รอบ ข้อความ และสั่น · หยุดได้ด้วยปุ่มลดเสียงที่เครื่อง หรือที่การ์ดในหน้าไร้สาย · ทุกครั้งจดลงประวัติเครื่อง" }),
      el("label", { class: "battall" }, allBox, el("span", {}, "เลือกทุกเครื่อง"), count),
      el("div", { class: "battrows" }, ...rows.map((r) => r.row)),
      el("div", { class: "battgo" }, el("button", { class: "blue", id: "pwrOn", text: "🚨 เปิดใช้", onclick: go("on") }), el("button", { id: "pwrOff", text: "หยุด", title: "เลิกเฝ้าปุ่มในเครื่องที่ติ๊ก (ประวัติการกดยังอยู่)", onclick: go("off") }), el("button", { id: "pwrTry", text: "🔊 ลองเสียง", title: "ให้เครื่องที่ติ๊กดังทันที 1 รอบ", onclick: go("try") })),
      el("div", { class: "mut battnote", text: "แค่เตือน ห้ามเครื่องดับไม่ได้ · เครื่องดับ รีสตาร์ต หรือกด ＋ เพิ่มเครื่อง (ไร้สาย) แล้วต้องเปิดใหม่" })));
    paint(); $("dlg").hidden = false; $("dlgNo").onclick = () => end(null);
  }));
}
const PWR_JOB = { on: "เปิดเสียงเตือนปุ่มพาวเวอร์", off: "หยุดเสียงเตือนปุ่มพาวเวอร์", try: "ลองเสียงเตือนปุ่มพาวเวอร์" };
async function pwrAlarm(ticked) {
  if (!all().length) throw new Error("NOT_CONNECTED");
  const a = await pwrBox(ticked);
  if (!a) return;
  const wf = document.body.classList.contains("mode-wifi");
  await wifiOnTicked(() => run(PWR_JOB[a.op], async () => {
    const ts = targets(), fails = [];
    await Promise.all(ts.map(async (d) => {
      try {
        let say = a.op === "on" ? `กดค้าง ${a.secs} วิ เสียง${pwra.VOLS.find((v) => v[0] === a.vol)[1]}` : "หยุดแล้ว";
        if (a.op === "on") await pwra.start(d, a.secs, a.vol); else if (a.op === "off") await pwra.stop(d);
        else { const x = await pwra.tryNow(d, a.vol); say = `${x.sound === "voice" ? "ส่งเสียงพูดแล้ว" : x.sound ? "ส่งเสียงปี๊บแล้ว (เสียงพูดใช้ไม่ได้)" : "รุ่นนี้ส่งเสียงไม่ได้"} · ${x.text ? "สั่งขึ้นข้อความแล้ว" : "รุ่นนี้ขึ้นข้อความไม่ได้"}`; }
        if (a.op !== "try") pwrlive.follow(d);
        log(`${label(d)}: ${PWR_JOB[a.op]} · ${say}`);
        setStatus(d, { title: PWR_JOB[a.op], big: "🚨", done: true });
      } catch (e) { fails.push(label(d) + ": " + e.message); setStatus(d, { title: "ไม่สำเร็จ", err: true, done: true }); }
    }));
    if (wf) wfShow(`${PWR_JOB[a.op]} ${ts.length - fails.length} เครื่อง` + (fails.length ? ` · ไม่สำเร็จ ${fails.length} เครื่อง: ` + fails.join(" / ") : ""), !!fails.length);
    if (fails.length) throw new Error(fails.join("\n"));
  }), a.serials);
}

/**
 * Low-battery warning on the device: the box where the owner ticks which devices get it (cable and Wi-Fi together), each with what it does now.
 * -> { op: "on" | "off" | "try", level, serials } or null
 */
function battBox(ticked) { return oneDialog(() => battNow(ticked)); }
function battNow(ticked) {
  return new Promise((resolve) => {
    const ds = all().sort((a, b) => label(a).localeCompare(label(b), "th", { numeric: true }));
    const count = el("b", {}), lvl = el("input", { type: "number", id: "battLevel", min: String(batt.LEVEL.min), max: String(batt.LEVEL.max), value: String(st.load("battLevel", batt.LEVEL.def)) });
    const cut = el("input", { type: "number", id: "battCut", min: String(batt.BLOCK.min), max: String(batt.LEVEL.max - 1), value: String(st.load("battCut", batt.BLOCK.def)) }), cutOn = el("input", { type: "checkbox", id: "battCutOn" }), loud = el("input", { type: "checkbox", id: "battLoud" });
    loud.checked = st.load("battLoud", true); loud.addEventListener("change", () => st.save("battLoud", loud.checked));
    cutOn.addEventListener("change", paint);
    const rows = ds.map((d) => {
      const c = el("input", { type: "checkbox", "data-s": d.serial }), s = el("small", { text: "กำลังอ่าน ..." }), b = d.info.battery && d.info.battery.level;
      c.checked = ticked.includes(d.serial); c.addEventListener("change", paint);
      Promise.race([batt.state(d).catch(() => null), sleep(8000).then(() => null)]).then((x) => { s.textContent = batt.stateText(x); });
      return { d, c, row: el("label", {}, c, el("span", {}, label(d) + (d.info.model && st.nameOf(d.serial) ? " · " + d.info.model : ""), s), el("em", { text: b != null && b !== "" ? "🔋 " + b + "%" : "" })) };
    });
    const allBox = el("input", { type: "checkbox", id: "battAll" });
    allBox.addEventListener("change", () => { rows.forEach((r) => (r.c.checked = allBox.checked)); paint(); });
    const end = (v) => { $("dlg").hidden = true; $("dlgOk").hidden = false; $("dlgList").replaceChildren(); $("dlgErr").textContent = ""; $("dlgNo").onclick = null; resolve(v); };
    const go = (op) => () => {
      const serials = rows.filter((r) => r.c.checked).map((r) => r.d.serial), level = batt.cleanLevel(lvl.value), block = cutOn.checked ? batt.cleanBlock(cut.value, level) : 0;
      if (!serials.length) { $("dlgErr").textContent = "ติ๊กเครื่องที่ต้องการก่อน"; return; }
      if (op === "on" && !level) { $("dlgErr").textContent = `ใส่ตัวเลข ${batt.LEVEL.min} ถึง ${batt.LEVEL.max}`; lvl.focus(); return; }
      if (op === "on" && cutOn.checked && !block) { $("dlgErr").textContent = `ห้ามใช้ต้องเป็นตัวเลข ${batt.BLOCK.min} ถึง ${level - 1} (ต่ำกว่าที่เตือน)`; cut.focus(); return; }
      if (op === "on") { st.save("battLevel", level); if (block) st.save("battCut", block); }
      end({ op, level, block, sound: loud.checked, serials });
    };
    function paint() { const n = rows.filter((r) => r.c.checked).length; count.textContent = `เลือก ${n} จาก ${rows.length} เครื่อง`; allBox.checked = n === rows.length; cut.disabled = !cutOn.checked; $("dlgErr").textContent = ""; }
    $("dlgText").textContent = "🪫 แบตต่ำ: เตือน / ห้ามใช้งาน";
    $("dlgInput").hidden = true; $("dlgCheckRow").hidden = true; $("dlgOk").hidden = true;
    $("dlgList").replaceChildren(el("div", { class: "battbox" },
      el("div", { class: "battlv" }, "เตือนเมื่อแบตเหลือ", lvl, "%"),
      el("div", { class: "battlv battcut" }, el("label", {}, loud, "🔊 มีเสียงเตือน + เสียงพูดอังกฤษ")),
      el("div", { class: "battlv battcut" }, el("label", {}, cutOn, "⛔ ห้ามใช้เมื่อเหลือ"), cut, "%"),
      el("div", { class: "mut battnote", text: "เตือน = จอกะพริบ สั่น ขึ้นข้อความ · ห้ามใช้ = เตือนก่อน 1 นาที แล้วจอดับทุกครั้งที่เปิด จนกว่าจะเสียบชาร์จ (งานและแอปไม่ถูกปิด)" }),
      el("label", { class: "battall" }, allBox, el("span", {}, "เลือกทุกเครื่อง"), count),
      el("div", { class: "battrows" }, ...rows.map((r) => r.row)),
      el("div", { class: "battgo" }, el("button", { class: "blue", id: "battOn", text: "🪫 เปิดใช้", onclick: go("on") }), el("button", { id: "battOff", text: "หยุดทั้งหมด", title: "หยุดทั้งเตือนและห้ามใช้ในเครื่องที่ติ๊ก", onclick: go("off") }), el("button", { id: "battFree", text: `🔓 ปลด ${batt.FREE_MIN} นาที`, title: "ให้ใช้ต่อได้ชั่วคราวทั้งที่แบตต่ำ", onclick: go("free") }), el("button", { id: "battTry", text: "🔔 ลองเตือน", title: "ให้จอกะพริบ สั่น และขึ้นข้อความทันที", onclick: go("try") }), el("button", { id: "battTryCut", text: "⛔ ลองห้ามใช้", title: `จอดับทุกครั้งที่กดเปิด ครบ ${batt.TRY_S} วินาทีแล้วใช้ได้ปกติเอง`, onclick: go("tryCut") })),
      el("div", { class: "mut battnote", text: "เครื่องที่ไม่ได้ติ๊กจะไม่ถูกเปลี่ยน · รีสตาร์ตเครื่องแล้วต้องเปิดใหม่" })));
    paint(); $("dlg").hidden = false; $("dlgNo").onclick = () => end(null);
  });
}
const BATT_JOB = { on: "เปิดเตือนแบต", off: "หยุดเตือนแบต", try: "ลองเตือนแบต", tryCut: "ลองห้ามใช้", free: "ปลดชั่วคราว" };
async function battWarn(ticked) {
  if (!all().length) throw new Error("NOT_CONNECTED");
  const a = await battBox(ticked);
  if (!a) return;
  const wf = document.body.classList.contains("mode-wifi");
  await wifiOnTicked(() => run(BATT_JOB[a.op], async () => {
    const ts = targets(), fails = [];
    await Promise.all(ts.map(async (d) => {
      try {
        let say = a.op === "on" ? `เตือนที่ ${a.level}% · ${a.sound ? "มีเสียง" : "ไม่มีเสียง"} · ` + (a.block ? `ห้ามใช้ที่ ${a.block}%` : "ไม่ห้ามใช้") : a.op === "free" ? `ใช้ต่อได้ ${batt.FREE_MIN} นาที` : "หยุดแล้ว";
        if (a.op === "on") await batt.start(d, a.level, a.block, { sound: a.sound }); else if (a.op === "off") await batt.stop(d); else if (a.op === "free") await batt.free(d);
        else if (a.op === "tryCut") { const n = await batt.tryBlock(d); if (!n) throw new Error("จอไม่ยอมดับตามคำสั่ง"); say = `ดับจอไป ${n} ครั้ง · ใช้ได้ปกติแล้ว`; }
        else { const x = await batt.tryNow(d, a.sound); say = `จอกะพริบ 5 ครั้ง · ${x.text ? "สั่งขึ้นข้อความทับหน้าจอแล้ว" : x.note ? "ข้อความอยู่ในแถบแจ้งเตือนเท่านั้น" : "รุ่นนี้ขึ้นข้อความไม่ได้"} · ${!a.sound ? "ไม่ได้เปิดเสียง" : x.sound === "voice" ? "ส่งเสียงพูดแล้ว" : x.sound ? "ส่งเสียงปี๊บแล้ว (เสียงพูดใช้ไม่ได้)" : "รุ่นนี้ส่งเสียงไม่ได้"} · ${x.buzz ? "สั่งสั่นแล้ว" : "รุ่นนี้สั่งสั่นไม่ได้"}`; }
        log(`${label(d)}: ${BATT_JOB[a.op]} · ${say}`);
        setStatus(d, { title: BATT_JOB[a.op], big: "🪫", done: true });
      } catch (e) { fails.push(label(d) + ": " + e.message); setStatus(d, { title: "ไม่สำเร็จ", err: true, done: true }); }
    }));
    if (wf) wfShow(`${BATT_JOB[a.op]} ${ts.length - fails.length} เครื่อง` + (fails.length ? ` · ไม่สำเร็จ ${fails.length} เครื่อง: ` + fails.join(" / ") : ""), !!fails.length);
    if (fails.length) throw new Error(fails.join("\n"));
  }), a.serials);
}

const actions = {
  battWarn: () => battWarn(groupDevs().length ? groupDevs().map((d) => d.serial) : selected ? [selected] : []).catch((e) => showHelp(codeOf(e), e.message)),
  wifiBatt: () => battWarn([...wifi.sel]).catch(() => wfSay("ยังไม่มีเครื่องต่ออยู่", true)),
  pwrAlarm: () => pwrAlarm(groupDevs().length ? groupDevs().map((d) => d.serial) : selected ? [selected] : []).catch((e) => showHelp(codeOf(e), e.message)),
  wifiPwrAlarm: () => pwrAlarm([...wifi.sel]).catch(() => wfSay("ยังไม่มีเครื่องต่ออยู่", true)),
  pwrAllow: () => powerMenuRun(),
  // copy every device + MAC as text, to paste into a message to Flash IT
  trkRegCopy: () => {
    const rows = registryRows();
    if (!rows.length) { log("ยังไม่มีเครื่องในทะเบียน"); return; }
    const txt = "เครื่อง iData BPL HUB (ขอให้ IT ช่วยหาจาก MAC Wi-Fi ในระบบ):\n" + rows.map((r, i) => (i + 1) + ". " + trkRegLine(r)).join("\n");
    navigator.clipboard.writeText(txt).then(() => log(`คัดลอก ${rows.length} เครื่องแล้ว วางในแชต/เมลถึง IT ได้เลย`)).catch(() => log("คัดลอกไม่ได้"));
  },
  trkRegCsv: () => {
    const rows = registryRows();
    download(st.toCsv([["ชื่อ", "รหัสเครื่อง", "รุ่น", "MAC จริง", "MAC ที่ใช้ต่อ Wi-Fi", "อ่าน MAC เมื่อ", "เห็นล่าสุด", "ต่อล่าสุดโดย"],
      ...rows.map((x) => [st.nameOf(x.serial) || x.name || "", x.serial, x.model || "", x.wifiMac || "", x.wifiMacUsed || "", x.macSeenAt ? isoTime(x.macSeenAt) : "", x.lastSeen ? isoTime(x.lastSeen) : "", x.lastUser || ""])]), `idata-mac-${stamp()}.csv`, "text/csv");
  },
  ilCodeSet: () => ilCodeSet(),
  ilSetSave: () => ilSetSave(),
  ilSetPaste: async () => {
    const add = ilpw.parseIlPw($("setIlText").value), n = Object.keys(add).length;
    if (!n) { $("setIlMsg").textContent = "⚠️ ไม่เจอรหัสในข้อความ · ต้องมีบรรทัดแบบ \"วันที่ 16: ……\""; return; }
    await ilPull(); st.save("ilPw", ilpw.mergeIlPw(st.load("ilPw", {}), add)); $("setIlText").value = ""; renderIl(); log(`บันทึกรหัส iLauncher ${n} วันแล้ว`);
    $("setIlMsg").textContent = `บันทึกแล้ว ${n} วัน ✓ ทุกคอมใช้ได้เลย`;
  },
  ilPwSave: async () => {
    const add = ilpw.parseIlPw($("ilPwText").value);
    const n = Object.keys(add).length;
    if (!n) { showHelp("UNKNOWN", "ไม่เจอรหัสในข้อความ · ก๊อปทั้งก้อนจากหน้า IT Support เช่น \"วันที่ 16: 123456\" ทีละบรรทัด"); return; }
    await ilPull(); st.save("ilPw", ilpw.mergeIlPw(st.load("ilPw", {}), add));
    $("ilPwText").value = "";
    log(`บันทึกรหัส iLauncher ${n} วันแล้ว`);
    renderIl();
  },
  ilPwClear: async () => {
    if (!(await confirmBox("ล้างรหัส iLauncher ที่บันทึกไว้ทั้งหมด?"))) return;
    st.save("ilPw", {}); renderIl(); log("ล้างรหัส iLauncher แล้ว");
  },
  ilAdvanced: () => ilGo(),
  ilTeach: () => ilTeachRun(),
  ilOut: () => ilGo(true),
  ilBack: () => ilBack(),
  // connecting a new device never locks or marks the devices already on the stage
  wifiViewLive: () => wifiView("live"),
  wifiViewAll: () => wifiView("all"),
  wifiHist: () => openHist(),
  wifiSelMode: () => { wifi.selMode = !wifi.selMode; if (wifi.selMode) wifi.pop = ""; wifiDraw(true); if (wifi.view === "all") wifiAllDraw(); },
  wifiOrder: () => { wifi.order = wifi.order === "name" ? "zone" : "name"; localStorage.setItem("wfOrder", wifi.order); wifiDraw(true); },
  wifiDens: () => { wifi.dens = wifi.dens === "big" ? "auto" : "big"; wifiDraw(true); },
  wifiAll: () => { wifi.selMode = true; wifiDevs().forEach((d) => wifi.sel.add(d.serial)); wifiDraw(true); if (wifi.view === "all") wifiAllDraw(); },
  wifiNone: () => { wifi.sel.clear(); wifiDraw(true); if (wifi.view === "all") wifiAllDraw(); },
  wifiAdd2: () => wifiAddMode(!wifi.add.on),
  wifiPc: () => mon.secondPc(),
  wifiMain: () => { goMode("set"); const go = (n) => { const b = $("monPc"); if (b) { $("monSetup").scrollIntoView({ block: "start" }); b.focus(); } else if (n) setTimeout(() => go(n - 1), 300); }; go(10); },
  logSave: async () => { download("\ufeff" + await logFile(), `idata-log-${stamp()}.txt`, "text/plain"); log("บันทึกไฟล์ Log แล้ว · อยู่ในโฟลเดอร์ดาวน์โหลด ส่งให้ Claude ได้เลย"); },
  wifiSetup: () => { wifi.setupOpen = !wifi.setupOpen; wifiDraw(true); },
  wifiDelTrash: () => wifiOnTicked(() => actions.trash($("wfOutWay").value)),
  wifiPwrAllow: () => wifiOnTicked(() => actions.pwrAllow()),
  wifiWall: () => wifiWall(),
  wifiFlash: () => {
    const ds = [...wifi.sel].map((s) => devices.get(s)).filter((d) => d && !d.closed);
    return ds.length ? flashInstall(ds) : wfSay("กด ☑ เลือก แล้วคลิกเครื่องที่ต้องการก่อน", true);
  },
  wifiRefreshNums: async () => { const ds = wifiDevs().filter((d) => wifi.sel.has(d.serial)); for (const d of (ds.length ? ds : wifiDevs())) await refreshStorage(d).catch(() => {}); wifiDraw(true); },
  wifiRefresh: () => { cloudAt = 0; wifi.tried.clear(); wifi.fails.clear(); wifi.why.clear(); wifiLoad(true); },
  wifiDelAll: () => wifiOnTicked(() => actions.all($("wfOutWay").value)),
  wifiDelSuccess: () => wifiOnTicked(() => actions.success($("wfOutWay").value)),
  wifiWhere: () => wifiLocate(wifi.sel.size ? [...wifi.sel] : wifiDevs().map((d) => d.serial)),
  // lock from the Wi-Fi page: the owner picks how Settings is handled (pause it, or switch it off completely) and accepts that
  // a device left switched off must be unlocked with the cable (or over Wi-Fi if it still answers)
  wifiAwakeOn: () => wifiAwake([...wifi.sel], true),
  wifiAwakeOff: () => wifiAwake([...wifi.sel], false),
  wifiLock: () => wifiLockDo(($("wfLockMode") || {}).value),
  wifiUnlock: () => wifiOnTicked(() => actions.lockRelease()),
  wifiPair: async () => {
    const a = $("wfAddr").value.trim(), c = $("wfCode").value.trim();
    if (!/^[\d.]+:\d{2,5}$/.test(a) || !/^\d{6}$/.test(c)) return wfSay("กรอก IP:พอร์ตจับคู่ (เช่น 10.21.120.45:38211) และรหัส 6 หลักให้ครบ", true);
    wfSay("กำลังจับคู่ " + a + " ...");
    try { await adb.pairWifi(a, c); wfSay("จับคู่สำเร็จ · กำลังหาเครื่อง ถ้าไม่ขึ้นใน 10 วินาที ใส่ IP:พอร์ตหลัก (หน้า Wireless debugging) ในช่องล่างแล้วกด ต่อ"); $("wfCode").value = ""; setTimeout(() => wifiLoad(true), 1500); setTimeout(() => wifiLoad(true), 5000); }
    catch (e) { wfSay("จับคู่ไม่สำเร็จ: " + (e.message || e) + " · เช็กรหัสและพอร์ต (พอร์ตจับคู่เปลี่ยนทุกครั้งที่เปิดหน้าจับคู่)", true); }
  },
  wifiConnect: async () => {
    const a = $("wfConn").value.trim();
    if (!/^[\d.]+:\d{2,5}$/.test(a)) return wfSay("กรอก IP:พอร์ต ให้ถูก เช่น 10.21.120.45:37615", true);
    wfSay("กำลังต่อ " + a + " ...");
    try { await adb.connectWifi(a); wfSay("สั่งต่อ " + a + " แล้ว · รอเครื่องขึ้นในรายการ"); setTimeout(() => wifiLoad(true), 800); }
    catch (e) { wfSay("ต่อไม่สำเร็จ: " + (e.message || e), true); }
  },
  connect: () => run("เชื่อมต่อเครื่องใหม่", connectNew, null, { free: true }),
  knownAll: () => { $("knownAll").hidden = true; return autoConnect(true); },
  cancelAuth: () => { [...pending].forEach((s) => adb.cancelWait(s)); },
  refresh: () => run("อัปเดตตัวเลข", async () => { for (const d of targets()) await refreshStorage(d); }),

  success: (out) => delRun("success", out),
  trash: (out) => delRun("trash", out),
  all: (out) => delRun("all", out),
  fail: (out) => delRun("fail", out),
  backupFail: () => run("สำรองรูป fail", async () => {
    const ts = targets();
    log("เลือกโฟลเดอร์ในคอมที่จะเก็บรูป fail แล้วกด อนุญาต");
    const root = await pickBackupFolder();
    if (!root) { log("ยกเลิกการสำรอง"); return false; }
    for (const d of ts) {
      const n = await backupFail(d, root);
      if (n > 0 && (await confirmBox(`สำรองรูป fail ${n.toLocaleString()} ไฟล์ ลงคอมเรียบร้อย\nต้องการลบรูป fail ออกจาก ${label(d)} เลยไหม?`))) await cleanup(d, ["fail"]);
    }
  }, "NO_FS"),
  cache: () => run("ล้างแคชแอป", async () => {
    const ts = targets();   // read before the first wait: a queued job keeps the devices it was asked for
    if (!(await auth.guard("delete", "ล้างแคชแอป · " + ts.map(label).join(", ")))) return false;
    for (const d of ts) {
      const b = (await df(d)).used;
      const r = await d.sh("pm trim-caches 999G");
      if (r.code) throw new Error((r.err || r.out).trim());
      const freed = Math.max(0, b - (await df(d)).used);
      st.addHistory({ serial: d.serial, model: d.info.model, action: "ล้างแคชแอป", how: "กดเอง", files: 0, freedKb: freed });
      log(`${label(d)}: ล้างแคช ได้พื้นที่คืน ${human(freed)}`);
      await refreshStorage(d);
    }
    renderHistory(); renderToday();
  }),
  bigFiles: () => run("หาไฟล์ใหญ่", () => bigFiles(cur())),
  lockApply: () => run("ล็อกออกงาน", async () => {
    const ts = targets();
    const cfg = lockCfg();
    const sm = settingsMode(cfg);
    const warnSettings = sm === "disable" ? "\n\n⚠️ ปิด Settings ทั้งหมด: เครื่องดับหรือรีสตาร์ตแล้วจะค้างหน้าเปิดเครื่อง จนกว่าจะเสียบเว็บกดปลดล็อก (เครื่องที่ยังไม่อนุญาตกุญแจฮับจะไม่ปิด Settings ให้ · เครื่องที่มี iLauncher ต้องปิด Disable USB Debugging ใน iLauncher ก่อน ไม่งั้นอาจค้างจนต้องรีเซ็ต)"
      : sm === "suspend" ? "\n\nพัก Settings: ไอคอนเป็นสีเทา กดแล้วเข้าไม่ได้ เปิดเครื่องได้ปกติ (เครื่องที่ยังไม่อนุญาตกุญแจฮับจะไม่พักให้)" : "";
    if (!(await confirmBox(`ล็อกโหมดออกงาน ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}?\nปิดทุกแอปที่ติ๊กไว้ เหลือ Flash Kit, แอปสแกน และแอปที่เลือกไว้\nไม่ได้ถอนแอป กด ปลดล็อก แล้วกลับมาเหมือนเดิม${warnSettings}`))) return false;
    const fails = [];
    await Promise.all(ts.map(async (d) => { const f = await lockDevice(d); if (f.length) fails.push(label(d) + ": " + f.join(", ")); }));
    renderAll();
    if (fails.length) log("บางแอปปิดไม่ได้ (ระบบบริษัทหรือระบบเครื่องกันไว้): " + fails.join(" / "));
  }),
  setupAll: () => setupAll(),
  quickSetup: () => quickSetup("quick"),
  clearSetup: () => quickSetup("clear"),
  quickManage: () => quickSetup("manage"),
  googleSetup: () => googleSetup(),
  // Opens Android's "add Google account" screen on every selected device; the sign-in itself is done on the device
  // (or typed with "พิมพ์ข้อความเข้าเครื่อง"). With the account on the device, a reset from the buttons asks for it (FRP).
  addGoogle: () => run("เปิดหน้าเพิ่มบัญชี Google", async () => {
    const ts = targets();
    if (!(await kioskOk(ts, "การเปิดหน้าเพิ่มบัญชี"))) return false;
    const locked = ts.filter((d) => (d.info.locked || []).length || d.info.settingsLocked);
    if (locked.length && !(await confirmBox(`${locked.map(label).join(", ")} ล็อกออกงานอยู่ หน้าเพิ่มบัญชีอาจเปิดไม่ได้\nแนะนำ: กด ปลดล็อก ก่อน เพิ่มบัญชีเสร็จแล้วค่อยล็อกใหม่\n\nเปิดต่อเลยไหม?`))) return false;
    const fails = [];
    await Promise.all(ts.map(async (d) => {
      const r = await d.sh("input keyevent 224; am start -a android.settings.ADD_ACCOUNT_SETTINGS --esa account_types com.google 2>&1");
      if (/Error|not found|Exception/i.test(r.out + r.err)) fails.push(label(d));
      else setStatus(d, { title: "ล็อกอิน Google ที่เครื่อง", big: "@", done: true });
    }));
    log(`เปิดหน้าเพิ่มบัญชี Google ${ts.length - fails.length} เครื่อง · ใส่อีเมลและรหัสที่เครื่อง หรือใช้ เครื่อง > พิมพ์ข้อความเข้าเครื่อง${fails.length ? " · เปิดไม่ได้: " + fails.join(", ") + " (เครื่องอาจไม่มีบริการ Google)" : ""}`);
  }),
  inviteCreate: () => run("สร้างคำเชิญ", async () => {
    const r = await auth.apiPost("/api/invites", { first: $("ivFirst").value, last: $("ivLast").value, nick: $("ivNick").value, message: $("ivMsg").value, days: +$("ivDays").value });
    const who = $("ivNick").value || $("ivFirst").value || "พนักงาน";
    const out = $("ivOut");
    out.hidden = false;
    out.replaceChildren(el("b", { text: `คำเชิญของ ${who} (หมดอายุ ${new Date(r.expires_at).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })})` }),
      el("div", { text: "ลิงก์: " + r.link }), el("div", { text: "รหัสเชิญ: " + r.code + "  (ใส่ที่ " + location.origin + "/invite)" }),
      el("div", { class: "row", style: "margin-top:6px" },
        el("button", { text: "คัดลอกลิงก์", onclick: () => navigator.clipboard.writeText(r.link).then(() => log("คัดลอกลิงก์เชิญแล้ว")) }),
        el("button", { text: "คัดลอกรหัส", onclick: () => navigator.clipboard.writeText(r.code).then(() => log("คัดลอกรหัสเชิญแล้ว")) })),
      el("small", { text: "ส่งลิงก์หรือรหัสให้เจ้าตัวเท่านั้น ลิงก์และรหัสนี้จะไม่แสดงอีก" }));
    ["ivFirst", "ivLast", "ivNick", "ivMsg"].forEach((k) => ($(k).value = ""));
    await renderUsers();
  }, null, { free: true }),
  memberAdd: () => run("เพิ่มบัญชี", async () => {
    await auth.apiPost("/api/users", { first: $("nuFirst").value, last: $("nuLast").value, nick: $("nuNick").value, username: $("nuUser").value, password: $("nuPass").value });
    log(`เพิ่มบัญชี ${$("nuUser").value} แล้ว`);
    ["nuFirst", "nuLast", "nuNick", "nuUser", "nuPass"].forEach((k) => ($(k).value = ""));
    await renderUsers();
  }, null, { free: true }),
  plugAndGo: () => plugAndGoFile(),
  shareKey: () => run("แชร์กุญแจ ADB", () => shareKeys([], "คอมของ " + auth.me.name + " " + new Date().toLocaleDateString("th-TH")), null, { free: true }),
  meSave: () => run("บันทึกข้อมูลของฉัน", async () => {
    const r = await auth.apiPost("/api/me/profile", { first: $("meFirst").value, last: $("meLast").value, nick: $("meNick").value });
    auth.me.name = r.name; auth.me.first = $("meFirst").value; auth.me.last = $("meLast").value; auth.me.nick = $("meNick").value;
    applyRole(auth.me); log("บันทึกข้อมูลส่วนตัวแล้ว");
  }, null, { free: true }),
  mePw: () => run("เปลี่ยนรหัสผ่าน", async () => {
    if ($("meNew").value !== $("meNew2").value) throw new Error("รหัสผ่านใหม่สองช่องไม่ตรงกัน");
    await auth.apiPost("/api/me/password", { old: $("meOld").value, password: $("meNew").value });
    ["meOld", "meNew", "meNew2"].forEach((k) => ($(k).value = ""));
    auth.me.verifiedUntil = 0;
    log("เปลี่ยนรหัสผ่านแล้ว · เครื่องอื่นที่เข้าบัญชีนี้ไว้ถูกออกจากระบบ");
  }, null, { free: true }),
  lockRelease: () => run("ปลดล็อก", async () => {
    const ts = targets();
    if (!(await auth.guard("unlock", ts.map(label).join(", ")))) return false;
    await Promise.all(ts.map((d) => unlockDevice(d)));
    renderAll();
  }),
  unlockReboot: () => run("ปลดล็อก + รีสตาร์ต", unlockReboot),
  suspendReboot: () => run("พัก Settings + รีสตาร์ต", () => suspendOnly(true)),
  suspendOnly: () => run("พัก Settings อย่างเดียว", () => suspendOnly(false)),
  relockReboot: () => run("รีสตาร์ต แล้วล็อกกลับ", relockReboot),
  bootFix: () => run("ซ่อมเครื่องค้างโลโก้", bootFix),
  nameDev: () => { const d = cardDev && !cardDev.closed ? cardDev : devices.get(selected); if (d) nameDevice(d); },
  findDev: () => run("หาเครื่อง", async (job) => {
    const d = cardDev && !cardDev.closed ? cardDev : cur();
    if (!job.devs.includes(d)) { d.stopped = false; job.devs.push(d); }
    const id = d.serial.slice(-6);
    await d.sh("input keyevent 224");
    await signalDevice(d);
    // A notification with the id on the device's own screen: easy to spot which one on the desk it is
    const r = await d.sh(`cmd notification post -S bigtext -t ${q("IDATA TOOLS · " + AUTHOR)} idata-find ${q((st.nameOf(d.serial) ? "เครื่องนี้คือ " + st.nameOf(d.serial) + " · " : "เครื่องนี้คือ") + "รหัส " + id + " (" + d.serial + ")")}`);
    d.info.screenOn = true; renderDevices();
    setStatus(d, { title: "เครื่องนี้", big: "👋", done: true });
    log(`${label(d)}: ส่งสัญญาณแล้ว (จอกะพริบ + สั่น) เปิดจอแล้ว${r.code ? "" : " และขึ้นแจ้งเตือนรหัส " + id + " ที่เครื่อง"}`);
  }),
  fbOpen: () => run("เปิดไฟล์ในเครื่อง", () => fbList(cur(), FB_ROOT)),
  fbUp: () => run("ย้อนกลับ", () => fbList(cur(), fbPath.replace(/\/[^/]+$/, "") || FB_ROOT)),
  fbDelete: () => run("ลบไฟล์ที่เลือก", async () => {
    const picks = [...document.querySelectorAll("#fbList input:checked")].map((c) => ({ path: c.dataset.path, kb: +c.dataset.kb }));
    if (!picks.length) { log("ติ๊กไฟล์หรือโฟลเดอร์ที่จะลบก่อน"); return false; }
    if (picks.some((p) => fbLocked(p.path))) throw new Error("Android/ ห้ามลบ");
    const ts = targets();
    const total = picks.reduce((s, p) => s + p.kb, 0);
    const warn = picks.some((p) => fbWarn(p.path) || /\/imagePath$/.test(p.path)) ? "\n\n⚠️ มีรูป fail ที่อาจยังไม่ส่งอยู่ในที่เลือก" : "";
    const list = picks.slice(0, 12).map((p) => "• " + p.path.replace(FB_ROOT + "/", "")).join("\n") + (picks.length > 12 ? `\n… และอีก ${picks.length - 12} รายการ` : "");
    if (!(await confirmBox(`ลบ ${picks.length} รายการ (${human(total)}) ลบถาวร กู้คืนไม่ได้${ts.length > 1 ? "\nทำกับ " + ts.length + " เครื่องในกลุ่ม" : ""}\n${list}${warn}`))) return false;
    if (!(await auth.guard("delete", `ไฟล์ ${picks.length} รายการ · ` + ts.map(label).join(", ")))) return false;
    for (const d of ts) {
      const before = (await df(d)).used;
      for (const p of picks) { busyMsg("กำลังลบ " + p.path.replace(FB_ROOT + "/", "") + " · " + label(d)); await d.sh(`rm -rf -- ${q(p.path)}`); }
      const freed = Math.max(0, before - (await df(d)).used);
      st.addHistory({ serial: d.serial, model: d.info.model, action: "ลบไฟล์เอง " + picks.length + " รายการ", how: "กดเอง", files: picks.length, freedKb: freed });
      log(`${label(d)}: ลบ ${picks.length} รายการ ได้พื้นที่คืน ${human(freed)}`);
      await refreshStorage(d);
    }
    renderHistory(); renderToday();
    await fbList(cur(), fbPath);
  }),
  otherScan: () => run("หารูปอื่นในเครื่อง", () => scanOther(targets())),
  otherDelete: () => run("ลบรูปอื่น", async () => {
    const dirs = [...document.querySelectorAll("#otherList input:checked")].map((c) => c.dataset.dir);
    if (!dirs.length) { log("ติ๊กเลือกโฟลเดอร์ที่จะลบก่อน"); return false; }
    const ts = targets();
    const names = dirs.map((x) => "• " + (x.replace(/^\/sdcard\/?/, "") || "(โฟลเดอร์หลัก)")).join("\n");
    if (!(await confirmBox(`ลบรูปและวิดีโอในโฟลเดอร์ต่อไปนี้ ${ts.length > 1 ? "จาก " + ts.length + " เครื่อง" : ""} (ลบถาวร ไม่เข้าถังขยะ)\n${names}\n\nไม่ลบรูปของ Flash Kit ใน success/fail`))) return false;
    if (!(await auth.guard("delete", `รูปอื่น ${dirs.length} โฟลเดอร์ · ` + ts.map(label).join(", ")))) return false;
    for (const d of ts) {
      const before = (await df(d)).used;
      let files = 0;
      for (const dir of dirs) {
        busyMsg("กำลังลบ " + dir.replace(/^\/sdcard\/?/, "") + " · " + label(d));
        const r = await d.sh(`[ -d ${q(dir)} ] || { echo 0; exit 0; }; n=$(${findIn(d, dir)} -maxdepth 1 -type f ${MEDIA} -not -name '.trashed-*' | wc -l); ${findIn(d, dir)} -maxdepth 1 -type f ${MEDIA} -not -name '.trashed-*' -delete; echo $n`);
        files += parseInt(r.out.trim().split(/\s+/).pop(), 10) || 0;
      }
      const freed = Math.max(0, before - (await df(d)).used);
      st.addHistory({ serial: d.serial, model: d.info.model, action: "รูปอื่น (" + dirs.length + " โฟลเดอร์)", how: "กดเอง", files, freedKb: freed });
      log(`${label(d)}: ลบรูปอื่น ${files.toLocaleString()} ไฟล์ ได้พื้นที่คืน ${human(freed)}`);
      await refreshStorage(d);
    }
    renderHistory(); renderToday();
    await scanOther(ts);
  }),

  info: () => run("อ่านข้อมูลเครื่อง", async () => { const d = cur(); await loadInfo(d); renderInfo(d); }),
  screenshot: () => run("จับภาพหน้าจอ", async () => {
    const d = cur(); const b = await capture(d);
    download(new Blob([b], { type: "image/png" }), `screen-${d.serial.slice(-6)}-${stamp()}.png`);
  }, "SCREEN"),
  record: () => run("อัดวิดีโอหน้าจอ", async () => {
    const d = cur(); const sec = +$("recSec").value; const tmp = "/data/local/tmp/k3s-rec.mp4";
    busyMsg(`กำลังอัดหน้าจอ ${sec} วินาที ... ใช้เครื่องได้ตามปกติ`);
    const r = await d.sh(`screenrecord --time-limit ${sec} ${tmp}`);
    if (r.code) throw new Error((r.err || r.out).trim() || "SCREEN");
    busyMsg("กำลังส่งวิดีโอมาที่คอม ...");
    const b = await d.pull(tmp); await d.sh(`rm -f ${tmp}`);
    download(new Blob([b], { type: "video/mp4" }), `record-${d.serial.slice(-6)}-${stamp()}.mp4`);
  }, "SCREEN"),
  live: () => { try { startLive(cur()); } catch (e) { showHelp(codeOf(e)); } },
  doctor: () => { try { startDoctor(cur()); } catch (e) { showHelp(codeOf(e)); } },
  restartFlash: () => run("รีสตาร์ทแอป Flash", async () => {
    const d = cur(); const pk = await flashPackages(d);
    if (!pk.length) throw new Error("NO_FLASH");
    if (!(await confirmBox(`ปิดแล้วเปิดแอป Flash ใหม่ที่ ${label(d)}?\nงานที่พิมพ์ค้างไว้แต่ยังไม่กดบันทึกอาจหาย`))) return false;
    if (!(await kioskOk([d], "การเปิดแอป Flash"))) return false;
    for (const p of pk) { await d.sh(`am force-stop ${q(p)}`); await d.sh(`monkey -p ${q(p)} -c android.intent.category.LAUNCHER 1`); }
  }),
  keyboard: () => run("แก้แป้นพิมพ์ไม่ขึ้น", async () => {
    const ts = targets();
    for (const d of ts) { await fixKeyboard(d); setStatus(d, { title: "แป้นพิมพ์", big: "⌨", done: true }); }
    await renderKeyboards(ts[0]);
  }),
  reboot: () => run("รีสตาร์ทเครื่อง", async () => {
    const ts = targets();
    if (!(await confirmBox(`รีสตาร์ท ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}?\nหลังเปิดเครื่องเสร็จ ให้ปลดล็อกหน้าจอ เว็บจะเชื่อมต่อให้เอง`))) return false;
    for (const d of ts) { d.rebooting = true; await d.reboot().catch(() => {}); }
    log("สั่งรีสตาร์ทแล้ว รอเครื่องเปิดเสร็จ (1-2 นาที) แล้วปลดล็อกหน้าจอ เว็บจะเชื่อมต่อให้เอง");
  }),
  // One device at a time, on purpose: the Recovery menu is where a device can be wiped
  recovery: () => run("เข้าเมนู Recovery", async () => {
    const d = cur();
    if (!(await confirmBox(`เปิดเมนู Recovery ที่ ${label(d)}?\n\nเครื่องจะดับแล้วขึ้นเมนูตัวหนังสือ เว็บจะหลุดการเชื่อมต่อ (ปกติ)\nในเมนู: ปุ่มเสียง ขึ้น/ลง = เลื่อน · ปุ่ม Power = เลือก\n• Reboot system now = เปิดเครื่องตามปกติ ไม่มีอะไรหาย\n• Wipe data/factory reset = ล้างเครื่อง ทุกอย่างหาย (รูป แอป Flash Kit บัญชี การล็อก)\n\nถ้าจะล้างจริง: สำรองรูป fail ก่อน และต้องรู้บัญชี Google ของเครื่อง`))) return false;
    if (!(await auth.guard("recovery", label(d)))) return false;
    d.rebooting = true;
    await d.rebootRecovery().catch(() => {});
    log(`${label(d)}: สั่งเข้าเมนู Recovery แล้ว ใช้ปุ่มเสียงเลื่อน ปุ่ม Power เลือก`);
  }),
  logcat: () => run("บันทึก log", async () => {
    const d = cur();
    const r = await d.sh("logcat -d -v time -t 20000");
    const head = `IDATA TOOLS log\nเครื่อง: ${d.info.manufacturer || ""} ${d.info.model} (${d.serial})\nAndroid: ${d.info.android || ""}\nเวลา: ${new Date().toString()}\n\n`;
    download(head + r.out, `log-${d.serial.slice(-6)}-${stamp()}.txt`, "text/plain");
  }),
  apk: () => $("apkFile").click(),
  tracker: () => trackerInstall(),
  whoBlocks: () => whoBlocks(),
  trkLoad: () => trkLoad(true),
  findSave: () => trkSave(),
  findCancel: () => trkEditCancel(),
  findImport: () => trkImport(),
  findAddZone: () => trkAddZone(),
  wall: () => $("wallFile").click(),
  reset: () => run("รีเซ็ตเครื่อง", async () => {
    const d = cur();
    if (!(await confirmBox(`รีเซ็ต ${label(d)} จะลบข้อมูลทุกอย่างในเครื่อง กู้คืนไม่ได้ และต้องติดตั้ง Flash Kit ใหม่`, "RESET"))) return false;
    if (!(await confirmBox("ยืนยันอีกครั้ง: ลบข้อมูลทั้งเครื่องจริงๆ ใช่ไหม", "YES"))) return false;
    if (!(await auth.guard("reset", label(d)))) return false;
    d.rebooting = true;
    const r = await d.sh("am broadcast -a android.intent.action.FACTORY_RESET -p android");
    log(r.out + r.err);
    const refused = r.code || /Permission Denial|Exception|not allowed/i.test(r.out + r.err);
    // If the reset really started, the device disconnects. Still connected after 10 s = it was ignored.
    if (!refused) await Promise.race([d.disconnected, new Promise((res) => setTimeout(res, 10000))]);
    if (d.closed) return;
    // Ignored: open Settings' own "Erase all data" screen on the device, then show the live screen to tap it from here
    d.rebooting = false;
    for (const c of ["com.android.settings/.Settings\\$FactoryResetActivity", "com.android.settings/.MasterClear", "com.android.settings/.Settings\\$ResetDashboardActivity"]) {
      const o = await d.sh(`am start -n ${c} 2>&1`);
      if (/Starting:/.test(o.out) && !/Error|Exception|Permission Denial/i.test(o.out)) {
        log(`${label(d)}: เปิดหน้ารีเซ็ตที่เครื่องให้แล้ว กดที่หน้าจอสด (หรือที่เครื่อง): ลบข้อมูลทั้งหมด → ยืนยัน`);
        if (mayLive()) startLive(d);
        return;
      }
    }
    throw new Error("RESET");
  }, "RESET"),

  apps: () => run("โหลดรายชื่อแอป", async () => { const d = cur(); await loadApps(d); renderAll(); }),
  repair: () => run("ซ่อมแซมเครื่อง", () => repairDevices(targets())),
  keepSave: () => {
    st.saveAppKeep([...new Set($("keepText").value.split(/\s+/).map((x) => x.trim()).filter(Boolean))]);
    $("keepText").value = st.appKeep().join("\n"); renderAll(); log("บันทึกรายการแอปที่ใช้ร่วมกับ Flash แล้ว");
  },
  keepReset: () => { st.saveAppKeep(st.DEFAULT_APP_KEEP); $("keepText").value = st.appKeep().join("\n"); renderAll(); },
  bannedSave: () => {
    st.saveBanned([...new Set($("bannedText").value.split(/\s+/).map((s) => s.trim()).filter(Boolean))]);
    all().forEach((d) => { if (d.info.apps) d.info.bannedFound = bannedIn(d); });
    loadBannedText(); renderAll(); log("บันทึกรายการแอปต้องห้ามแล้ว");
  },
  bannedReset: async () => { if (await confirmBox("คืนรายการแอปต้องห้ามเป็นค่าเริ่มต้น?")) { st.saveBanned(st.DEFAULT_BANNED); loadBannedText(); renderAll(); } },

  stdApply: () => run("ตั้งค่ามาตรฐาน", async () => {
    const s = readStdForm();
    const sa = $("stdAll");
    const ts = groupDevs().length ? groupDevs() : sa && sa.checked && devices.size > 1 ? all() : [cur()];
    if (!(await confirmBox(`ตั้งค่ามาตรฐานให้ ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])}?`))) return false;
    const fails = [];
    for (const d of ts) { const f = await applyStd(d, s); if (f.length) fails.push(label(d) + ": " + f.join(", ")); }
    if (fails.length) throw new Error("SETTINGS: " + fails.join(" / "));
  }, "SETTINGS"),
  profAdd: () => { profDraft.push({ name: "รุ่นใหม่", match: "", success: "/sdcard/imagePath/success", fail: "/sdcard/imagePath/fail" }); renderProfTable(); },
  profSave: () => {
    const bad = profDraft.find((p) => !p.success.startsWith("/") || !p.fail.startsWith("/"));
    if (bad) { showHelp("UNKNOWN", "โฟลเดอร์ต้องขึ้นต้นด้วย / เช่น /sdcard/imagePath/success"); return; }
    st.saveProfiles(profDraft); profDraft = st.profiles(); renderProfTable();
    all().forEach((d) => { d.info.profile = st.profileFor(d.info.model); });
    renderAll(); log("บันทึกรุ่นเครื่องแล้ว กด อัปเดตตัวเลข เพื่อนับใหม่");
  },

  selTool: () => { selectMode = !selectMode; renderAll(); },
  selAll: () => { all().forEach((d) => group.add(d.serial)); if (!groupPin) groupPin = selected; renderAll(); },
  selClear: () => { group.clear(); groupPin = null; renderAll(); log("ล้างกลุ่มแล้ว คำสั่งจะทำกับเครื่องที่เลือกเครื่องเดียว"); },
  selDone: () => { selectMode = false; renderAll(); if (group.size) log(`กลุ่ม ${group.size} เครื่อง: ทุกคำสั่งจะทำกับทั้งกลุ่ม จนกว่าจะกด ล้างกลุ่ม`); },
  flashDownload: () => run("โหลดไฟล์ Flash Kit เก็บไว้", async () => { await getFlashFile("new"); }, "FLASH_DL", { free: true }),
  flashPick: () => run("เลือกไฟล์ Flash Kit เก็บไว้", async () => { await getFlashFile("pick"); }, "FLASH_DL", { free: true }),
  flashNeed: () => flashInstall(all().filter((d) => ["missing", "old"].includes(flashState(d)))),
  flashSelected: () => { try { flashInstall(targets()); } catch (e) { showHelp(codeOf(e)); } },
  flashSave: () => {
    const url = $("flUrl").value.trim(), latest = $("flLatest").value.trim();
    if (!/^https?:\/\//.test(url)) { showHelp("UNKNOWN", "ลิงก์ต้องขึ้นต้นด้วย https://"); return; }
    st.saveFlashCfg({ url, latest }); loadFlashForm(); renderAll(); log("บันทึกข้อมูล Flash Kit แล้ว");
  },
  typeSend: () => run("ส่งรหัสเข้าเครื่อง", async () => {
    const t = $("typeText").value;
    if (!t) return false;
    // `input text` types ASCII only; spaces must be sent as %s
    if (/[^\x20-\x7e]/.test(t)) throw new Error("TYPE");
    for (const d of targets()) {
      await d.shOk(`input text ${q(t.replace(/ /g, "%s"))}`);
      if ($("typeEnter").checked) await d.sh("input keyevent 66");
      log(`${label(d)}: ส่งข้อความแล้ว`);
    }
    $("typeText").value = "";
  }, "TYPE"),
  wifiStatus: () => run("เช็ก Wi-Fi", renderWifiNow, "WIFI"),
  portalLogin: () => run("ล็อกอิน Wi-Fi", async () => {
    const ts = targets();
    if (!portalList().length) { showHelp("PORTAL", "ยังไม่มีรหัส: เพิ่ม User / Password ในการ์ด ล็อกอิน Wi-Fi ก่อน"); return false; }
    if (!(await kioskOk(ts, "การเปิดหน้าล็อกอิน Wi-Fi"))) return false;
    if (ts.length > 1 && !(await confirmBox(`ใส่รหัสล็อกอิน Wi-Fi ให้ ${ts.length} เครื่อง?\nระหว่างนี้อย่าแตะหน้าจอเครื่อง`))) return false;
    await portalRun(ts, false);
  }, "PORTAL"),
  portalAdd: () => {
    const user = $("ptUser").value.trim(), pass = $("ptPass").value;
    if (!user || !pass) { (user ? $("ptPass") : $("ptUser")).focus(); return; }
    if (/[^\x20-\x7e]/.test(user + pass)) { showHelp("TYPE"); return; }
    const l = portalList().filter((a) => a.user !== user);
    l.push({ user, pass });
    st.save("portal", l); $("ptUser").value = ""; $("ptPass").value = "";
    renderPortal(); log(`บันทึกรหัสล็อกอิน Wi-Fi ${user} แล้ว`);
  },
  wifiAdd: () => {
    const ssid = $("wfSsid").value.trim(), pass = $("wfPass").value, sec = $("wfSec").value;
    if (!ssid) { $("wfSsid").focus(); return; }
    if (sec !== "open" && pass.length < 8) { showHelp("WIFI", "รหัส Wi-Fi ต้องยาวอย่างน้อย 8 ตัว"); return; }
    const l = st.wifiList().filter((w) => w.ssid !== ssid);
    l.unshift({ ssid, pass: sec === "open" ? "" : pass, sec });
    st.saveWifiList(l); $("wfSsid").value = ""; $("wfPass").value = "";
    renderWifiSaved(); log(`บันทึก Wi-Fi ${ssid} แล้ว`);
  },
  wifiScan: () => run("ค้นหา Wi-Fi", async () => {
    const d = cur();
    if (!hasCap(d, "cmd")) { $("wifiScanList").replaceChildren(el("div", { class: "item mut", text: "Android รุ่นนี้ (เก่ากว่า 7) ค้นหา Wi-Fi จากคอมไม่ได้ พิมพ์ชื่อ Wi-Fi เองได้เลย" })); return; }
    await d.sh("svc wifi enable; cmd wifi start-scan");
    await new Promise((res) => setTimeout(res, 4000));
    const r = await d.sh("cmd wifi list-scan-results");
    const nets = parseScan(r.out);
    renderScan(nets);
  }, "WIFI"),
  regCsv: () => {
    const r = registryRows();
    const keyTxt = (v) => (v === true ? "ทุกคอม" : v === false ? "คอมเดียว" : "");
    download(st.toCsv([["ชื่อ", "รหัสเครื่อง", "ยี่ห้อ", "รุ่น", "Android", "แบต", "พื้นที่", "แอป Flash", "ล็อกออกงาน", "การอนุญาต", "MAC จริง", "MAC ที่ใช้ต่อ Wi-Fi", "อ่าน MAC เมื่อ", "MAC ที่เคยใช้ต่อ", "เคยเสียบคอมนี้", "เห็นครั้งแรก", "เห็นล่าสุด", "ต่อล่าสุดโดย"],
      ...r.map((x) => [st.nameOf(x.serial) || x.name, x.serial, x.manufacturer, x.model, x.android, x.battery, x.storage, x.flash, x.fieldLock, keyTxt(x.hubKey),
        x.wifiMac || "", x.wifiMacUsed || "", x.macSeenAt ? isoTime(x.macSeenAt) : "", (x.macHist || []).map((h) => h.mac).join(" "),
        x.here ? "ใช่" : "", x.firstSeen ? isoTime(x.firstSeen) : "", x.lastSeen ? isoTime(x.lastSeen) : "", x.lastUser || ""])]), `devices-${stamp()}.csv`, "text/csv");
  },
  histCsv: () => {
    download(st.toCsv([["เวลา", "รหัสเครื่อง", "รุ่น", "ทำอะไร", "วิธี", "จำนวนไฟล์", "ได้พื้นที่คืน (MB)"],
      ...st.history().map((x) => [isoTime(x.time), x.serial, x.model, x.action, x.how, x.files, ((x.freedKb || 0) / 1024).toFixed(1)])]), `history-${stamp()}.csv`, "text/csv");
  },
  histClear: async () => { if (await confirmBox("ล้างประวัติการลบทั้งหมด?")) { st.clearHistory(); renderHistory(); renderToday(); } }
};

/* =====================================================================
   Flash Kit: one button downloads the newest build from the link and installs it
   ===================================================================== */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// small key/value store in IndexedDB (a folder handle cannot live in localStorage)
function idb() { return new Promise((res, rej) => { const r = indexedDB.open("idata-tools", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function kvGet(k) { try { const db = await idb(); return await new Promise((res) => { const t = db.transaction("kv").objectStore("kv").get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(undefined); }); } catch (e) { return undefined; } }
async function kvSet(k, v) { try { const db = await idb(); await new Promise((res) => { const t = db.transaction("kv", "readwrite").objectStore("kv").put(v, k); t.onsuccess = () => res(); t.onerror = () => res(); }); } catch (e) {} }

async function isApk(blob) { const h = new Uint8Array(await blob.slice(0, 2).arrayBuffer()); return blob.size > 500000 && h[0] === 0x50 && h[1] === 0x4b; }

/** Way 1: the page downloads the file itself (works only if the download site allows it) */
async function flashDirect(url) {
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok || !r.body) throw new Error("HTTP " + r.status);
  const len = +r.headers.get("content-length") || 0;
  const reader = r.body.getReader(); const parts = []; let got = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    busyMsg(`กำลังโหลด Flash Kit ${human(got / 1024)}${len ? " / " + human(len / 1024) : ""}`, "flash");
  }
  const blob = new Blob(parts);
  if (!(await isApk(blob))) throw new Error("ไฟล์ที่ได้ไม่ใช่ APK");
  return new File([blob], "FlashKit.apk", { type: "application/vnd.android.package-archive" });
}

/** Way 2: Chrome downloads it as usual and the page picks the new .apk up from the Downloads folder */
// Ask for an APK file directly (the confirm click is the gesture the file window needs)
async function pickApkFile(text) {
  if (!(await confirmBox(text))) return null;
  let f = null;
  if (window.showOpenFilePicker) {
    // opens straight in Downloads, newest files are easy to spot
    try { [f] = await window.showOpenFilePicker({ id: "flashapk", startIn: "downloads", types: [{ description: "Android app (.apk)", accept: { "application/vnd.android.package-archive": [".apk"] } }] }); f = await f.getFile(); }
    catch (e) { if (e && e.name === "AbortError") return null; f = null; }
  }
  if (!f) f = await pickApkInput();
  if (f && !(await isApk(f))) { showHelp("FLASH_DL", "ไฟล์ที่เลือกไม่ใช่ APK"); return null; }
  return f;
}
async function pickApkInput() {
  const inp = el("input", { type: "file", accept: ".apk,application/vnd.android.package-archive" });
  return await new Promise((res) => { inp.onchange = () => res(inp.files[0] || null); inp.oncancel = () => res(null); inp.click(); });
}
async function flashViaFilePick(url) {
  const win = window.open(url, "_blank");
  if (!win) $("dlgList").replaceChildren(el("a", { href: url, target: "_blank", rel: "noopener", class: "dl-link", text: "กดตรงนี้เพื่อเริ่มโหลด Flash Kit" }));
  const f = await pickApkFile((win ? "Chrome กำลังโหลด Flash Kit ในแท็บใหม่" : "กดลิงก์ด้านบนเพื่อเริ่มโหลด Flash Kit") +
    "\n\nรอให้โหลดเสร็จ (ดูไอคอนดาวน์โหลดมุมขวาบนของ Chrome) แล้วกลับมาที่หน้านี้ กด ยืนยัน\nจะมีหน้าต่างเปิดที่ Downloads ให้คลิกไฟล์ .apk ที่ใหม่สุด แล้วกด Open\nเว็บจะติดตั้งให้ทุกเครื่องเอง");
  $("dlgList").replaceChildren();
  if (!f) throw new Error("ยกเลิกการเลือกไฟล์");
  return f;
}
async function flashViaDownloads(url) {
  if (!window.showDirectoryPicker) return flashViaFilePick(url);
  let dir = await kvGet("dlDir");
  const askGesture = (text) => confirmBox(text);   // the click on ยืนยัน counts as the user gesture the browser wants
  if (dir) {
    let p = await dir.queryPermission({ mode: "read" });
    if (p !== "granted") { try { p = await dir.requestPermission({ mode: "read" }); } catch (e) { if (await askGesture("กด ยืนยัน เพื่ออนุญาตให้เว็บดูโฟลเดอร์ Downloads")) p = await dir.requestPermission({ mode: "read" }); } }
    if (p !== "granted") dir = null;
  }
  // No folder saved: the folder window confuses people (it shows no files), so use a file window instead:
  // Chrome downloads the link, then they pick the newest .apk from Downloads
  if (!dir) return flashViaFilePick(url);
  const snap = new Map();
  for await (const [n, h] of dir.entries()) if (h.kind === "file" && /\.apk$/i.test(n)) snap.set(n, (await h.getFile()).lastModified);
  const win = window.open(url, "_blank");
  if (!win) {
    $("dlgList").replaceChildren(el("a", { href: url, target: "_blank", rel: "noopener", class: "dl-link", text: "กดตรงนี้เพื่อเริ่มโหลด Flash Kit" }));
    await confirmBox("เบราว์เซอร์กันหน้าต่างใหม่ไว้: กดลิงก์ด้านบนเพื่อเริ่มโหลด แล้วกด ยืนยัน");
    $("dlgList").replaceChildren();
  }
  const t0 = Date.now(); let cand = null;
  while (Date.now() - t0 < 300000) {
    await sleep(1500);
    busyMsg(`รอ Chrome โหลด Flash Kit ลงโฟลเดอร์ ${dir.name} · เสร็จแล้วจะติดตั้งให้เอง`, "flash");
    let newest = null;
    for await (const [n, h] of dir.entries()) {
      if (h.kind !== "file" || !/\.apk$/i.test(n)) continue;
      const f = await h.getFile();
      if (snap.get(n) === f.lastModified) continue;
      if (!newest || f.lastModified > newest.lastModified) newest = f;
    }
    if (newest) { if (cand && cand.name === newest.name && cand.size === newest.size && (await isApk(newest))) return newest; cand = newest; }
  }
  const f = await pickApkFile("รอไฟล์ในโฟลเดอร์ " + dir.name + " เกิน 5 นาทีแล้ว ถ้าโหลดเสร็จแล้ว กด ยืนยัน แล้วเลือกไฟล์ .apk เอง");
  if (f) return f;
  throw new Error("รอไฟล์โหลดเกิน 5 นาที");
}

/*
 * The Flash Kit APK is kept in this browser (IndexedDB) after one download, so updating many devices does not
 * download it again each time. "โหลดใหม่" refreshes it; the version is learnt the first time it is installed.
 */
async function cachedFlash() { const c = await kvGet("flashApk"); return c && c.blob ? c : null; }
function cacheText(c) {
  if (!c) return "ยังไม่มีไฟล์เก็บไว้ในเว็บ";
  const days = Math.floor((Date.now() - c.at) / 86400000);
  return `ไฟล์ที่เก็บไว้: ${c.ver ? "เวอร์ชัน " + c.ver + " · " : ""}${human(c.size / 1024)} · โหลดเมื่อ ${new Date(c.at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })}${days >= 7 ? ` (${days} วันก่อน อาจมีรุ่นใหม่ กดโหลดใหม่ได้)` : ""}`;
}
async function renderFlashCache() { const b = $("flCache"); if (b) b.textContent = cacheText(await cachedFlash()); }
// how=new: download from the link (direct, else Chrome + pick the file); how=pick: choose an .apk on the computer
async function getFlashFile(how) {
  const cfg = st.flashCfg();
  let file;
  try {
    if (how === "pick") file = await pickApkFile("เลือกไฟล์ Flash Kit .apk ในคอม (กด ยืนยัน แล้วเลือกไฟล์)");
    else {
      try { file = await flashDirect(cfg.url); }
      catch (e) { log("โหลดตรงจากลิงก์ไม่ได้ (" + e.message + ") ใช้วิธีให้ Chrome โหลดแทน"); file = await flashViaDownloads(cfg.url); }
    }
  } finally { busyMsg("", "flash"); }
  if (!file) throw new Error("ยกเลิกการเลือกไฟล์");
  const blob = new Blob([await file.arrayBuffer()], { type: "application/vnd.android.package-archive" });
  await kvSet("flashApk", { blob, name: "FlashKit.apk", size: blob.size, at: Date.now(), ver: "" });
  renderFlashCache();
  log(`เก็บไฟล์ Flash Kit ไว้ในเว็บแล้ว (${human(blob.size / 1024)}) ครั้งหน้าไม่ต้องโหลดซ้ำ`);
  return new File([blob], "FlashKit.apk", { type: blob.type });
}
async function flashInstall(list, quiet) {
  list = list.filter((d) => d && !d.closed);
  if (!list.length) return;
  const c = await cachedFlash();
  const who = list.map((d) => "• " + label(d) + (flashState(d) === "missing" ? " (ยังไม่มี)" : flashState(d) === "old" ? " (เก่า " + ((flashMain(d) || {}).ver || "") + ")" : "")).join("\n");
  const lat = latestFlash();
  const stale = c && c.ver && verLess(c.ver, lat.ver);
  let how = c && !stale ? "cache" : "new";
  const airNote = list.some((d) => d.via === "wifi") ? "\n⚠️ ผ่าน Wi-Fi: เครื่องที่เปิดแฟลชอยู่ แอปจะปิดตอนอัปเดต · ลงทีละ 2 เครื่อง" : "";
  if (!quiet) {
    how = c
      ? await choiceBox(`ติดตั้ง / อัปเดต Flash Kit ให้ ${list.length} เครื่อง:\n${who}${airNote}\n\n${cacheText(c)}${stale ? `\n⚠️ ไฟล์ที่เก็บไว้ (${c.ver}) เก่ากว่าเวอร์ชัน ${lat.ver} ที่เห็นใน ${lat.from} ติดตั้งแล้วจะยังขึ้นว่าเก่า: ควรโหลดใหม่` : ""}`,
        stale ? [["new", "โหลดใหม่จากลิงก์"], ["pick", "เลือกไฟล์ .apk เอง"], ["cache", `ใช้ไฟล์ที่เก็บไว้ (${c.ver})`]] : [["cache", "ใช้ไฟล์ที่เก็บไว้"], ["new", "โหลดใหม่จากลิงก์"], ["pick", "เลือกไฟล์ .apk เอง"]])
      : await choiceBox(`ติดตั้ง / อัปเดต Flash Kit ให้ ${list.length} เครื่อง:\n${who}${airNote}\n\nยังไม่มีไฟล์เก็บไว้ในเว็บ: โหลดครั้งเดียว ครั้งต่อไปใช้ไฟล์เดิมได้เลย`, [["new", "โหลดจากลิงก์"], ["pick", "เลือกไฟล์ .apk เอง"]]);
    if (!how) return;
  }
  list.forEach((d) => setStatus(d, { title: "รอไฟล์ Flash Kit", big: "…" }));
  let file;
  try { file = how === "cache" ? new File([c.blob], "FlashKit.apk", { type: "application/vnd.android.package-archive" }) : await getFlashFile(how); }
  catch (e) {
    list.forEach((d) => setStatus(d, null));
    showHelp(e.message === "NO_FS" ? "NO_FS" : "FLASH_DL", e.message);
    return;
  }
  log(`ใช้ไฟล์ Flash Kit ${human(file.size / 1024)} กำลังติดตั้ง`);
  await installApk(file, list);
  // learn which version the kept file is, from a device it was just installed on
  const v = list.map((d) => (flashMain(d) || {}).ver).filter(Boolean).sort((a, b) => (verLess(a, b) ? 1 : -1))[0];
  const now = await cachedFlash();
  if (v && now && now.size === file.size) { now.ver = v; await kvSet("flashApk", now); renderFlashCache(); }
  // installed, yet still older than a version seen elsewhere: the file itself is the old one
  const lat2 = latestFlash();
  const still = list.filter((d) => !d.closed && flashState(d) === "old");
  if (still.length) {
    log(`⚠️ ติดตั้งแล้ว แต่ ${still.map(label).join(", ")} ยังเป็น ${(flashMain(still[0]) || {}).ver || "-"} เก่ากว่า ${lat2.ver} ที่เห็นใน ${lat2.from}: ไฟล์ที่ใช้ติดตั้งเป็นเวอร์ชันเก่า กด อัปเดต Flash Kit แล้วเลือก โหลดใหม่จากลิงก์ หรือเลือกไฟล์ .apk ใหม่`);
    showHelp("UNKNOWN", `ไฟล์ Flash Kit ที่ใช้ติดตั้งเป็นเวอร์ชัน ${(flashMain(still[0]) || {}).ver || "-"} แต่มีเครื่องใช้ ${lat2.ver} แล้ว (${lat2.from}) · โหลดไฟล์ใหม่จากลิงก์ หรือเลือกไฟล์ .apk ที่ใหม่กว่า แล้วติดตั้งอีกครั้ง`);
  }
}

// list = these devices and no question; without it the devices are picked on the cable page
async function installApk(file, list) {
  const go = () => run("ติดตั้ง " + file.name, async (job) => {
    const ts = list ? list.filter((d) => !d.closed) : await pickDevices(`ติดตั้ง ${file.name}\n(ถ้ามีแอปเดิมอยู่ จะอัปเดตทับ ข้อมูลในแอปยังอยู่)`);
    if (!ts.length) return false;
    ts.forEach((d) => { if (!job.devs.includes(d)) { d.stopped = false; job.devs.push(d); } });
    const fails = [];
    // on the cable every device installs at the same time; over Wi-Fi two at a time, so the hub's Wi-Fi is not choked
    const one = async (d) => {
      if (job.stopped || d.stopped) return;
      const lock = !d.busy; if (lock) d.busy = "ติดตั้งแอป";
      try {
        const tmp = "/data/local/tmp/k3s-tool.apk";
        let last = -1;
        setStatus(d, { title: "ส่งไฟล์แอป", big: "0%", ring: 0 });
        await d.push(file, tmp, (p) => { const v = Math.round(p * 100); if (v !== last) { last = v; setStatus(d, { title: "ส่งไฟล์แอป", big: v + "%", ring: v }); } });
        setStatus(d, { title: "กำลังติดตั้ง", big: "…", ring: 100 });
        const r = await d.sh(`pm install -r ${tmp}`);
        await d.sh(`rm -f ${tmp}`);
        const msg = (r.out + r.err).trim();
        if (/Success/i.test(r.out)) {
          log(`${label(d)}: ติดตั้ง ${file.name} สำเร็จ`);
          await loadInfo(d).catch(() => {});
          const m = flashMain(d);
          setStatus(d, { title: "ติดตั้งแล้ว", big: m && /flash/i.test(file.name + m.pkg) ? m.ver : "สำเร็จ", ring: 100, done: true });
        } else { fails.push(`${label(d)}: ${msg || "install failed"}`); setStatus(d, { title: "ติดตั้งไม่ได้", err: true, done: true }); }
      } catch (e) { fails.push(`${label(d)}: ${e.message}`); setStatus(d, { title: "ติดตั้งไม่ได้", err: true, done: true }); }
      finally { if (lock && d.busy === "ติดตั้งแอป") d.busy = null; }
    };
    const air = ts.filter((d) => d.via === "wifi"), next = air.slice();
    air.slice(2).forEach((d) => setStatus(d, { title: "รอคิวติดตั้ง", big: "…" }));
    const lane = async () => { for (let d; (d = next.shift()); ) await one(d); };
    await Promise.all([...ts.filter((d) => d.via !== "wifi").map(one), lane(), lane()]);
    renderDevices();
    if (fails.length) throw new Error(fails.join("\n"));
  }, "INSTALL");
  // the job takes the devices it starts with: set them for that moment (same way as delete / unlock on the Wi-Fi page)
  await (list ? wifiOnTicked(go, list.map((d) => d.serial)) : go());
}

/*
 * Android has no shell command that sets a wallpaper, so after opening its own wallpaper screen the page taps
 * through it like a person: "Set wallpaper", then "Home and lock screens" (or, from an app chooser, "Wallpaper"
 * then "Just once"). Returns false when the screen is not one it knows: then a person taps once.
 */
const W_BOTH = /^(home and lock screens?|home screen and lock screen|both|หน้าจอหลักและหน้าจอล็อก|ทั้งหน้าจอหลักและหน้าจอล็อก|หน้าจอหลักและล็อกหน้าจอ|ทั้งสองอย่าง)$/i;
const W_SET = /^(set wallpaper|set as wallpaper|apply|ตั้งค่าวอลเปเปอร์|ตั้งวอลเปเปอร์|ตั้งเป็นวอลเปเปอร์|ใช้)$/i;
const W_APP = /^(wallpaper|wallpapers|วอลเปเปอร์|ภาพพื้นหลัง)$/i;
const W_ONCE = /^(just once|เพียงครั้งเดียว|ครั้งเดียว)$/i;
// Is a wallpaper screen (or an app chooser opened for it) still in front?
async function inWallpaperFlow(d) {
  const t = (await d.sh("dumpsys activity activities 2>/dev/null | grep -m2 -E 'mResumedActivity|ResumedActivity:'")).out;
  return /wallpaper|Wallpaper|Resolver|Chooser|crop|Crop/.test(t);
}
// Buttons learnt per model by watching a person tap through the screens once (see learnWallpaper)
const wallLearnt = (d) => (st.load("wallLearn", {})[d.info.model || "?"] || []);
const nodeKey = (n) => n.text || n.desc || n.id;
async function autoWallpaper(d) {
  let tapped = false;
  const learnt = wallLearnt(d);
  const until = Date.now() + 25000;
  while (Date.now() < until) {
    await sleep(1500);
    if (tapped && !(await inWallpaperFlow(d))) return true;   // the wallpaper screens closed after our taps = set
    const nodes = (await readScreen(d)).filter((n) => n.w > 0);
    const find = (re) => nodes.find((n) => re.test(n.text) || re.test(n.desc));
    // what a person tapped on this model before comes first, then the screens the page knows
    const lrn = learnt.length && nodes.find((n) => learnt.includes(nodeKey(n)));
    const hit = lrn || find(W_BOTH) || find(W_SET) || find(W_ONCE) || (!tapped && find(W_APP));
    if (hit) { await d.sh(`input tap ${hit.x} ${hit.y}`); tapped = true; continue; }
    if (tapped) return !(await inWallpaperFlow(d));
  }
  return false;
}
/*
 * Learning: on a screen the page does not know, a person taps through it on the device once. Meanwhile the page
 * records the touches (getevent) and the screen under them (uiautomator) and keeps the tapped buttons' names for
 * this model, so next time it taps them itself.
 */
const EV_FILE = "/data/local/tmp/idt-ev.txt";
async function learnWallpaper(d) {
  const model = d.info.model || "?";
  const caps = (await d.sh("getevent -lp 2>/dev/null; wm size 2>/dev/null")).out;
  const mx = parseInt((caps.match(/ABS_MT_POSITION_X[^\n]*max (\d+)/) || [])[1], 10);
  const my = parseInt((caps.match(/ABS_MT_POSITION_Y[^\n]*max (\d+)/) || [])[1], 10);
  const sz = caps.match(/(?:Override|Physical) size: (\d+)x(\d+)/);
  if (!mx || !my || !sz) return [];
  const sx = +sz[1] / (mx + 1), sy = +sz[2] / (my + 1);
  const pid = (await d.sh(`rm -f ${EV_FILE}; getevent -lt > ${EV_FILE} 2>/dev/null & echo $!`)).out.trim();
  const keys = [];
  let screen = await readScreen(d), seen = 0, x = 0, y = 0;
  const until = Date.now() + 120000;
  try {
    while (Date.now() < until) {
      await sleep(1200);
      const ev = (await d.sh(`cat ${EV_FILE} 2>/dev/null`)).out.split("\n");
      for (const line of ev.slice(seen)) {
        const m = line.match(/(ABS_MT_POSITION_X|ABS_MT_POSITION_Y|BTN_TOUCH|ABS_MT_TRACKING_ID)\s+(\w+)/);
        if (!m) continue;
        if (m[1] === "ABS_MT_POSITION_X") x = parseInt(m[2], 16) * sx;
        else if (m[1] === "ABS_MT_POSITION_Y") y = parseInt(m[2], 16) * sy;
        else if ((m[1] === "BTN_TOUCH" && m[2] === "UP") || (m[1] === "ABS_MT_TRACKING_ID" && m[2] === "ffffffff")) {
          // the smallest named thing under the finger on the screen that was showing before the tap
          const under = screen.filter((n) => n.w > 0 && nodeKey(n) && Math.abs(n.x - x) <= n.w / 2 && Math.abs(n.y - y) <= Math.max(24, n.h / 2)).sort((a, b) => a.w - b.w)[0];
          if (under && !keys.includes(nodeKey(under))) keys.push(nodeKey(under));
        }
      }
      seen = Math.max(0, ev.length - 1);
      if (!(await inWallpaperFlow(d))) break;
      screen = await readScreen(d);
    }
  } finally { await d.sh(`kill ${parseInt(pid, 10) || 0} 2>/dev/null; rm -f ${EV_FILE}`).catch(() => {}); }
  if (keys.length) {
    const all = st.load("wallLearn", {});
    all[model] = keys;
    st.save("wallLearn", all);
    log(`เรียนรู้หน้าตั้งวอลเปเปอร์ของ ${model} แล้ว: ${keys.join(" → ")} · ครั้งหน้าเว็บกดเอง`);
  }
  return keys;
}
/** Puts the picture on the device and opens Android's own wallpaper screen with it. -> "" or why it did not open */
async function openWall(d, file, up) {
  const ext = ((file.name.match(/\.(\w+)$/) || [, "jpg"])[1]).toLowerCase();
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const name = `k3s-wallpaper-${Date.now()}.${ext}`;
  const dest = "/sdcard/Pictures/" + name;
  await d.sh("mkdir -p /sdcard/Pictures");
  await d.push(file, dest, up);
  // Let the media library index the file so the system wallpaper screen can open it as content://
  await d.sh(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d ${q("file://" + dest)}`);
  let id = "";
  for (let i = 0; i < 10 && !id; i++) {
    const r = await d.sh(`content query --uri content://media/external/images/media --projection _id --where ${q(`_display_name='${name}'`)}`);
    id = ((r.out.match(/_id=(\d+)/) || [])[1]) || "";
    if (!id) await new Promise((res) => setTimeout(res, 700));
  }
  if (!id) return "หารูปในเครื่องไม่เจอ";
  const uri = q("content://media/external/images/media/" + id);
  // Android's own "crop and set wallpaper" screen; falls back to "set as" chooser
  let r = await d.sh(`am start -a android.service.wallpaper.CROP_AND_SET_WALLPAPER -d ${uri} -t ${mime} --grant-read-uri-permission`);
  if (/Error|unable|not found|Exception/i.test(r.out + r.err)) r = await d.sh(`am start -a android.intent.action.ATTACH_DATA -d ${uri} -t ${mime} --grant-read-uri-permission`);
  return /Error|unable|not found|Exception/i.test(r.out + r.err) ? "เปิดหน้าตั้งวอลเปเปอร์ไม่ได้" : "";
}
/* ---------- Setting it without touching the screen (owner, 2026-12-25: "it still has to be set by hand"). Android 10 and later let the shell user hand a
 * picture straight to the wallpaper service (tools/wall/Wall.java): no screen opens, whatever the model, also inside iLauncher or with the screen off.
 * The service itself refuses when the company forbids it. Older versions (95W, Android 6) go on with the screen and the taps above ---------- */
const wallSize = async (d) => { const z = [...(await d.sh("wm size 2>/dev/null")).out.matchAll(/(\d+)x(\d+)/g)].pop(); return z ? [+z[1], +z[2]] : [480, 854]; };
/** The picture cut (from the middle) and scaled to exactly one screen size, so it fills the screen; a phone photo of 5-10 MB becomes about 0.1 */
function wallCut(bmp) {
  const made = new Map();
  return ([W, H]) => {
    const key = W + "x" + H;
    if (!made.has(key)) made.set(key, (async () => {
      const c = document.createElement("canvas"), g = c.getContext("2d"), k = Math.max(W / bmp.width, H / bmp.height), w = bmp.width * k, h = bmp.height * k;
      c.width = W; c.height = H; g.imageSmoothingQuality = "high"; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
      return new File([await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92))], "wall.jpg", { type: "image/jpeg" });
    })());
    return made.get(key);
  };
}
/** Android 7 and later number every wallpaper that is set: another number = it changed. "" = this device does not say */
const wallId = async (d) => (await d.sh("dumpsys wallpaper 2>/dev/null | grep -E 'User [0-9]+: id='")).out.replace(/\s+/g, " ").trim();
const WALL_NO = "บริษัทไม่ให้เปลี่ยนภาพเครื่องนี้ (ถาม Flash IT)";
/** -> true = set, false = this Android has no such way (then: the screen and taps) · throws with the reason */
async function wallQuiet(d, pic) {
  const jar = "/data/local/tmp/idata-wall.jar", jpg = "/data/local/tmp/idata-wall.jpg";
  setStatus(d, { title: "ตั้งภาพหน้าจอ", big: "…" });
  await d.push(Uint8Array.from(atob(WALL_JAR), (c) => c.charCodeAt(0)), jar);
  await d.push(pic, jpg, (p) => setStatus(d, { title: "ส่งรูป", big: Math.round(p * 100) + "%", ring: p * 100 }));
  const r = await d.sh(`CLASSPATH=${jar} app_process / Wall ${jpg} 2>&1; rm -f ${jar} ${jpg}`), say = (r.out.match(/^(SET|LATE|DENIED|ERR.*)\s*$/m) || [])[1] || "";
  if (say === "SET") { log(`${label(d)}: ตั้งภาพหน้าจอแล้ว (หน้าจอหลัก + หน้าจอล็อก)`); return true; }
  if (say === "DENIED") throw new Error(WALL_NO);
  if (say === "LATE") throw new Error("ส่งรูปให้เครื่องแล้ว แต่เครื่องยังไม่ยืนยันว่าเปลี่ยน ดูที่จอเครื่อง");
  log(`${label(d)}: ตั้งภาพแบบเงียบไม่ได้ · ${(say || r.out || "ไม่ตอบ").trim().slice(0, 200)} · ใช้แบบเปิดหน้าตั้งภาพแทน`);
  return false;
}
/** the picture a person chose, or null when the browser cannot open it */
const wallOpen = (file) => createImageBitmap(file).catch(() => null);
async function setWallpaper(file) {
  await run("ตั้งภาพหน้าจอ", async () => {
    const ts = await pickDevices("ตั้งภาพหน้าจอ " + file.name);
    if (!ts.length) return false;
    const bmp = await wallOpen(file); if (!bmp) throw new Error("WALL_PIC");
    const cut = wallCut(bmp), fails = [], hand = [], manual = [];
    await Promise.all(ts.map(async (d) => {
      try { if (await wallQuiet(d, await cut(await wallSize(d)))) setStatus(d, { title: "ตั้งภาพแล้ว", big: "✓", ring: 100, done: true }); else hand.push(d); }
      catch (e) { if (/STOPPED/.test(e.message)) throw e; fails.push(label(d) + ": " + (codeOf(e) === "UNPLUGGED" ? "เครื่องหลุดก่อนตั้งเสร็จ" : e.message)); setStatus(d, { title: "ตั้งภาพไม่ได้", err: true, done: true }); }
    }));
    // Android 9 and older: Android's own wallpaper screen, tapped through by the page
    if (hand.length && !(await kioskOk(hand, "การเปิดหน้าตั้งวอลเปเปอร์"))) hand.length = 0;
    for (const d of hand) {
      const bad = await openWall(d, await cut(await wallSize(d)), (p) => busyMsg(`ส่งรูป ${Math.round(p * 100)}% · ${label(d)}`));
      if (bad) { fails.push(label(d) + ": " + bad); continue; }
      // the page reads the screen and taps "Set wallpaper" → "Home and lock screens" itself
      setStatus(d, { title: "ตั้งวอลเปเปอร์", big: "…" });
      if (await autoWallpaper(d)) { setStatus(d, { title: "ตั้งวอลเปเปอร์แล้ว", big: "✓", ring: 100, done: true }); log(`${label(d)}: ตั้งวอลเปเปอร์ หน้าจอหลัก + หน้าจอล็อก แล้ว`); }
      else { manual.push(d); setStatus(d, { title: "กดตั้งที่เครื่อง · เว็บกำลังจำ", big: "👆" }); }
    }
    if (fails.length) throw new Error(fails.join("\n"));
    if (manual.length) {
      showHelp("WALL_TAP", manual.map(label).join(", "), true);
      // watch the person tap through it once, and remember the buttons for that model
      await Promise.all(manual.map(async (d) => {
        const keys = await learnWallpaper(d).catch(() => []);
        setStatus(d, keys.length ? { title: "จำวิธีตั้งแล้ว", big: "✓", ring: 100, done: true } : { title: "ตั้งที่เครื่องเอง", big: "👆", done: true });
      }));
    }
  }, "WALLPAPER");
}

/* ---------- The same over Wi-Fi: choose a picture, the ticked devices get it. An older Android needs the wallpaper screen: nobody stands at the
 * device, so it is woken first, asked afterwards whether its wallpaper really changed, and never left on a screen the page does not know ---------- */
async function wallAir(d, cut) {
  const pic = await cut(await wallSize(d));
  if (await wallQuiet(d, pic)) return;
  // the company's own rules come first: they are told, never worked around. Not "no_wallpaper": Android 11 and later list that for
  // work profiles on every device, also where nothing is forbidden
  const rules = (await d.sh("dumpsys user 2>/dev/null | grep -E 'no_set_wallpaper|no_usb_file_transfer'")).out;
  if (/no_set_wallpaper/.test(rules)) throw new Error(WALL_NO);
  if (/no_usb_file_transfer/.test(rules)) throw new Error("อยู่ใน iLauncher ที่ไม่ให้ส่งไฟล์ ต้องกด 🚪 ออก ก่อน");
  const before = await wallId(d);
  await d.sh("input keyevent 224; wm dismiss-keyguard 2>/dev/null; true");
  let shown = true;
  try {
    const bad = await openWall(d, pic, (p) => setStatus(d, { title: "ส่งรูป", big: Math.round(p * 100) + "%", ring: p * 100 }));
    if (bad) throw new Error(bad);
    setStatus(d, { title: "ตั้งภาพหน้าจอ", big: "…", ring: 100 });
    if (!(await autoWallpaper(d))) {
      log(`${label(d)}: ตั้งภาพหน้าจอ · บนจอ: ${ilWords(await readScreen(d)) || "-"}`);
      throw new Error((await inWallpaperFlow(d)) ? "เว็บยังไม่รู้จักหน้าตั้งภาพของรุ่นนี้" : "หน้าตั้งภาพไม่ขึ้น (จอติดรหัสล็อก หรือมีคนกดออก)");
    }
    shown = false;
    // the screen closing is not proof (somebody may have pressed Back): the number has to change, saving takes a moment
    if (before) for (let i = 0; (await wallId(d)) === before; i++) { if (i === 5) throw new Error("กดตั้งแล้ว แต่ภาพยังไม่เปลี่ยน ลองใหม่อีกครั้ง"); await sleep(1000); }
    log(`${label(d)}: ตั้งภาพหน้าจอแล้ว`);
  } finally {
    if (shown && !d.closed) {      // also after Stop: whoever holds the device gets the screen back
      const was = d.stopped; d.stopped = false;
      try { for (let i = 0; i < 3 && (await inWallpaperFlow(d)); i++) { await d.sh("input keyevent 4"); await sleep(700); } if (await inWallpaperFlow(d)) await d.sh("input keyevent 3"); }
      catch (e) { /* the device is gone */ } finally { d.stopped = was; }
    }
  }
}
function wifiWall(serials) {
  const picked = (serials || [...wifi.sel]).filter((s) => devices.get(s) && !devices.get(s).closed), inp = $("wfWallFile");
  if (!picked.length) return wfSay("กด ☑ เลือก แล้วคลิกเครื่องที่ต้องการก่อน", true);
  inp.value = "";
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const bmp = await wallOpen(f); if (!bmp) return wfSay("เปิดรูปนี้ไม่ได้ · ใช้ไฟล์ JPG หรือ PNG", true);
    wifiOnTicked(() => run("ตั้งภาพหน้าจอ", (job) => wifiWallDo(job, wallCut(bmp)), "WALL_AIR"), picked);
  };
  inp.click();
}
async function wifiWallDo(job, cut) {
  const ts = targets(), old = ts.some((d) => parseInt(d.info.android, 10) < 10);      // read before any await: wifiOnTicked puts the selection back right away
  // shown the way it will look: cut to the first device's screen (one that does not answer in time does not hold up the question)
  const url = URL.createObjectURL(await cut(await Promise.race([wallSize(ts[0]).catch(() => [480, 854]), sleep(3000).then(() => [480, 854])])));
  const yes = await oneDialog(() => {
    $("dlgList").replaceChildren(el("img", { src: url, class: "wallpv", alt: "รูปที่จะตั้ง" }));
    return confirmNow(`ตั้งรูปนี้เป็นภาพหน้าจอ ${ts.length > 1 ? ts.length + " เครื่อง" : label(ts[0])} ผ่าน Wi-Fi?\n(หน้าจอหลัก + หน้าจอล็อก)` + (old ? "\n\nเครื่อง Android 9 ลงไป จอจะขึ้นหน้าตั้งภาพราว 10-20 วินาที แล้วกลับหน้าเดิม · ระหว่างนั้นอย่าเพิ่งแตะเครื่อง" : "")).finally(() => $("dlgList").replaceChildren());
  });
  URL.revokeObjectURL(url);
  if (!yes) return false;
  const next = ts.slice(), done = [], fails = [];
  ts.slice(4).forEach((d) => setStatus(d, { title: "รอคิวตั้งภาพ", big: "…" }));
  const lane = async () => {
    for (let d; !job.stopped && (d = next.shift()); ) {
      try { await wallAir(d, cut); done.push(d); setStatus(d, { title: "ตั้งภาพแล้ว", big: "✓", ring: 100, done: true }); }
      catch (e) {
        if (job.stopped) return;
        const why = d.closed || codeOf(e) === "UNPLUGGED" ? "เครื่องหลุดก่อนตั้งเสร็จ" : e.message;
        fails.push([label(d), why]); if (!d.closed) setStatus(d, { title: "ตั้งภาพไม่ได้", err: true, done: true });
      }
    }
  };
  await Promise.all([lane(), lane(), lane(), lane()]);      // four at a time, so the hub's Wi-Fi is not choked
  if (job.stopped) return;
  const why = [...new Set(fails.map((f) => f[1]))].map((w) => `${fails.filter((f) => f[1] === w).map((f) => f[0]).join(", ")}: ${w}`).join(" / ");
  wfShow(`ตั้งภาพหน้าจอแล้ว ${done.length}/${ts.length} เครื่อง${why ? " · ไม่ได้ " + why : " ✓"}`, fails.length > 0);
  if (fails.length) throw new Error(why);
}

/* =====================================================================
   Start
   ===================================================================== */
function guidePage(g) {
  if (!document.querySelector(`.gpage[data-g="${g}"]`)) g = "start";
  document.querySelectorAll(".gmenu button").forEach((b) => b.classList.toggle("on", b.dataset.g === g));
  document.querySelectorAll(".gpage").forEach((p) => (p.hidden = p.dataset.g !== g));
  st.save("guidePage", g);
  const t = $("tab-guide");
  if (t && !t.hidden) t.scrollIntoView({ block: "start" });
}
/* ---------- Home tab: shortcuts that take you to the existing tab and make the button glow ---------- */
const recentJobs = [];   // finished jobs of this visit only (not saved anywhere)
const tabNow = () => { const b = document.querySelector(".tabs .on"); return b ? b.dataset.tab : "home"; };
function noteRecent(name, n) {
  if (/^(เชื่อมต่อ|อ่าน|โหลด|นับ)/.test(name)) return;
  recentJobs.unshift({ time: Date.now(), name, n, tab: tabNow() === "home" ? "device" : tabNow() });
  recentJobs.length = Math.min(recentJobs.length, 20);
  if (tabNow() === "home") renderRecent();
}
function renderRecent() {
  const box = $("homeRecent");
  if (!box) return;
  const hm = (t) => new Date(t).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  const items = [
    ...recentJobs.map((j) => ({ time: j.time, text: `${j.name}${j.n > 1 ? " · " + j.n + " เครื่อง" : ""} · ${hm(j.time)}`, tab: j.tab })),
    ...st.history().slice(0, 20).map((x) => ({ time: x.time, text: `${x.action}${x.files ? " " + x.files + " ไฟล์" : ""} · ${new Date(x.time).toDateString() === new Date().toDateString() ? hm(x.time) : fmtTime(x.time)}`, tab: "data" })),
  ].sort((a, b) => b.time - a.time).slice(0, 6);
  box.replaceChildren(...(items.length ? items.map((x) => el("button", { type: "button", text: x.text, onclick: () => showTab(x.tab) })) : [el("span", { class: "mut", text: "ยังไม่มีงานที่ทำ" })]));
}
function homeGo(tab, target) {
  showTab(tab);
  if (target && target.startsWith("g:")) { guidePage(target.slice(2)); return; }
  const node = target ? document.querySelector(target) : $("tab-" + tab);
  if (!node || !node.offsetParent) { const t = $("tab-" + tab); if (t) t.scrollIntoView({ block: "start" }); return; }
  node.scrollIntoView({ block: "center", behavior: "smooth" });
  if (!target) return;
  node.classList.remove("hflash"); void node.offsetWidth; node.classList.add("hflash");
  setTimeout(() => node.classList.remove("hflash"), 2400);
}
function showTab(name) {
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
  document.querySelectorAll(".tab").forEach((t) => (t.hidden = t.id !== "tab-" + name));
  renderDevices();
  if (name === "wifi" && all().length) renderWifiNow().catch(() => {});
  if (name === "apps") renderApps(devices.get(selected));
  if (name === "files") openFilesTab();
  if (name === "records") renderRegistry();
  if (name === "home") renderRecent();
}

/* ---------- Login roles, my account, and the owner's member management (only when served by the login server) ---------- */
function applyRole(me) {
  document.body.classList.add("role-" + me.role);
  document.body.classList.toggle("no-live", me.role !== "local" && !me.live);
  if (me.role === "local") return;
  const w = $("who");
  if (!w) return;
  w.hidden = false;
  w.replaceChildren(el("span", { text: (me.role === "admin" ? "เจ้าของ · " : "พนักงาน · ") + me.name }), el("button", { text: "ออกจากระบบ", onclick: () => auth.logout() }));
  if ($("wifiNote")) $("wifiNote").textContent = "รายการ Wi-Fi (และค่าหลังบ้านอื่นๆ) เก็บไว้ที่ระบบล็อกอิน: บันทึกครั้งเดียว ทุกคอมและมือถือที่ล็อกอินได้รายการนี้ · พนักงานเห็นแต่ใช้ต่อ Wi-Fi ได้ แก้ไม่ได้";
  if ($("meInfo")) {
    $("meInfo").textContent = `Username: ${me.username} · ${me.role === "admin" ? "เจ้าของระบบ" : "พนักงาน"}${me.remember ? " · จำการเข้าสู่ระบบไว้ในเบราว์เซอร์นี้" : ""}`;
    $("meFirst").value = me.first || ""; $("meLast").value = me.last || ""; $("meNick").value = me.nick || "";
  }
  if (me.role === "admin") renderUsers();
}
const EV_TEXT = { login_ok: "เข้าสู่ระบบ", find_start: "📶 เดินหาเครื่อง", login_fail: "ใส่รหัสผิด (เข้าสู่ระบบ)", login_blocked: "พยายามเข้าขณะถูกระงับ", logout: "ออกจากระบบ", locked: "🔒 บัญชีถูกระงับ", unlocked: "🔓 ปลดล็อก", verify_ok: "ยืนยันตัวตน", verify_fail: "ใส่รหัสผิด (ยืนยันคำสั่ง)", action: "สั่งคำสั่งสำคัญ", pw_changed: "เปลี่ยนรหัสผ่านเอง", pw_reset: "เจ้าของตั้งรหัสใหม่", revoked: "ถูกออกจากทุกเครื่อง", disabled: "ปิดการใช้งาน", enabled: "เปิดการใช้งาน", deleted: "ลบบัญชี", user_created: "สร้างบัญชี", user_updated: "แก้ข้อมูลโดยเจ้าของ", profile: "แก้ข้อมูลส่วนตัว", invite_created: "สร้างคำเชิญ", invite_revoked: "ยกเลิกคำเชิญ", invite_used: "สมัครด้วยคำเชิญ", recover_fail: "กู้บัญชีด้วยรหัสผิด" };
const dt = (t) => (t ? new Date(t).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) : "-");
const evLine = (e) => el("div", { class: "evrow", text: `${dt(e.at)} · ${e.username || "?"} · ${EV_TEXT[e.type] || e.type}${e.detail ? " · " + e.detail : ""}${e.by_user ? " · โดย " + e.by_user : ""}${e.ip ? " · " + e.ip : ""}` });
async function renderUsers() {
  if (auth.me.role !== "admin" || !$("memberList")) return;
  const act = (name, fn) => run(name, async () => { await fn(); await renderUsers(); }, null, { free: true });
  try {
    const list = await auth.apiGet("/api/users");
    $("memberList").replaceChildren(...list.map((u) => {
      const st = u.locked_at ? ["🔒 ถูกระงับ (รหัสผิด)", "bad"] : u.status !== "active" ? ["ปิดใช้งาน", "sys"] : ["ใช้งานได้", "ok"];
      const edit = el("div", { class: "edit", hidden: "" },
        el("input", { type: "text", value: u.first_name || "", placeholder: "ชื่อ" }), el("input", { type: "text", value: u.last_name || "", placeholder: "นามสกุล" }),
        el("input", { type: "text", value: u.nickname || "", placeholder: "ชื่อเล่น" }), el("input", { type: "text", value: u.username, placeholder: "Username", autocapitalize: "none" }),
        el("button", { class: "blue", text: "บันทึก", onclick: () => { const [f, l, n, un] = [...edit.querySelectorAll("input")].map((i) => i.value); act("แก้ข้อมูลสมาชิก", () => auth.apiPost("/api/users/update", { id: u.id, first: f, last: l, nick: n, username: un })); } }));
      const hist = el("details", {}, el("summary", { class: "mut", text: "ประวัติการเข้าใช้งาน" }), el("div", { class: "mut", text: "กำลังโหลด..." }));
      hist.addEventListener("toggle", async () => {
        if (!hist.open) return;
        const ev = await auth.apiGet("/api/events?limit=60&user=" + encodeURIComponent(u.id)).catch(() => []);
        hist.lastChild.replaceChildren(...(ev.length ? ev.map(evLine) : [el("div", { text: "ยังไม่มี" })]));
      });
      const isOwner = u.role === "admin";
      return el("div", { class: "item mem", style: "display:block" },
        el("div", { class: "nm" }, `${u.nickname || u.first_name || u.username} (${u.username})`,
          el("small", { text: `${u.first_name || ""} ${u.last_name || ""} · ${isOwner ? "เจ้าของ" : "พนักงาน"} · เข้าล่าสุด ${dt(u.last_login)} · เปิดอยู่ ${u.sessions} เครื่อง` }),
          el("span", { class: "tags" }, el("span", { class: "tag " + st[1], text: st[0] }))),
        el("div", { class: "row", style: "flex-wrap:wrap;margin-top:6px" },
          el("button", { text: "แก้ไข", onclick: () => (edit.hidden = !edit.hidden) }),
          u.locked_at ? el("button", { class: "blue", text: "ปลดล็อก", onclick: () => act("ปลดล็อกบัญชี", () => auth.apiPost("/api/users/unlock", { id: u.id })) }) : null,
          el("button", { text: "ตั้งรหัสใหม่", onclick: () => act("ตั้งรหัสใหม่", async () => {
            if (!(await confirmBox(`ตั้งรหัสผ่านใหม่ให้ ${u.username}?\nระบบสุ่มรหัสใหม่ให้ (แสดงครั้งเดียว) · ${u.username} จะถูกออกจากทุกเครื่องและถูกปลดล็อก`))) return;
            const r = await auth.apiPost("/api/users/password", { id: u.id, generate: true });
            await confirmBox(`รหัสผ่านใหม่ของ ${u.username}: ${r.password}\n\nบอกเจ้าตัว แล้วให้เปลี่ยนเองที่ ตั้งค่า > บัญชีของฉัน`);
          }) }),
          el("button", { text: "ออกจากทุกเครื่อง", onclick: () => act("ยกเลิก Session", async () => { const r = await auth.apiPost("/api/users/revoke", { id: u.id }); log(`${u.username}: ออกจากระบบ ${r.revoked} เครื่อง`); }) }),
          isOwner ? null : el("button", { text: u.status === "active" ? "ปิดใช้งาน" : "เปิดใช้งาน", onclick: () => act("เปลี่ยนสถานะบัญชี", () => auth.apiPost("/api/users/status", { id: u.id, active: u.status !== "active" })) }),
          isOwner ? null : el("button", { class: "red", text: "ลบ", onclick: async () => { if (await confirmBox(`ลบบัญชี ${u.username}? เข้าเว็บไม่ได้ทันที กู้คืนไม่ได้`)) act("ลบบัญชี", () => auth.apiDel("/api/users?id=" + encodeURIComponent(u.id))); } })),
        edit, hist);
    }));
    const inv = await auth.apiGet("/api/invites");
    const IST = { pending: "รอสมัคร", used: "ใช้แล้ว", expired: "หมดอายุ", revoked: "ยกเลิกแล้ว" };
    $("inviteList").replaceChildren(...inv.slice(0, 30).map((i) => el("div", { class: "item" },
      el("div", { class: "nm" }, `${i.nickname || i.first_name || "ไม่ระบุชื่อ"} · ${IST[i.status]}`,
        el("small", { text: `สร้าง ${dt(i.created_at)} · หมดอายุ ${dt(i.expires_at)}${i.opened_at ? " · เปิดดูแล้ว" : ""}${i.used_username ? " · สมัครเป็น " + i.used_username : ""}` })),
      i.status === "pending" ? el("button", { class: "red", text: "ยกเลิก", onclick: () => act("ยกเลิกคำเชิญ", () => auth.apiPost("/api/invites/revoke", { id: i.id })) }) : null)));
    const keys = await auth.apiGet("/api/adbkeys");
    $("keyList").replaceChildren(el("div", { class: "mut", text: keys.length ? `กุญแจ ADB ที่ใช้ร่วมกัน ${keys.length} ชุด (เครื่องที่เคยกด Allow ให้กุญแจไหน ต่อได้จากทุกคอม)` : "ยังไม่มีกุญแจ ADB ที่ใช้ร่วมกัน" }),
      ...keys.map((k) => el("div", { class: "item" }, el("div", { class: "nm" }, k.label || "กุญแจ ADB", el("small", { text: `เพิ่มโดย ${k.added_by || "?"} · ${dt(k.at)}` })),
        el("button", { class: "red", text: "ลบ", onclick: async () => { if (await confirmBox(k.id === "primary" ? "ลบกุญแจหลักของฮับ? ทุกเครื่องที่ Allow ไว้กับกุญแจนี้ต้องกด Allow ใหม่หมด (ระบบจะสร้างกุญแจหลักใหม่ให้)" : "ลบกุญแจนี้? เครื่องที่ Allow ไว้กับกุญแจนี้เท่านั้น จะต้องกด Allow ใหม่")) act("ลบกุญแจ ADB", () => auth.apiDel("/api/adbkeys?id=" + encodeURIComponent(k.id))); } }))));
    const ev = await auth.apiGet("/api/events?limit=40");
    $("eventList").replaceChildren(...(ev.length ? ev.map(evLine) : [el("div", { text: "ยังไม่มี" })]));
  } catch (e) { $("memberList").replaceChildren(el("div", { class: "item mut", text: "โหลดรายชื่อไม่ได้: " + e.message })); }
}

/* ---------- ADB keys: devices that allowed the old site (or another computer) keep working without "Allow" ---------- */
const NEW_SITE = "https://idata-tools.flashbplbhub.workers.dev";
let keysReady = Promise.resolve();
/** log which key the device accepted; returns true/false = it takes a key kept on the server (any computer can reach
 *  it) or only this browser's own key; null = unknown (no login server) */
function keyNote(serial) {
  if (auth.me.role === "local") return null;
  const t = adb.authTrace.get(serial) || { local: 0, shared: 0 };
  const id = String(serial).slice(-6);
  if (t.prompted) {
    // "Allow" was pressed: the device was shown the first key, the hub's main key when it was loaded
    const hub = adb.sharedKeyCount() > 0;
    log(`เครื่องรหัส ${id} กด Allow แล้ว: ${hub ? "จำกุญแจหลักของฮับ ต่อได้จากทุกคอม" : "จำกุญแจของคอมนี้ (โหลดกุญแจฮับไม่ได้)"}`);
    return hub;
  }
  const n = t.shared + t.local;
  log(`เครื่องรหัส ${id} ผ่านด้วย${t.local ? "กุญแจของคอมนี้" : t.shared === 1 ? "กุญแจหลักของฮับ" : `กุญแจจากระบบชุดที่ ${t.shared}`} (ลอง ${n} ชุด)`);
  return !t.local && t.shared > 0;
}
async function loadSharedKeys() {
  try {
    let l = await auth.apiGet("/api/adbkeys");
    if (!l.some((r) => r.id === "primary")) {   // first browser ever: make the hub's main key
      await auth.apiPost("/api/adbkeys/primary", { k: await adb.makeKey() });
      l = await auth.apiGet("/api/adbkeys");
    }
    adb.setSharedKeys(l.map((r) => adb.unb64u(r.k)));
    return l;
  } catch (e) { log("โหลดกุญแจ ADB ของฮับไม่ได้: " + e.message); return []; }
}
async function shareKeys(extra, label) {
  const own = await adb.localKeys();
  const keys = [...new Set([...extra, ...own])];
  if (!keys.length) { log("เบราว์เซอร์นี้ยังไม่มีกุญแจ ADB (ยังไม่เคยต่อเครื่อง)"); return; }
  const r = await auth.verifiedPost("adbkey", "/api/adbkeys", { keys, label }, "เก็บกุญแจ ADB ไว้ที่ระบบ: เครื่องที่เคยกด Allow ให้กุญแจนี้ จะต่อได้จากทุกคอมโดยไม่ต้องกด Allow ใหม่");
  if (!r) { log("ยังไม่ได้นำเข้ากุญแจ ADB (ยกเลิก)"); return; }
  await loadSharedKeys();
  log(`นำเข้ากุญแจ ADB แล้ว ${r.added} ชุดใหม่ · เครื่องที่เคย Allow กับกุญแจเหล่านี้ ต่อได้เลยไม่ต้องกด Allow ใหม่`);
  if (auth.me.role === "admin") renderUsers();
}
/**
 * Chrome / Edge ask a person to pick a USB device once per computer. A computer-wide browser policy
 * (WebUsbAllowDevicesForUrls) can allow the iData models for this site ahead of time: then any of them that is
 * plugged in connects by itself. This makes a .reg file with the USB ids of every model seen so far.
 */
function plugAndGoFile() {
  const ids = st.load("usbIds", []).map((k) => k.split(":").map(Number)).filter(([v, p]) => v > 0 && p >= 0);
  if (!ids.length) { showHelp("UNKNOWN", "ยังไม่มีข้อมูลรุ่นเครื่อง: ต่อ iData แต่ละรุ่นกับเว็บนี้อย่างน้อย 1 ครั้งก่อน แล้วกดปุ่มนี้อีกครั้ง"); return; }
  const vendors = [...new Set(ids.map(([v]) => v))];
  const devs = [...vendors.map((v) => ({ vendor_id: v })), ...ids.map(([v, p]) => ({ vendor_id: v, product_id: p }))];
  const pol = JSON.stringify([{ devices: devs, urls: [location.origin] }]).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const reg = ["Windows Registry Editor Version 5.00", "",
    "[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Google\\Chrome]", `"WebUsbAllowDevicesForUrls"="${pol}"`, "",
    "[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Edge]", `"WebUsbAllowDevicesForUrls"="${pol}"`, ""].join("\r\n");
  download(reg, "idata-tools-plug-and-go.reg", "application/octet-stream");
  log(`ดาวน์โหลดไฟล์ตั้งคอมแล้ว (iData ${ids.length} รุ่น) · ดับเบิลคลิกไฟล์ > Yes > ปิด Chrome ทุกหน้าต่างแล้วเปิดใหม่`);
}

async function keyMigration() {
  // the old public site: one button takes this browser's keys to the new site (in the link's #part, never sent to a server)
  if (/github\.io$/.test(location.hostname)) {
    const go = el("button", { class: "blue", text: "ย้ายไปเว็บใหม่ (พากุญแจไปด้วย)", onclick: async () => {
      const keys = await adb.localKeys();
      location.href = NEW_SITE + "/" + (keys.length ? "#adbkeys=" + keys.join(".") : "");
    } });
    // a small tab on the left edge, so the old site stays usable; × hides it until the page is opened again
    go.textContent = "ย้ายไปเว็บใหม่";
    go.title = "พากุญแจไปเว็บใหม่ที่ต้องล็อกอิน: เครื่อง PDA ที่เคยกด Allow ไว้กับคอมนี้ ต่อกับเว็บใหม่ได้เลย ไม่ต้องกด Allow ใหม่ (กดเครื่องละ 1 ครั้ง)";
    go.style.cssText = "padding:6px 10px;font-size:13px;min-height:0";
    const bar = el("div", { id: "moveBar", style: "position:fixed;left:6px;top:50%;transform:translateY(-50%);z-index:30;display:flex;gap:4px;align-items:center;padding:4px;border-radius:12px;background:rgba(10,20,44,.92);border:1px solid rgba(92,225,255,.45)" },
      go, el("button", { text: "×", title: "ซ่อน", "aria-label": "ซ่อน", style: "padding:4px 8px;font-size:14px;min-height:0", onclick: () => bar.remove() }));
    document.body.append(bar);
    return;
  }
  if (auth.me.role === "local") return;
  const m = location.hash.match(/adbkeys=([\w.-]+)/);
  if (m) history.replaceState(null, "", location.pathname + location.search);
  keysReady = loadSharedKeys();
  await keysReady;
  if (st.load("bridgeSeen", false)) bridgeSync().catch(() => {});
  if (m) await shareKeys(m[1].split("."), "จากเว็บเก่า " + new Date().toLocaleDateString("th-TH")).catch((e) => log("นำเข้ากุญแจ ADB ไม่สำเร็จ: " + e.message));
}

window.addEventListener("DOMContentLoaded", async () => {
  authorMark();
  initLive({ el, auth, st, log, q, download, signal: signalDevice, screen: readScreen, say: (t, bad) => (document.body.classList.contains("mode-wifi") ? wfSay(t, bad) : (log(t), busyMsg(t), setTimeout(() => busyMsg(""), 5000))),
    restartFlash: (d) => { if (d && !d.closed) wifiOnTicked(() => actions.restartFlash(), [d.serial]); } });
  find.initFind({ el, auth, st, log, confirmBox, trkAp, mapLoad: trkMapLoad, wifiAp: adb.wifiAp, dev: (s) => devices.get(s), devs: () => [...devices.values()], changed: () => { if (wifi.pop) wifiDraw(true); if (wifi.view === "all") wifiAllDraw(); },
    say: (t, bad) => (document.body.classList.contains("mode-wifi") ? wfSay(t, bad) : (log(t), busyMsg(t), setTimeout(() => busyMsg(""), 5000))) });
  cards.init({ el, st, name: (s) => st.nameOf(s) || (devices.get(s) ? label(devices.get(s)) : s.slice(-6)), draw: () => wifiDraw(true), lines: wifiLines, apiPost: () => (auth.me.role === "local" ? null : auth.apiPost),
    open: (s) => { if (wifi.view !== "live") wifiView("live"); wifi.selMode = false; wifi.pop = s; wifiDraw(true); } });
  wfhist.init({ el, get: () => (auth.me.role === "local" ? null : auth.apiGet), line: mon.evLine, main: mon.watches, knows: (s) => mon.monDevs().some((m) => m.s === s && m.u) });
  pwrlive.init({ el, st, name: (s) => (devices.get(s) ? label(devices.get(s)) : st.nameOf(s) || s), dev: (s) => devices.get(s), say: wfSay, draw: () => { wifiLines(); if (wifi.pop) wifiDraw(true); },
    post: async (serial, at, off) => { if (auth.me.role === "local") return false; await auth.apiPost("/api/mon/pwr", { serial, at, off }); return true; }, pressed: (s) => watchOff(devices.get(s)) });
  initDoctor({ el, auth, st, log, download, dev: (s) => devices.get(s), monDevs: mon.monDevs, apName: (b) => { const m = trkAp(b); return m ? m.ap.name : b.slice(-8); }, changed: () => { if (wifi.pop) wifiDraw(true); } });
  auth.onNotice((t) => log("⚠️ " + t));
  watchVersion({ el, confirmBox, busy: () => { const n = [...devices.values()].filter((d) => d.busy).length; return n ? `มี ${n} เครื่องกำลังทำงานอยู่` : queue.length ? "มีงานรอคิวอยู่" : wifi.add.on ? "กำลังเพิ่มเครื่องอยู่" : ""; } });
  applyRole(await auth.initAuth());
  keyMigration();
  find.resumeFinds();
  document.querySelectorAll("button[data-act]").forEach((b) => b.addEventListener("click", () => actions[b.dataset.act]()));
  trkInit();
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  renderIl();
  setInterval(renderIl, 60 * 1000);   // a page left open over midnight moves to the new day's code
  setInterval(() => { if (!document.hidden && !ilToday() && document.body.classList.contains("mode-wifi")) ilPull().then(renderIl); }, 10 * 60000);      // still none for today: put in on another computer?
  if ($("tab-home")) {   // the older plain layout (classic.html) has no home tab
    home.renderTiles(homeGo);
    $("homeSearch").addEventListener("input", (e) => home.filterTiles(e.target.value));
    renderRecent();
  }
  // Chrome fills a saved login name into the first text box it finds, even with autocomplete off: a search box
  // nobody has typed in yet is emptied again (Chrome fills a little after the page opens)
  for (const id of ["homeSearch", "regFind"]) {
    const f = $(id); if (!f) continue;
    let typed = false;
    f.addEventListener("keydown", () => (typed = true));
    const wipe = () => { if (!typed && f.value) { f.value = ""; f.dispatchEvent(new Event("input")); } };
    [300, 1000, 2500].forEach((ms) => setTimeout(wipe, ms));
  }
  document.querySelectorAll("[data-goto]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); showTab(a.dataset.goto); if (a.dataset.gOpen) guidePage(a.dataset.gOpen); }));
  // guide: one topic at a time, picked from the menu at the top (remembers the last one)
  document.querySelectorAll(".gmenu button").forEach((b) => b.addEventListener("click", () => guidePage(b.dataset.g)));
  document.querySelectorAll("[data-g-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); guidePage(a.dataset.gGo); }));
  guidePage(st.load("guidePage", "start"));
  $("apkFile").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) installApk(f); });
  $("wallFile").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) setWallpaper(f); });
  $("appSearch").addEventListener("input", () => renderApps(devices.get(selected)));
  $("showSys").addEventListener("change", () => renderApps(devices.get(selected)));
  $("stdBright").addEventListener("input", (e) => ($("stdBrightV").textContent = e.target.value));

  // auto delete settings
  $("autoEvery").value = String(auto.every); $("autoPct").value = String(auto.pct);
  $("autoEvery").addEventListener("change", async (e) => {
    if (+e.target.value && !auto.every && !(await auth.guard("autodelete", "ทุก " + e.target.value + " นาที").catch(() => false))) { e.target.value = "0"; return; }
    auto.every = +e.target.value; scheduleAuto(); log(auto.every ? `เปิดลบอัตโนมัติทุก ${auto.every} นาที` : "ปิดลบอัตโนมัติ"); });
  $("autoPct").addEventListener("change", (e) => { auto.pct = +e.target.value; scheduleAuto(); });
  $("ptAuto").addEventListener("change", (e) => st.save("portalAuto", e.target.checked));
  $("ptShow").addEventListener("change", (e) => ($("ptPass").type = e.target.checked ? "text" : "password"));
  if (auto.every) scheduleAuto(); else renderAuto();
  setInterval(autoTick, 30000);
  setInterval(pollAll, 15000);
  setInterval(restAll, 5000);
  window.addEventListener("beforeunload", (e) => { if (auto.every && all().length) { e.preventDefault(); e.returnValue = ""; } });

  loadStdForm(); loadBannedText(); loadFlashForm(); renderWifiSaved(); renderPortal();
  // full Settings off and "Settings off except Wi-Fi" are alternatives: ticking one clears the other
  if ($("regFind")) $("regFind").addEventListener("input", () => renderRegistry());
  if ($("delPar")) { $("delPar").value = String(delPar()); $("delPar").addEventListener("change", (e) => st.save("delPar", +e.target.value)); }
  // Fast delete: the Settings tickbox and the dock button are the same switch
  const showFast = () => {
    const on = !!st.load("fastDelete", false);
    if ($("fastDelete")) $("fastDelete").checked = on;
    if ($("fastDock")) { $("fastDock").classList.toggle("on", on); $("fastDock").setAttribute("aria-pressed", String(on)); $("fastDockSt").textContent = on ? "เปิด" : "ปิด"; }
  };
  const setFast = (on) => { st.save("fastDelete", on); showFast(); };
  if ($("fastDelete")) $("fastDelete").addEventListener("change", (e) => setFast(e.target.checked));
  if ($("fastDock")) $("fastDock").addEventListener("click", () => { const on = !st.load("fastDelete", false); setFast(on); log(on ? "เปิดลบเร็ว (ทดลอง): ลบ success / fail ทั้งโฟลเดอร์ในคำสั่งเดียว เครื่อง Android 11+ · ระหว่างลบตัวเลขจะค้างสักพัก หน้าจอจะบอกให้" : "ปิดลบเร็ว: กลับไปลบทีละไฟล์แบบเดิม"); });
  showFast();
  for (const r of document.querySelectorAll('input[name="lockSet"]')) r.addEventListener("change", (e) => {
    st.save("fieldLock", { ...lockCfg(), settingsMode: e.target.value, settings: e.target.value === "disable", settingsWifi: false });
    renderLock(devices.get(selected));
  });
  if ($("gEmail")) $("gEmail").value = st.load("gEmail", "");
  [["typeShow", "typeText"], ["wfShow", "wfPass"], ["gShow", "gPass"]].forEach(([c, i]) => { if ($(c)) $(c).addEventListener("change", (e) => ($(i).type = e.target.checked ? "text" : "password")); });
  if ($("typeText")) $("typeText").addEventListener("keydown", (e) => { if (e.key === "Enter") actions.typeSend(); });
  if ($("fxMode")) {
    $("fxMode").value = st.load("fx", "full");
    $("fxMode").addEventListener("change", (e) => { st.save("fx", e.target.value); if (window.__fx) window.__fx(e.target.value); });
  } renderProfTable(); renderRegistry(); renderHistory(); renderAll();
  if (!st.load("everConnected", false)) showTab("guide");

  let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if ($("devices").classList.contains("orbit")) renderDevices(); }, 150); });
  // Hover preview survives re-renders: work out the hovered device from whatever is under the pointer
  document.addEventListener("pointerover", (e) => {
    const w = e.target.closest && e.target.closest(".satw");
    const s = w ? w.dataset.serial : null;
    if (s !== hoverSerial) { hoverSerial = s; renderCard(); }
  });
  if (!adb.hasWebUsb()) { showHelp("NO_WEBUSB"); return; }
  navigator.usb.addEventListener("connect", () => { renderKnown(); setTimeout(autoConnect, 800); });
  // cable pulled: take the device off the screen at once (otherwise it waits for the connection to time out)
  navigator.usb.addEventListener("disconnect", (e) => {
    const sn = e.device && e.device.serialNumber;
    const d = sn && devices.get(sn);
    wifiAddOut();
    if (!d || d.closed || d.via === "wifi") return;
    d.unplugged = true;
    log("ถอดสาย: " + label(d));
    d.stop && d.stop().catch(() => {});
    d.close();
    // the info card and the device list are cleared now, even if the old connection never reports that it ended
    dropDevice(d);
    renderKnown();
    // in the wireless system: go on over Wi-Fi at once, and try often for the first two minutes
    if (wifi.addrs.has(sn)) { wifi.soon.set(sn, Date.now() + 120000); wifi.why.delete(sn); wifi.tried.delete(wifi.addrs.get(sn)); if (document.body.classList.contains("mode-wifi")) setTimeout(() => wifiLoad(true), 1000); }
  });
  autoConnect();
});
