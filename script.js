const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const pad = n => String(n).padStart(2, "0");
const now = new Date();
$("today").textContent = now.toLocaleDateString("ar-EG-u-nu-latn", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

const tn = localStorage.getItem("tname"); if (tn) $("today").textContent += " · " + tn;
let token = localStorage.getItem("token") || "";
let scanner = null, lastName = "", lastTime = 0, busy = false;
let present = [], roster = [], tab = "p";
const pending = new Map(); // أكواد سُجّلت على الشاشة وما زال الحفظ جاريًا في الخلفية
let rt = null;
const isThu = () => new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", weekday: "short" }).format(new Date()) === "Thu";
const mergePending = () => pending.forEach((e, c) => { if (!present.some(x => x.code === c)) present.push(e); });
const bdi = s => { const b = document.createElement("bdi"); b.textContent = s; return b; };
let confirmCode = null;
const api = p => fetch(SCRIPT_URL + "?" + new URLSearchParams(p)).then(r => r.json());

function show(text, type) { $("res").className = "msg " + type; $("res").textContent = text; }
const fmt12 = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); if (!m) return t || ""; const h = +m[1]; return ((h % 12) || 12) + ":" + m[2] + " " + (h < 12 ? "ص" : "م"); };
function beep() { haptic("ok"); }

function extractCode(text) {
  const m = text.match(/entry\.473650946=(\d+)/) || text.match(/^\s*(\d{4,8})\s*$/);
  return m ? m[1] : null;
}

// ----- today's list (from the server, so it matches every teacher's scans) -----
async function loadData() {
  try {
    const [t, r] = await Promise.all([api({ action: "today", token }), api({ action: "list", token })]);
    if (t.status === "badtoken" || r.status === "badtoken") return logout();
    present = (t.list || []).filter(x => !removing.has(x.code)); mergePending(); roster = r.children || [];
    const cur = $("fcls").value;
    $("fcls").innerHTML = ""; $("fcls").append(new Option("كل الفصول", ""));
    [...new Set(roster.map(k => k.cls).filter(Boolean))].forEach(c => $("fcls").append(new Option(c, c)));
    $("fcls").value = cur; draw();
  } catch (e) { draw(); }
}
async function refreshToday() {
  try { const t = await api({ action: "today", token }); if (t.status === "ok") { present = (t.list || []).filter(x => !removing.has(x.code)); mergePending(); draw(); } } catch (e) {}
}
function draw() {
  const q = $("fq").value.trim().toLowerCase(), c = $("fcls").value, box = $("plist");
  const codes = new Set(present.map(x => x.code));
  const match = k => (!c || k.cls === c) && (!q || String(k.name).toLowerCase().includes(q));
  const pl = present.filter(match).sort((a, b) => (a.time < b.time ? 1 : -1));
  const nl = roster.filter(k => !codes.has(k.code)).filter(match);
  $("tP").textContent = "✅ حاضرون (" + pl.length + ")"; $("tU").textContent = "لم يحضروا بعد (" + nl.length + ")";
  $("tP").className = "sm" + (tab === "p" ? "" : " sec"); $("tU").className = "sm" + (tab === "u" ? "" : " sec");
  box.textContent = "";
  if (tab === "p") {
    if (!pl.length) return box.append(el("div", "empty", present.length ? "لا توجد نتائج" : "لا أحد بعد"));
    pl.forEach(x => {
      const r = el("div", "row"), t = el("div", "", x.name);
      const m = el("div", "meta"); if (x.cls) m.append(bdi(x.cls), " · "); m.append("⏰ " + fmt12(x.time)); t.append(m);
      if (confirmCode === x.code) {
        const yes = el("button", "sm sec danger", "إزالة"), no = el("button", "sm sec", "إبقاء"), g = el("div", "btns"); g.style.marginTop = "0";
        yes.onclick = () => undo(x); no.onclick = () => { confirmCode = null; draw(); };
        g.append(yes, no); r.append(t, g);
      } else {
        const b = el("button", "sm sec danger", "تراجع"); b.onclick = () => { confirmCode = x.code; draw(); };
        r.append(t, b);
      }
      box.append(r);
    });
  } else {
    if (!nl.length) return box.append(el("div", "empty", !roster.length ? "لا يوجد طلاب" : roster.some(k => !codes.has(k.code)) ? "لا توجد نتائج" : "الجميع حاضرون ✓"));
    nl.forEach(k => {
      const r = el("div", "row"), t = el("div", "", k.name), b = el("button", "sm", "✓ تسجيل حضور");
      t.append(el("div", "meta", k.cls || ""));
      b.onclick = async () => { b.disabled = true; b.textContent = "..."; const ok = await record(k.code, true); if (!ok) { b.disabled = false; b.textContent = "✓ تسجيل حضور"; } };
      r.append(t, b); box.append(r);
    });
  }
}
// إزالة فورية: الصف يختفي حالًا والحفظ يتم في الخلفية (ويرجع الصف لو فشل الحفظ)
const removing = new Set();
async function undo(x) {
  if (pending.has(x.code)) { confirmCode = null; draw(); return show("ما زال الحفظ جاريًا. انتظر ثانية ثم أعد المحاولة", "err"); }
  confirmCode = null; removing.add(x.code);
  present = present.filter(p => p.code !== x.code); lastName = ""; show("تمت الإزالة: " + x.name, "ok"); draw();
  const v = document.querySelector("#reader video"); if (v && v.paused) v.play().catch(() => {});
  try {
    const d = await api({ action: "unscan", token, code: x.code });
    if (d.status === "badtoken") return logout();
    if (d.status !== "ok" && d.status !== "bad") throw new Error("fail");
    removing.delete(x.code); refreshToday();
  } catch (e) {
    removing.delete(x.code);
    if (!present.some(p => p.code === x.code)) present.push(x);
    show("تعذرت الإزالة. حاول مرة أخرى", "err"); draw(); refreshToday();
  }
}

