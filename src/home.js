// Home tab ("วันนี้อยากทำอะไร?"): shortcut tiles that only take you to the existing tab/button.
// Nothing here talks to a device, so a tile can never lock or change a device by itself.

// Small symbols drawn in the middle of each "planet" icon (viewBox centred on 0,0)
const G = {
  trash: '<path d="M-9-8h18M-6-8l1 14h10l1-14M-3-11h6"/>',
  phone: '<rect x="-6" y="-11" width="12" height="22" rx="3"/><path d="M-1 8h2"/>',
  lock: '<rect x="-7" y="-2" width="14" height="11" rx="2"/><path d="M-4-2v-4a4 4 0 018 0v4"/>',
  apps: '<path d="M0-10v12M-5-3l5 5 5-5M-9 8h18"/>',
  wifi: '<path d="M-10-3a14 14 0 0120 0M-6 1a8 8 0 0112 0M-2.5 5a3 3 0 015 0"/><circle cx="0" cy="8" r="1"/>',
  bolt: '<path d="M3-11L-6 2h6l-3 9 9-13H0z"/>',
  wrench: '<path d="M8-9a5 5 0 00-6 6L-9 8l2 2 11-11a5 5 0 006-6l-3 3-2-1-1-2z"/>',
  kb: '<rect x="-11" y="-6" width="22" height="13" rx="2"/><path d="M-7-2h1M-3-2h1M1-2h1M5-2h1M-6 3h12"/>',
  usb: '<path d="M0 10V-8M0-8l-3 3M0-8l3 3M0 2l-6-4v-3M0 5l6-4v-3"/><circle cx="-6" cy="-6" r="1.5"/><rect x="4" y="-8" width="4" height="3"/>',
  net: '<circle cx="0" cy="0" r="9"/><path d="M-9 0h18M0-9c-5 5-5 13 0 18M0-9c5 5 5 13 0 18"/>',
  shield: '<path d="M0-11l9 3v6c0 6-4 9-9 11-5-2-9-5-9-11v-6z"/>',
  image: '<rect x="-10" y="-8" width="20" height="16" rx="2"/><circle cx="-4" cy="-3" r="2"/><path d="M-10 6l6-6 5 5 3-3 6 6"/>',
  user: '<circle cx="0" cy="-4" r="5"/><path d="M-9 10c0-6 4-8 9-8s9 2 9 8"/>',
  pin: '<path d="M0 11c-7-8-8-11-8-15a8 8 0 0116 0c0 4-1 7-8 15z"/><circle cx="0" cy="-4" r="3"/>',
  power: '<path d="M0-11v10M-7-7a10 10 0 1014 0"/>',
  book: '<path d="M-10-8h8a3 3 0 013 3v13a3 3 0 00-3-3h-8zM10-8h-8a3 3 0 00-3 3v13a3 3 0 013-3h8z"/>',
};
const HUES = { g: ["#f3cd8c", "#b97a1c", "#e3b46a"], b: ["#8fd0ff", "#1f5fa8", "#5aa8f0"], p: ["#d6a8ff", "#5b2ea0", "#a56cf0"], t: ["#8ff0d8", "#12806a", "#4fd6b4"], r: ["#ffb0a0", "#a8352a", "#ff7a6b"], o: ["#ffd08a", "#a8501c", "#ff9a4d"] };
let iconSeq = 0;
export function icon(g, h) {
  const [a, b, glow] = HUES[h], id = "hi" + ++iconSeq;
  return `<svg class="hic" viewBox="-40 -40 80 80" aria-hidden="true" style="--glow:${glow}66"><defs><radialGradient id="${id}" cx=".35" cy=".3"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="#05070d"/></radialGradient></defs>`
    + `<ellipse cx="0" cy="3" rx="37" ry="11" fill="none" stroke="${glow}" stroke-opacity=".45" stroke-width="1.2" transform="rotate(-18)"/>`
    + `<circle r="25" fill="url(#${id})"/><circle r="25" fill="none" stroke="${a}" stroke-opacity=".5"/>`
    + `<g fill="${a}"><circle cx="-33" cy="-22" r="1.2"/><circle cx="32" cy="24" r="1.6"/><circle cx="30" cy="-28" r=".9"/><circle cx="-28" cy="30" r="1"/></g>`
    + `<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="scale(1.05)">${G[g]}</g>`
    + `<path d="M-37 -2a37 11 0 0 0 74 6" fill="none" stroke="${glow}" stroke-width="1.6" transform="rotate(-18)" opacity=".8"/></svg>`;
}

