// صوت + اهتزاز عند تسجيل الحضور أو الدفع.
//  "ok"   = تكّة نجاح ✓ (نقرة قصيرة ثم نغمة عالية سريعة) + اهتزاز نبضتين
//  "warn" = تكّتان منخفضتان (مسجل من قبل / كود غير موجود) + اهتزاز طويل
// الصوت يُشغَّل بعنصر <audio> (وليس WebAudio) كي يعمل على الآيفون حتى لو كان الجرس على الصامت.
(function () {
  const SR = 22050;
  function synth(kind) {
    const dur = kind === "warn" ? 0.26 : 0.17, n = Math.floor(SR * dur), d = new Float32Array(n);
    const add = (t0, f, amp, tau, clickAmp) => {
      for (let i = Math.floor(t0 * SR); i < n; i++) {
        const t = i / SR - t0; if (t < 0) continue;
        let v = 0;
        if (clickAmp) v += (Math.random() * 2 - 1) * clickAmp * Math.exp(-t / 0.0012);          // نقرة قصيرة
        v += (Math.sin(2 * Math.PI * f * t) * amp + Math.sin(2 * Math.PI * f * 1.5 * t) * amp * 0.35) * Math.min(1, t / 0.002) * Math.exp(-t / tau); // نغمة
        d[i] += v;
      }
    };
    if (kind === "warn") { add(0, 330, 0.55, 0.03, 0.25); add(0.12, 262, 0.55, 0.035, 0.25); }
    else add(0, 1760, 0.5, 0.04, 0.4);
    const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
    return buf;
  }
  const aud = {};
  function get(kind) { return aud[kind] || (aud[kind] = new Audio(URL.createObjectURL(new Blob([synth(kind)], { type: "audio/wav" })))); }
  function play(kind) { try { const a = get(kind); a.muted = false; a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  // الآيفون يسمح بالتشغيل التلقائي فقط بعد أول لمسة: نجهّز الصوت عند أول لمسة في الصفحة
  let unlocked = false;
  function unlock() {
    if (unlocked) return; unlocked = true;
    ["ok", "warn"].forEach(k => { try { const a = get(k); a.muted = true; const p = a.play(); const done = () => { a.pause(); a.currentTime = 0; a.muted = false; }; if (p && p.then) p.then(done).catch(() => { a.muted = false; }); else done(); } catch (e) {} });
  }
  ["pointerdown", "touchend", "click", "keydown"].forEach(ev => document.addEventListener(ev, unlock, { once: true, capture: true }));

  let lab = null;
  function ios() {
    try {
      if (!lab) {
        lab = document.createElement("label"); lab.setAttribute("aria-hidden", "true");
        lab.style.cssText = "position:fixed;left:-100px;top:-100px;opacity:0;pointer-events:none";
        const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); lab.appendChild(i); document.body.appendChild(lab);
      }
      lab.click();
    } catch (e) {}
  }
  window.haptic = function (kind) {
    const warn = kind === "warn";
    play(warn ? "warn" : "ok");
    if (navigator.vibrate) { navigator.vibrate(warn ? [260] : [70, 50, 70]); return; }
    ios(); if (!warn) setTimeout(ios, 130);
  };
  window.haptic.wav = synth;
})();