function onScan(text) { const code = extractCode(text); if (!code) return show("هذا ليس كودًا", "err"); return record(code, false); }
// تسجيل حضور بالكود (من الكاميرا، أو كتابة الكود، أو زر بجانب اسم الطفل)
// يوم الخميس: التسجيل يظهر فورًا (الاسم موجود عندنا في القائمة) ويُحفظ في الخلفية، فيمكن مسح أكثر من طفل بدون انتظار.
function record(code, manual) {
  if (SCRIPT_URL.includes("PASTE_YOUR")) { show("لم يتم تحديث config.js برابط السكريبت", "err"); return false; }
  if (!manual && code === lastName && Date.now() - lastTime < 3000) return false;
  lastName = code; lastTime = Date.now();
  const k = roster.find(x => x.code === code);
  if (roster.length && !k) { haptic("warn"); show("الكود غير موجود في القائمة", "err"); return false; }
  if (present.some(x => x.code === code)) { haptic("warn"); show((k ? k.name : "الطفل") + " تم تسجيله اليوم بالفعل", "ok"); return false; }
  if (pending.has(code)) return false;
  return k && isThu() ? fast(k) : slow(code);
}
function fast(k) {
  const n = new Date(), e = { code: k.code, name: k.name, cls: k.cls || "", time: pad(n.getHours()) + ":" + pad(n.getMinutes()), by: tn || "" };
  pending.set(k.code, e); present.push(e);
  beep(); show("✓ تم التسجيل: " + k.name + (k.cls ? " – " + k.cls : ""), "ok"); draw();
  send(k, 0); return true;
}
function failed(k, text) { pending.delete(k.code); present = present.filter(x => x.code !== k.code); lastName = ""; haptic("warn"); show(text, "err"); draw(); }
async function send(k, tries) {
  let d;
  try { d = await api({ token, code: k.code }); }
  catch (e) { if (tries < 2) { await new Promise(r => setTimeout(r, 1500)); return send(k, tries + 1); } return failed(k, "لم يُحفظ حضور " + k.name + ". تأكد من الإنترنت وسجّله مرة أخرى"); }
  if (d.status === "ok") { pending.delete(k.code); later(); }
  else if (d.status === "dup") { pending.delete(k.code); show(k.name + " كان مسجلًا بالفعل", "ok"); later(); }
  else if (d.status === "badtoken") { show("انتهت الجلسة. سجّل الدخول مرة أخرى", "err"); logout(); }
  else if (d.status === "notthursday") failed(k, "تسجيل الحضور متاح أيام الخميس فقط");
  else if (d.status === "unknown") failed(k, "الكود غير موجود في القائمة");
  else if (tries < 2) { await new Promise(r => setTimeout(r, 1500)); send(k, tries + 1); }
  else failed(k, "حدث خطأ ولم يُحفظ حضور " + k.name + ". سجّله مرة أخرى");
}
// مزامنة القائمة مع باقي الخدام بعد توقف المسح (بدون طلب بعد كل مسح)
function later() { clearTimeout(rt); rt = setTimeout(() => { if (!pending.size) refreshToday(); }, 2000); }
// الطريق البطيء (غير يوم الخميس أو قبل تحميل القائمة): ننتظر رد السكريبت
async function slow(code) {
  if (busy) return false; busy = true; let ok = false;
  try {
    const d = await api({ token, code });
    const who = d.name ? d.name + (d.cls ? " – " + d.cls : "") : "";
    if (d.status === "ok") {
      beep(); show("✓ تم التسجيل: " + who, "ok");
      if (!present.some(x => x.code === code)) present.push({ code, name: d.name, cls: d.cls || "", time: pad(new Date().getHours()) + ":" + pad(new Date().getMinutes()), by: tn || "" });
      draw(); later(); ok = true;
    }
    else if (d.status === "dup") { haptic("warn"); show(who + " تم تسجيله اليوم بالفعل", "ok"); }
    else if (d.status === "unknown") { haptic("warn"); show("الكود غير موجود في القائمة", "err"); }
    else if (d.status === "badtoken") { show("انتهت الجلسة. سجّل الدخول مرة أخرى", "err"); logout(); }
    else if (d.status === "notthursday") show("تسجيل الحضور متاح أيام الخميس فقط", "err");
    else show("حدث خطأ. حاول مرة أخرى", "err");
  } catch (e) { show("تأكد من الإنترنت وحاول مرة أخرى", "err"); }
  busy = false; return ok;
}
$("mcGo").onclick = async () => {
  const code = $("mc").value.trim().replace(/\D/g, "");
  if (!code) return show("اكتب كود الطفل", "err");
  $("mcGo").disabled = true; const ok = await record(code, true); $("mcGo").disabled = false;
  if (ok) $("mc").value = "";
};
$("mc").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("mcGo").click(); } };

async function startScanner() {
  loadData();
  try { scanner = await startQrScanner("reader", onScan); }
  catch (e) { show("اسمح للمتصفح باستخدام الكاميرا", "err"); }
}
function logout() { localStorage.removeItem("token"); location.href = "teacher.html"; }
$("tP").onclick = () => { tab = "p"; draw(); }; $("tU").onclick = () => { tab = "u"; draw(); };
$("fcls").onchange = draw; $("fq").oninput = draw;
$("out").onclick = async () => { try { if (scanner) await scanner.stop(); } catch (e) {} location.href = "teacher.html"; };
if (!token) location.href = "teacher.html"; else startScanner();