// [icon, hue, title, description, link text, tab, target selector or guide page, search words]
// target "g:<page>" opens that guide page; "#id" / "[data-act=…]" scrolls to that button and makes it glow
export const TODO = [
  ["trash", "b", "ลบรูป / เครื่องเต็ม", "ลบรูป success · fail · ถังขยะ · ล้างแคช ดูพื้นที่ก่อนหลัง", "ไปหน้า ลบข้อมูล", "data", "", "ลบ รูป เต็ม พื้นที่ success fail ถังขยะ แคช delete"],
  ["bolt", "g", "เตรียมเครื่องใหม่ / เคลียร์เครื่อง", "ตั้งเครื่องใหม่ทั้งหมด · เคลียร์เครื่อง · ⚡ จัดการด่วน", "ไปหน้า เครื่อง › ตั้งเครื่องใหม่", "device", "[data-act=quickSetup]", "ตั้งเครื่องใหม่ เคลียร์ จัดการด่วน setup ใหม่"],
  ["lock", "p", "ล็อกออกงาน / ปลดล็อก", "ล็อกเครื่องก่อนแจก · ปลดล็อก+รีสตาร์ต · พัก Settings", "ไปหน้า แอป › ล็อก", "apps", "#lockCard", "ล็อก ปลดล็อก lock settings ออกงาน"],
  ["apps", "t", "ลง / อัปเดตแอป", "Flash Kit · ลง APK · อัปเดตให้ทั้งกลุ่ม", "ไปหน้า ตั้งค่า › Flash Kit", "setup", "[data-act=flashSelected]", "แอป ลง อัปเดต flash kit apk ติดตั้ง"],
  ["wifi", "b", "ต่อ Wi-Fi + ล็อกอิน Wi-Fi", "ต่อทั้งกลุ่ม · ใส่ User/Password หน้าล็อกอินให้เอง", "ไปหน้า Wi-Fi", "wifi", "", "wifi ไวไฟ เน็ต ล็อกอิน wi-fi"],
  ["phone", "o", "ดู / ตั้งชื่อ / หาเครื่องนี้", "รุ่น แบต พื้นที่ · ตั้งชื่อเครื่อง · กะพริบหาเครื่อง · ดูหน้าจอสด", "ไปหน้า เครื่อง", "device", "", "ดู ข้อมูล ชื่อ หา แบต หน้าจอสด"],
  ["user", "p", "ใส่บัญชี Google", "ใส่ให้อัตโนมัติ (ไม่เก็บรหัส) หรือเพิ่มเองทีละเครื่อง", "ไปหน้า เครื่อง › บัญชี", "device", "[data-act=googleSetup]", "google บัญชี gmail frp"],
  ["image", "t", "ส่งรูปเป็นภาพพื้นหลัง", "ตั้ง wallpaper ให้หลายเครื่องพร้อมกัน", "ไปหน้า เครื่อง", "device", "[data-act=wall]", "ภาพพื้นหลัง wallpaper รูปหน้าจอ"],
  ["book", "g", "ดูประวัติ / ทะเบียนเครื่อง", "ใครทำอะไรเมื่อไร · เครื่องไหนล็อกอยู่ · ดาวน์โหลด CSV", "ไปหน้า ประวัติ", "records", "", "ประวัติ ทะเบียน csv excel"],
];
// same as TODO plus a bar colour: r = serious, o = medium, b = light, t = guide
export const PROB = [
  ["wrench", "r", "เครื่องค้างโลโก้ Flash / ดำค้าง", "หลังล็อกแล้วเปิดไม่ติด · ปุ่ม 🛠 ซ่อมเครื่องค้างโลโก้", "ไปที่ปุ่มซ่อม", "apps", "[data-act=bootFix]", "ค้างโลโก้ โลโก้ ดำ เปิดไม่ติด boot"],
  ["usb", "r", "เสียบสายแล้วเว็บไม่เจอเครื่อง", "เช็กสาย · Allow บนเครื่อง · ต่อทุกเครื่องที่เคยอนุญาต", "ดูวิธีแก้", "guide", "g:fix", "ต่อไม่ได้ ไม่เจอ สาย usb allow เชื่อมต่อ"],
  ["kb", "o", "แป้นพิมพ์ไม่ขึ้น (มีแต่ไมค์)", "เปิดแป้นพิมพ์บนจอให้", "ไปที่ปุ่มแก้แป้นพิมพ์", "device", "[data-act=keyboard]", "แป้นพิมพ์ คีย์บอร์ด keyboard ไมค์"],
  ["net", "o", "ต่อ Wi-Fi แล้วแต่ไม่มีเน็ต", "เช็กสถานะ · ล็อกอินหน้า Wi-Fi อีกครั้ง", "ไปหน้า Wi-Fi", "wifi", "[data-act=wifiStatus]", "เน็ต ไม่มีเน็ต wifi ไวไฟ internet"],
  ["shield", "o", "เครื่องหลุดล็อก / เจอแอปห้ามใช้", "ล็อกใหม่ · ถอนแอปห้ามใช้จากทุกเครื่อง", "ไปหน้า แอป", "apps", "#bannedCard", "หลุดล็อก แอปห้าม ต้องห้าม tiktok เกม"],
  ["power", "b", "เครื่องไม่ตอบสนอง / ต้องรีสตาร์ต", "รีสตาร์ต · รีสตาร์ตแอป Flash · เข้า Recovery · รีเซ็ต", "ไปหน้า เครื่อง", "device", "[data-act=reboot]", "รีสตาร์ต รีบูต ค้าง ไม่ตอบสนอง recovery รีเซ็ต"],
  ["pin", "b", "หาเครื่องไม่เจอ", "สั่งให้จอกะพริบ + สั่น + แจ้งเตือน", "ไปที่ปุ่ม หาเครื่องนี้", "device", "[data-act=findDev]", "หา หาย หาเครื่อง find"],
  ["image", "b", "หน้าโฮมหาย เหลือแต่ภาพพื้นหลัง", "ไม่มีไอคอน · วิธีเปิดหน้าหลักคืน", "ดูวิธีแก้", "guide", "g:power", "หน้าโฮม ไอคอนหาย ภาพพื้นหลัง home"],
  ["book", "t", "เจอข้อความแปลก / ส่งไอที", "คู่มือแก้ error ภาษาไทย · บันทึก log ส่งไอที", "ไปที่ปุ่ม log", "device", "[data-act=logcat]", "error ข้อความ log ไอที it คู่มือ"],
];
const BAR = { r: "#ff7a6b", o: "#ff9a4d", b: "#5aa8f0", t: "#4fd6b4" };

