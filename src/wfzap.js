// A device that has just come into the wireless page gets a thin yellow "electric" line from the middle box: all the time
// while it is on the cable, and for a few seconds when it is back after a dropped link. Then the usual line again.
import { wayTo, round } from "./wffind.js";
export const BACK_MS = 8000;          // how long the line runs for a device that came back by itself
const NS = "http://www.w3.org/2000/svg";
const still = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const back = new Map();               // serial -> until when; 0 = not seen on the screen yet, the time has not started
let timer = 0;
/** a dropped wireless device is connected again */
export const cameBack = (serial) => back.set(serial, 0);
export const forget = (serial) => back.delete(serial);
/** "cable" | "back" | "" for one card. The time of "back" starts when the card can be seen; redraw() is called when it is over */
export function zapOf(serial, cable, seen, redraw) {
  if (cable) { back.delete(serial); return "cable"; }
  let until = back.get(serial);
  if (until === undefined) return "";
  if (!until && seen) { back.set(serial, (until = Date.now() + BACK_MS)); setTimeout(redraw, BACK_MS + 50); }
  if (until && Date.now() >= until) { back.delete(serial); return ""; }
  return "back";
}
/** the card itself: yellow edge and a small word beside its name */
export function zapMark(card, kind) {
  card.classList.toggle("zap", !!kind);
  let tag = card.querySelector(".wfzap");
  if (!kind || card.querySelector(".wfnew")) return tag && tag.remove();
  if (!tag) { tag = document.createElement("em"); tag.className = "wfzap"; card.querySelector(".nm").append(tag); }
  tag.textContent = kind === "cable" ? "⚡เสียบสาย" : "⚡กลับมา";
}
/** the same path, shaken a little: what makes it look like electricity */
function jag(line) {
  const len = line.getTotalLength(), n = Math.ceil(len / 9); let d = "";
  for (let i = 0; i <= n; i++) {
    const s = len * i / n, a = line.getPointAtLength(s), b = line.getPointAtLength(Math.min(len, s + 1)), dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1, k = i && i < n ? (Math.random() - .5) * 6 : 0;
    d += (i ? "L" : "M") + (a.x - dy / m * k).toFixed(1) + " " + (a.y + dx / m * k).toFixed(1);
  }
  return d;
}
function shake() {
  const all = document.querySelectorAll("#wfNet path.bolt");
  if (!all.length) { clearInterval(timer); timer = 0; return; }
  if (!document.hidden) for (const p of all) p.setAttribute("d", jag(p.previousSibling));
}
/** hub, mid, card: rectangles of the middle box, of the column it stands in and of the card. The way runs in the gaps between the cards */
export function zapLine(svg, serial, hub, mid, card) {
  const d = round(wayTo({ ...hub, L: mid.l, R: mid.r }, card, 8));
  const path = (cls) => { const p = document.createElementNS(NS, "path"); p.setAttribute("class", "zl " + cls); p.setAttribute("d", d); p.dataset.s = serial; svg.append(p); return p; };
  const base = path("base"), bolt = path("bolt");
  if (still()) return;
  bolt.setAttribute("d", jag(base));
  const run = path("run"), len = base.getTotalLength(), a = document.createElementNS(NS, "animate");
  run.setAttribute("stroke-dasharray", "26 " + (len + 26));
  for (const [k, v] of [["attributeName", "stroke-dashoffset"], ["from", "26"], ["to", String(-len)], ["dur", "0.9s"], ["repeatCount", "indefinite"]]) a.setAttribute(k, v);
  run.append(a);
  if (!timer) timer = setInterval(shake, 80);
}
