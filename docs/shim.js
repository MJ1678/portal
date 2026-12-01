/* จำลอง google.script.run / url / history ด้วย fetch() ไปยัง Apps Script Web App (สร้างโดย build-pages.js) */
(function () {
  function call(fn, args) {
    const api = window.PORTAL_API;
    if (!api || /PASTE/.test(api)) return Promise.reject(new Error('ยังไม่ได้ตั้งค่า URL ของ Web App ในไฟล์ config.js'));
    // ใช้ text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง CORS preflight (Apps Script ตอบ OPTIONS ไม่ได้)
    return fetch(api, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: fn, args: args }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.error) || 'เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง');
        var res = j.result;
        // QR Code ของพอร์ทัลควรชี้ไปที่หน้าเว็บนี้ ไม่ใช่ URL ของ Apps Script
        if (fn === 'getSettings' && res && !res.error) res.appUrl = location.origin + location.pathname;
        return res;
      });
  }
  function runner(ok, no) {
    return new Proxy({}, { get: function (_, name) {
      if (name === 'withSuccessHandler') return function (f) { return runner(f, no); };
      if (name === 'withFailureHandler') return function (f) { return runner(ok, f); };
      return function () {
        var args = Array.prototype.slice.call(arguments);
        call(String(name), args).then(
          function (r) { if (ok) ok(r); },
          function (e) { if (no) no(e); else console.error(e); });
      };
    } });
  }
  window.google = { script: {
    run: runner(null, null),
    url: { getLocation: function (cb) { cb({ hash: location.hash.replace(/^#/, ''), parameter: {} }); } },
    history: { replace: function (s, t, q) { try { history.replaceState(null, '', location.pathname + location.search + (q ? '#' + q : '')); } catch (e) {} } }
  } };
})();
