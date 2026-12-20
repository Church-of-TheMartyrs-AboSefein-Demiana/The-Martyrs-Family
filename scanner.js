// إعداد موحّد وأسرع لقارئ QR: يقرأ QR فقط، ويستخدم القارئ الأصلي في المتصفح لو متاح،
// ويفحص مربعًا أكبر قليلًا بدون قلب الصورة (أسرع في القراءة)
async function startQrScanner(elementId, onDecode) {
  let s;
  try {
    s = new Html5Qrcode(elementId, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], experimentalFeatures: { useBarCodeDetectorIfSupported: true }, verbose: false });
  } catch (e) { s = new Html5Qrcode(elementId); }
  await s.start({ facingMode: "environment" }, {
    fps: 15, disableFlip: true,
    qrbox: (w, h) => { const m = Math.floor(Math.min(w, h) * 0.75); return { width: m, height: m }; }
  }, onDecode, () => {});
  return s;
}
