// AP floor plan (Tracker > 🗺 แผนที่ AP): where each Wi-Fi access point hangs in the hub.
// When Flash IT answers "the device is on 21AP14", type the number and the page shows the spot.
// Names and rough positions only (read off IT's AP map). No MAC / IP here: this file is public code.
// Coordinates are in a 980 x 540 box, not to scale.

export const PLAN_W = 980, PLAN_H = 540;
const T = "แถวบน", M = "แถวกลาง", B = "แถวล่าง", L = "ฝั่งซ้าย", R = "ฝั่งขวา", A = "มุมซ้ายล่าง";

// id: "1".."22" or "MEET" / "OFFICE" · x,y: dot position · g: group label · note: short hint shown on the card
export const APS = [
  { id: "1", x: 124, y: 327, g: L, note: "ช่วงล่างของฝั่งซ้าย ใกล้ห้องประชุม" },
  { id: "2", x: 132, y: 220, g: L, note: "ช่วงกลางของฝั่งซ้าย" },
  { id: "3", x: 136, y: 88, g: L, note: "ช่วงบนของฝั่งซ้าย ใกล้มุมซ้ายบน" },
  { id: "4", x: 179, y: 33, g: T, note: "แถวบน ซ้ายสุด" },
  { id: "5", x: 316, y: 33, g: T },
  { id: "6", x: 430, y: 33, g: T },
  { id: "7", x: 555, y: 33, g: T, note: "แถวบน ตรงกลาง (เหนือลูกศร PVC 11M)" },
  { id: "8", x: 708, y: 33, g: T },
  { id: "9", x: 853, y: 33, g: T, note: "แถวบน ขวาสุด" },
  { id: "10", x: 257, y: 162, g: M, note: "แถวกลาง ซ้ายสุด" },
  { id: "11", x: 403, y: 161, g: M },
  { id: "12", x: 573, y: 161, g: M, note: "แถวกลาง ใกล้ลูกศร PVC 11M" },
  { id: "13", x: 743, y: 151, g: M, note: "แถวกลาง ขวาสุด" },
  { id: "14", x: 222, y: 420, g: B, note: "แถวล่าง ซ้ายสุด" },
  { id: "15", x: 347, y: 421, g: B },
  { id: "16", x: 485, y: 421, g: B },
  { id: "17", x: 622, y: 421, g: B },
  { id: "18", x: 766, y: 421, g: B, note: "แถวล่าง ใกล้ลูกศร PVC 216M" },
  { id: "19", x: 930, y: 95, g: R, note: "ฝั่งขวา ช่วงบน" },
  { id: "20", x: 929, y: 198, g: R, note: "ฝั่งขวา ช่วงกลางบน" },
  { id: "21", x: 933, y: 294, g: R, note: "ฝั่งขวา ช่วงกลางล่าง" },
  { id: "22", x: 931, y: 419, g: R, note: "มุมขวาล่าง" },
  { id: "MEET", x: 42, y: 420, g: A, label: "ห้องประชุม", short: "ปช", note: "ห้องประชุม (มุมซ้ายล่าง)" },
  { id: "OFFICE", x: 175, y: 478, g: A, label: "ออฟฟิศ Front/Admin", short: "ออ", note: "ออฟฟิศ Front / Admin (มุมซ้ายล่าง)" },
];
// landmarks printed on IT's map (arrows on the floor), drawn faint so the plan can be matched with the real floor
export const MARKS = [{ x: 485, y: 205, t: "PVC 11M", up: true }, { x: 705, y: 500, t: "PVC 216M", up: true }];

/** "21AP14" for 14, "21AP MEETING ROOM" for MEET ... what IT calls it */
export function apName(ap) { return /^\d+$/.test(ap.id) ? "21AP" + ap.id : ap.id === "MEET" ? "21AP MEETING ROOM" : "21AP OFFICE FRONTS ADMIN"; }
export const apTitle = (ap) => (/^\d+$/.test(ap.id) ? "AP " + ap.id : ap.label);
export const apDot = (ap) => (/^\d+$/.test(ap.id) ? ap.id : ap.short);

/** read what IT wrote: "21AP14", "AP 14 / AP15", "เกาะ AP14 อยู่", "ห้องประชุม", a bare "14" → the matching APs (no duplicates, in order) */
export function parseAps(raw) {
  const s = String(raw || "");
  const out = [], add = (id) => { const ap = APS.find((a) => a.id === id); if (ap && !out.includes(ap)) out.push(ap); };
  for (const m of s.matchAll(/ap[\s_-]*0*(\d{1,2})(?!\d)/gi)) add(String(+m[1]));
  if (/meet|ประชุม/i.test(s)) add("MEET");
  if (/office|ออฟฟิศ|front|admin|แอดมิน/i.test(s)) add("OFFICE");
  if (!out.length) {
    const bare = s.trim().match(/^0*(\d{1,2})$/);          // just the number
    if (bare) add(String(+bare[1]));
    else for (const m of s.matchAll(/(?<![\d:.])0*(\d{1,2})(?![\d:.])/g)) add(String(+m[1]));   // numbers inside a sentence, never a MAC / IP
  }
  return out;
}

/** the n nearest other APs */
export function nearest(ap, n = 2) {
  return APS.filter((a) => a !== ap).map((a) => [a, Math.hypot(a.x - ap.x, a.y - ap.y)]).sort((p, q) => p[1] - q[1]).slice(0, n).map((p) => p[0]);
}
/** "แถวล่าง · ตัวที่ 1 จาก 6 (ซ้าย→ขวา)" */
export function whereIs(ap) {
  const same = APS.filter((a) => a.g === ap.g);
  const vertical = ap.g === L || ap.g === R;
  same.sort((p, q) => (vertical ? p.y - q.y : p.x - q.x));
  return `${ap.g} · ตัวที่ ${same.indexOf(ap) + 1} จาก ${same.length} (${vertical ? "บน→ล่าง" : "ซ้าย→ขวา"})`;
}
