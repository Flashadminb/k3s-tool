// Tells a page that has been open since before the last update that a newer one is online (owner's order 2026-12-29: twice a new button
// "was not there", because the page was still the old one). It never reloads by itself: somebody may be in the middle of adding devices.
// build.mjs writes one number into the pages, scripts/make-site.mjs puts the same number into version.txt. That file is public and holds
// nothing else, so a look costs one request and no database. It changes only when the code does, not with a change of documents.
const EVERY = 10 * 60e3, GAP = 2 * 60e3, LATER = 60 * 60e3, ID = /^[0-9a-f]{12}$/;
const CSS = `.top.nv{position:relative;padding-bottom:66px}#newVer{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;min-height:52px;display:flex;align-items:center;justify-content:center;gap:8px 14px;padding:6px 14px;border:1px solid #ffd24a;border-radius:14px;background:#2a1f05;color:#ffe9b0;font-size:17px;line-height:1.35}
#newVer button{min-height:0;padding:7px 16px;border-radius:10px;border:1px solid #ffd24a;background:transparent;color:#ffe9b0;font:inherit;cursor:pointer;white-space:nowrap}#newVer button.go{background:#ffd24a;color:#1c1400;font-weight:700}
@media(max-width:980px){.top.nv{padding-bottom:0;flex-wrap:wrap}#newVer{position:static;flex:1 1 100%;order:9;flex-wrap:wrap}}`;

/** busy(): what a reload would interrupt, in words · "" = nothing */
export function watchVersion({ el, busy, confirmBox }) {
  const meta = document.querySelector('meta[name="idt-build"]'), mine = meta ? meta.content : "", top = document.querySelector(".top");
  if (!ID.test(mine) || !/^http/.test(location.protocol) || !top) return;
  let asked = Date.now(), quiet = 0, bar = null;
  const hide = () => { bar.remove(); bar = null; top.classList.remove("nv"); quiet = Date.now() + LATER; };
  const reload = async () => {
    const b = busy();
    if (!b || (await confirmBox(`${b}\nรีเฟรชตอนนี้งานจะหยุดกลางทาง รีเฟรชเลยไหม?`))) location.reload();
  };
  const show = () => {
    if (!document.getElementById("newVerCss")) document.head.append(el("style", { id: "newVerCss", text: CSS }));
    bar = el("div", { id: "newVer", role: "status" }, el("span", { text: "🆕 เว็บมีรุ่นใหม่ กดรีเฟรชเพื่อใช้" }), el("button", { class: "go", id: "newVerGo", text: "รีเฟรช", onclick: reload }), el("button", { id: "newVerLater", text: "ไว้ก่อน", title: "เตือนอีกทีใน 1 ชั่วโมง", onclick: hide }));
    top.classList.add("nv"); top.append(bar);
  };
  const look = async () => {
    if (bar || document.hidden || Date.now() < quiet || Date.now() - asked < GAP) return;
    asked = Date.now();
    try {
      const r = await fetch("version.txt", { cache: "no-store" }), v = r.ok ? (await r.text()).trim() : "";
      if (!bar && ID.test(v) && v !== mine) show();
    } catch (e) { /* no internet right now: the next look will do */ }
  };
  setInterval(look, EVERY);
  document.addEventListener("visibilitychange", look);      // back at this tab
}
