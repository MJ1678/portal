/* โหลดค่าตั้งค่าหน้าเว็บจาก Apps Script (doGet?boot=1) แล้วจึงเริ่มแอป (สร้างโดย build-pages.js) */
(function () {
  var DEF = {"bgCss":"linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)","defBg":"linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)","blur":"12px","overlay":50,"cardBlur":"6px","cardBg":"rgba(0,0,0,0.20)","footer":"Health, Safety & Environmental","title":"PORTAL","sub":"ศูนย์รวมลิงก์ที่ใช้ในแผนก","banner":null,"version":""};
  function hex(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16); }
  function applyChrome(rgb) { // สีบนสุดของพื้นหลัง (หลังทับฉากหลังมืดแล้ว) -> แถบสถานะ/แถบเบราว์เซอร์ของมือถือ
    var c = '#' + hex(rgb[0]) + hex(rgb[1]) + hex(rgb[2]);
    document.documentElement.style.setProperty('--page-bg', c);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', c);
  }
  function blend(rgb, ov) { var k = ov / 100, d = [6, 10, 12]; return [rgb[0] * (1 - k) + d[0] * k, rgb[1] * (1 - k) + d[1] * k, rgb[2] * (1 - k) + d[2] * k]; }
  function topColor(cssUrl, ov) {
    var base = [13, 31, 26], m = /url\("?([^")]+)"?\)/.exec(cssUrl || '');
    applyChrome(blend(base, ov)); // ค่าเริ่มต้นทันที (ไม่ใช่สีดำ) ระหว่างรอภาพ
    if (!m) return;
    var img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        var nw = img.naturalWidth, nh = img.naturalHeight, va = innerWidth / innerHeight, ia = nw / nh, sx = 0, sy = 0, sw = nw, sh = nh;
        if (va < ia) { sw = nw * va / ia; sx = (nw - sw) / 2; } else { sh = nh * ia / va; sy = (nh - sh) / 2; } // ส่วนของภาพที่มองเห็นจริง (background-size: cover)
        sh = Math.max(1, sh * 0.12); // เฉพาะแถบบนสุด 12%
        var c = document.createElement('canvas'); c.width = 24; c.height = 8;
        var x = c.getContext('2d'); x.drawImage(img, sx, sy, sw, sh, 0, 0, 24, 8);
        var d = x.getImageData(0, 0, 24, 8).data, r = 0, g = 0, b = 0, n = d.length / 4;
        for (var i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        applyChrome(blend([r / n, g / n, b / n], ov));
      } catch (e) {} // อ่านพิกเซลไม่ได้ (เช่น เซิร์ฟเวอร์ภาพไม่อนุญาต CORS) -> คงสีเริ่มต้น
    };
    img.src = m[1];
  }
  function start(b) {
    var st = document.documentElement.style;
    st.setProperty('--dynamic-bg-url', b.bgCss);
    st.setProperty('--blur-val', b.blur);
    st.setProperty('--ov', b.overlay / 100);
    st.setProperty('--card-blur', b.cardBlur);
    st.setProperty('--card-bg', b.cardBg);
    document.getElementById('sub').textContent = b.sub;
    var f = document.getElementById('foot'); f.textContent = b.footer; f.dataset.t = b.footer;
    var v = document.querySelector('footer small'); if (v) v.textContent = 'v' + (b.version || '');
    topColor(b.bgCss, b.overlay);
    window.__BOOT__ = b;
    var s = document.createElement('script'); s.src = 'app.js'; document.body.appendChild(s);
  }
  var api = window.PORTAL_API;
  if (!api || /PASTE/.test(api)) {
    document.getElementById('loader').innerHTML = '<div class="empty">ยังไม่ได้ตั้งค่า URL ของ Web App — แก้ไฟล์ docs/config.js</div>';
    start(DEF); return;
  }
  fetch(api + (api.indexOf('?') < 0 ? '?' : '&') + 'boot=1', { redirect: 'follow' })
    .then(function (r) { return r.json(); })
    .then(function (b) { if (!b || b.error || !b.title) throw new Error('boot'); start(b); })
    .catch(function () { start(DEF); }); // โหลดค่าตั้งค่าไม่ได้ → ใช้ค่าเริ่มต้น แล้วแอปจะแจ้งข้อผิดพลาดตอนโหลดข้อมูลเอง
})();
