/* โหลดค่าตั้งค่าหน้าเว็บจาก Apps Script (doGet?boot=1) แล้วจึงเริ่มแอป (สร้างโดย build-pages.js) */
(function () {
  var DEF = {"bgCss":"linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)","defBg":"linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)","blur":"12px","overlay":50,"cardBlur":"6px","cardBg":"rgba(0,0,0,0.20)","footer":"Health, Safety & Environmental","title":"PORTAL","sub":"ศูนย์รวมลิงก์ที่ใช้ในแผนก","banner":null,"version":""};
  function hex(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16); }
  function hx(rgb) { return '#' + hex(rgb[0]) + hex(rgb[1]) + hex(rgb[2]); }
  function applyChrome(top, edge) { // top = สีบนสุดที่เห็นบนจอ (แถบสถานะ/theme-color) / edge = สีขอบล่างและตอนเลื่อนเกินขอบ (ทั้งคู่หลังทับฉากมืดแล้ว)
    var c = hx(top), e = hx(edge || top), st = document.documentElement.style;
    st.setProperty('--page-bg', c); st.setProperty('--page-edge', e);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', c);
    try { localStorage.setItem('portal.chrome', JSON.stringify([c, e])); } catch (x) {}
  }
  function blend(rgb, ov) { var k = ov / 100, d = [6, 10, 12]; return [rgb[0] * (1 - k) + d[0] * k, rgb[1] * (1 - k) + d[1] * k, rgb[2] * (1 - k) + d[2] * k]; }
  function topColor(cssUrl, ov) {
    var base = [13, 31, 26], m = /url\("?([^")]+)"?\)/.exec(cssUrl || ''), tc = window.PORTAL_TOP_COLOR;
    if (typeof tc === 'string' && /^#[0-9a-f]{6}$/i.test(tc)) { // ตั้งสีแถบด้านบนเองใน config.js (ใช้เมื่อสุ่มสีจากภาพไม่ได้)
      applyChrome([parseInt(tc.slice(1, 3), 16), parseInt(tc.slice(3, 5), 16), parseInt(tc.slice(5, 7), 16)]); window.__topColorState = 'config'; return;
    }
    var dflt = blend(base, ov); window.__topColorState = 'default';
    if (!document.documentElement.style.getPropertyValue('--page-edge')) applyChrome(dflt); // ถ้ามีสีที่จำไว้จากครั้งก่อน ใช้ต่อไปจนกว่าจะสุ่มสีใหม่เสร็จ
    // ค่าเริ่มต้นทันที (ไม่ใช่สีดำ) ระหว่างรอภาพ
    if (!m) return;
    var img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        // #bg ถูกขยายเกินจอบน-ล่างอย่างละ 320px (ดู CSS) จึงคำนวณ cover จากกล่องจริง แล้วสุ่มเฉพาะแถบที่ "มองเห็นบนจอ" ที่ขอบบนและขอบล่าง
        var EXT = 320, nw = img.naturalWidth, nh = img.naturalHeight, W = innerWidth, H = innerHeight + 2 * EXT, k = Math.max(W / nw, H / nh);
        var sliceH = Math.min(140, innerHeight * 0.15), sx = (nw * k - W) / 2 / k, oy = (nh * k - H) / 2 / k;
        function avg(yBox, hBox) {
          var c = document.createElement('canvas'); c.width = 24; c.height = 8;
          var x = c.getContext('2d'); x.drawImage(img, sx, oy + yBox / k, W / k, hBox / k, 0, 0, 24, 8);
          var d = x.getImageData(0, 0, 24, 8).data, r = 0, g = 0, b = 0, n = d.length / 4;
          for (var i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          return blend([r / n, g / n, b / n], ov);
        }
        var t = avg(EXT, 40), bt = avg(EXT + innerHeight - sliceH, sliceH); // บนสุดสุ่มเฉพาะ 40px แรก ให้ใกล้สีขอบจริงที่สุด
        applyChrome(t, [(t[0] + bt[0]) / 2, (t[1] + bt[1]) / 2, (t[2] + bt[2]) / 2]); window.__topColorState = 'sampled';
      } catch (e) { window.__topColorState = 'blocked'; applyChrome(dflt); } // อ่านพิกเซลไม่ได้ (เช่น เซิร์ฟเวอร์ภาพไม่อนุญาต CORS) -> คงสีเริ่มต้น
    };
    img.onerror = function () { window.__topColorState = 'load-failed'; applyChrome(dflt); };
    img.src = m[1];
  }
  function debugPanel() { // เปิดด้วย ?debug=1 : แสดงขนาดจอ/พื้นที่ปลอดภัย/สถานะสีแถบบน เพื่อถ่ายภาพหน้าจอส่งตรวจ
    if (location.search.indexOf('debug=1') < 0) return;
    var p = document.createElement('pre'), probe = document.createElement('div');
    p.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;margin:0;padding:calc(env(safe-area-inset-top) + 4px) 8px 6px;background:rgba(0,0,0,.78);color:#7CFC9A;font:11px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;pointer-events:none';
    probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    function paint() {
      var cs = getComputedStyle(probe), vv = window.visualViewport, bg = document.getElementById('bg'), r = bg ? bg.getBoundingClientRect() : null;
      var ios = (navigator.userAgent.split(' OS ')[1] || '?').split(' ')[0].split('_').join('.'), tcm = document.querySelector('meta[name=theme-color]');
      p.textContent = [
        'iOS ' + ios + ' | navigator.standalone=' + (navigator.standalone === true) + ' | display-mode=' + (matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser'),
        'inner ' + innerWidth + 'x' + innerHeight + ' | screen ' + screen.width + 'x' + screen.height + ' | dpr ' + devicePixelRatio,
        'visual ' + (vv ? Math.round(vv.width) + 'x' + Math.round(vv.height) + ' offsetTop=' + Math.round(vv.offsetTop) : '-'),
        'safe-area T/R/B/L = ' + cs.paddingTop + ' / ' + cs.paddingRight + ' / ' + cs.paddingBottom + ' / ' + cs.paddingLeft,
        '#bg top=' + (r ? Math.round(r.top) : '-') + ' height=' + (r ? Math.round(r.height) : '-'),
        'color-scheme=' + getComputedStyle(document.documentElement).colorScheme + ' | theme-color=' + (tcm ? tcm.content : '-') + ' | page-bg=' + document.documentElement.style.getPropertyValue('--page-bg') + ' | edge=' + document.documentElement.style.getPropertyValue('--page-edge') + ' | sample=' + (window.__topColorState || '-'),
        'viewport=' + document.querySelector('meta[name=viewport]').content
      ].join('\n');
    }
    document.body.appendChild(probe); document.body.appendChild(p); paint();
    addEventListener('resize', paint); setTimeout(paint, 1500); setTimeout(paint, 4000);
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
    var v = document.querySelector('footer small'); if (v) v.textContent = 'v' + "3.6.0"; // แสดงเวอร์ชันของหน้าเว็บชุดนี้ (อ่านจาก APP_VERSION ใน Code.gs ตอน build)
    topColor(b.bgCss, b.overlay);
    window.__BOOT__ = b;
    var s = document.createElement('script'); s.src = 'app.js'; document.body.appendChild(s);
    debugPanel();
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
