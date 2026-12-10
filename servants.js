const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
$("today").textContent = new Date().toLocaleDateString("ar-EG-u-nu-latn", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
let token = localStorage.getItem("token") || "", present = [], roster = [], tab = "u", confirmCode = null, busy = new Set();
const removing = new Set(), marking = new Set();
const api = p => fetch(SCRIPT_URL + "?" + new URLSearchParams(p)).then(r => r.json());
const pad = n => String(n).padStart(2, "0");
const fmt12 = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); if (!m) return t || ""; const h = +m[1]; return ((h % 12) || 12) + ":" + m[2] + " " + (h < 12 ? "ص" : "م"); };
function show(text, type) { $("res").className = "msg " + type; $("res").textContent = text; }
function back() { location.href = "teacher.html"; }
function bad(d) { if (d.status === "badtoken") { localStorage.removeItem("token"); location.href = "teacher.html"; return true; } if (d.status === "forbidden") { show("هذه الصفحة للمسؤولين فقط", "err"); setTimeout(back, 1500); return true; } return false; }
const keep = x => !removing.has(x.code);
async function loadData() {
  try {
    const [t, r] = await Promise.all([api({ action: "servToday", token }), api({ action: "servList", token })]);
    if (bad(t) || bad(r)) return;
    present = (t.list || []).filter(keep).concat([...marking].map(c => roster.find(k => k.code === c)).filter(Boolean).map(k => ({ code: k.code, name: k.name, time: "" })));
    present = present.filter((x, i, a) => a.findIndex(y => y.code === x.code) === i);
    roster = r.servants || []; draw();
  } catch (e) { draw(); }
}
async function refresh() { try { const t = await api({ action: "servToday", token }); if (t.status === "ok") { present = (t.list || []).filter(keep); draw(); } } catch (e) {} }
function draw() {
  const q = $("fq").value.trim().toLowerCase(), box = $("plist"), codes = new Set(present.map(x => x.code));
  const match = k => !q || String(k.name).toLowerCase().includes(q);
  const pl = present.filter(match), nl = roster.filter(k => !codes.has(k.code)).filter(match);
  $("tP").textContent = "✅ حاضرون (" + pl.length + ")"; $("tU").textContent = "لم يحضروا بعد (" + nl.length + ")";
  $("tP").className = "sm" + (tab === "p" ? "" : " sec"); $("tU").className = "sm" + (tab === "u" ? "" : " sec");
  box.textContent = "";
  if (tab === "p") {
    if (!pl.length) return box.append(el("div", "empty", present.length ? "لا توجد نتائج" : "لا أحد بعد"));
    pl.forEach(x => {
      const r = el("div", "row"), t = el("div", "", x.name);
      if (x.time) t.append(el("div", "meta", "⏰ " + fmt12(x.time)));
      if (confirmCode === x.code) {
        const yes = el("button", "sm sec danger", "إزالة"), no = el("button", "sm sec", "إبقاء"), g = el("div", "btns"); g.style.marginTop = "0";
        yes.onclick = () => undo(x); no.onclick = () => { confirmCode = null; draw(); }; g.append(yes, no); r.append(t, g);
      } else { const b = el("button", "sm sec danger", "تراجع"); b.onclick = () => { confirmCode = x.code; draw(); }; r.append(t, b); }
      box.append(r);
    });
  } else {
    if (!nl.length) return box.append(el("div", "empty", !roster.length ? "لا يوجد خدام" : roster.some(k => !codes.has(k.code)) ? "لا توجد نتائج" : "الجميع حاضرون ✓"));
    nl.forEach(k => { const r = el("div", "row"), b = el("button", "sm", "✓ تسجيل حضور"); b.onclick = () => mark(k); r.append(el("div", "", k.name), b); box.append(r); });
  }
}
// الحضور يظهر فورًا ويُحفظ في الخلفية، ويرجع لو فشل
async function mark(k, quiet) {
  marking.add(k.code); present.push({ code: k.code, name: k.name, time: pad(new Date().getHours()) + ":" + pad(new Date().getMinutes()) });
  show("✓ تم التسجيل: " + k.name, "ok"); if (window.haptic) haptic("ok"); draw();
  try {
    const d = await api({ action: "servMark", token, code: k.code }); if (bad(d)) return;
    if (d.status !== "ok" && d.status !== "dup") throw 0;
    marking.delete(k.code); refresh();
  } catch (e) { marking.delete(k.code); present = present.filter(p => p.code !== k.code); show("تعذر التسجيل. حاول مرة أخرى", "err"); draw(); }
}
async function undo(x) {
  confirmCode = null; removing.add(x.code); present = present.filter(p => p.code !== x.code); show("تمت الإزالة: " + x.name, "ok"); draw();
  try {
    const d = await api({ action: "servUnmark", token, code: x.code }); if (bad(d)) return;
    if (d.status !== "ok" && d.status !== "bad") throw 0;
    removing.delete(x.code); refresh();
  } catch (e) { removing.delete(x.code); if (!present.some(p => p.code === x.code)) present.push(x); show("تعذرت الإزالة. حاول مرة أخرى", "err"); draw(); }
}
// ----- مسح الكود بالكاميرا أو كتابته -----
let scanner = null, lastCode = "", lastT = 0;
const extract = t => { const m = String(t).trim().match(/^S\d{3,}$/i); return m ? m[0].toUpperCase() : null; };
async function byCode(text, manual) {
  const code = extract(text); if (!code) { if (window.haptic) haptic("warn"); return show("هذا ليس كود خادم", "err"); }
  if (!manual && code === lastCode && Date.now() - lastT < 4000) return; lastCode = code; lastT = Date.now();
  const k = roster.find(x => x.code === code); if (!k) { if (window.haptic) haptic("warn"); return show("الكود غير موجود في القائمة", "err"); }
  if (present.some(x => x.code === code)) { if (window.haptic) haptic("warn"); return show(k.name + " تم تسجيله اليوم بالفعل", "ok"); }
  mark(k); return true;
}
$("mcGo").onclick = async () => { const ok = await byCode($("mc").value, true); if (ok) $("mc").value = ""; };
$("mc").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("mcGo").click(); } };
async function startScanner() {
  try { scanner = new Html5Qrcode("reader"); await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 240 }, t => byCode(t, false)); }
  catch (e) { show("اسمح للمتصفح باستخدام الكاميرا", "err"); }
}
$("tP").onclick = () => { tab = "p"; draw(); }; $("tU").onclick = () => { tab = "u"; draw(); };
$("fq").oninput = draw; $("out").onclick = async () => { try { if (scanner) await scanner.stop(); } catch (e) {} back(); };
if (!token) back(); else { loadData(); startScanner(); }