/** Draw the two tile groups into #homeTodo / #homeProb; go(tab, target) does the navigation */
export function renderTiles(go) {
  const make = (row, prob) => {
    const [g, h, title, desc, link, tab, target, words] = row;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "htile";
    if (prob) b.style.setProperty("--bar", BAR[h]);
    b.dataset.words = (title + " " + desc + " " + words).toLowerCase();
    b.innerHTML = icon(g, h);
    const t = document.createElement("div");
    const tt = document.createElement("div"); tt.className = "ht"; tt.textContent = title;
    const td = document.createElement("div"); td.className = "hd"; td.textContent = desc;
    const tg = document.createElement("div"); tg.className = "hgo"; tg.textContent = link + " →";
    t.append(tt, td, tg); b.append(t);
    b.addEventListener("click", () => go(tab, target));
    return b;
  };
  document.getElementById("homeTodo").replaceChildren(...TODO.map((r) => make(r, false)));
  document.getElementById("homeProb").replaceChildren(...PROB.map((r) => make(r, true)));
}

/** Search box: hide tiles that do not contain every typed word */
export function filterTiles(text) {
  const words = String(text || "").toLowerCase().replace(/[-\s]+/g, " ").trim().split(" ").filter(Boolean);
  let shown = 0;
  document.querySelectorAll("#tab-home .htile").forEach((b) => {
    const hay = b.dataset.words.replace(/-/g, " ");
    const ok = words.every((w) => hay.includes(w));
    b.hidden = !ok; if (ok) shown++;
  });
  for (const id of ["homeTodo", "homeProb"]) {
    const box = document.getElementById(id);
    const sec = box.previousElementSibling;
    const any = [...box.children].some((c) => !c.hidden);
    box.hidden = !any; if (sec) sec.hidden = !any;
  }
  document.getElementById("homeNone").hidden = shown > 0;
}
