// اهتزاز عند تسجيل الحضور أو الدفع.
// أندرويد: navigator.vibrate. آيفون (Safari 17.4 فأحدث): نبضة لمس عبر مفتاح تبديل مخفي (محاولة قد لا تعمل على كل الأجهزة).
(function () {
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
  // "ok": نبضتان قصيرتان (تم التسجيل). "warn": نبضة طويلة (مسجل من قبل / كود غير موجود).
  window.haptic = function (kind) {
    const warn = kind === "warn";
    if (navigator.vibrate) { navigator.vibrate(warn ? [260] : [70, 50, 70]); return; }
    ios(); if (!warn) setTimeout(ios, 130);
  };
})();
