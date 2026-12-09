#!/usr/bin/env node
/**
 * build-pages.js — สร้างหน้าเว็บสำหรับ GitHub Pages (โฟลเดอร์ docs/) จาก Index.html
 *
 * ใช้: node build-pages.js
 *
 * Index.html ยังเป็นไฟล์ต้นฉบับเดียว (Apps Script เสิร์ฟไฟล์นี้ได้ตามเดิม) สคริปต์นี้
 *  - แทนที่แท็กเทมเพลตของ Apps Script (<?= ?> / <?!= ?>) ด้วยค่าเริ่มต้น
 *  - แยกสคริปต์หลักเป็น docs/app.js
 *  - สร้าง docs/shim.js ที่จำลอง google.script.run ด้วย fetch() ไปยัง Web App (JSON API ใน Code.gs)
 *  - สร้าง docs/config.js ถ้ายังไม่มี (ใส่ URL ของ Web App ที่นี่) — ไม่เขียนทับไฟล์เดิม
 * หลังแก้ Index.html ให้รันสคริปต์นี้ใหม่แล้ว commit โฟลเดอร์ docs/
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname, OUT = path.join(ROOT, 'docs');
const DEF = {
  bgCss: 'linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)',
  blur: '12px', overlay: '0.50', cardBlur: '6px', cardBg: 'rgba(0,0,0,0.20)',
  title: 'PORTAL', sub: 'ศูนย์รวมลิงก์ที่ใช้ในแผนก', footer: 'Health, Safety & Environmental'
};

const SRC = fs.readFileSync(path.join(ROOT, 'Index.html'), 'utf8').replace(/\r\n/g, '\n'); // ไฟล์ต้นฉบับอาจเป็น CRLF

// แยกหน้าผู้ดูแลออกจากหน้าปกติ: ใน Index.html ส่วนของผู้ดูแลถูกครอบด้วยบล็อกเทมเพลต <? if (adminPage) { ?> … <? } ?>
// (Apps Script ประมวลผลเอง) ที่นี่จึงตัดบล็อกทิ้ง (admin=false) หรือเอาเฉพาะแท็กออก (admin=true)
function splitAdmin(src, admin) {
  return String(src).replace(/<\? if \(adminPage\) \{ \?>\n?([\s\S]*?)<\? \} \?>\n?/g, admin ? '$1' : '');
}

// สร้างหน้าเว็บ 1 แบบ: ปกติ (index.html + app.js) หรือผู้ดูแล (admin.html + app.admin.js)
function make(admin) {
let html = splitAdmin(SRC, admin);

// 1) แยกสคริปต์หลัก (บล็อก <script> ที่ไม่มี src)
const m = /<script>\n([\s\S]*?)\n<\/script>/.exec(html);
if (!m) throw new Error('ไม่พบสคริปต์หลักใน Index.html');
let app = m[1];
if (!app.includes('const BOOT = <?!= boot ?>;')) throw new Error('ไม่พบ const BOOT ในสคริปต์หลัก');
app = app.replace('const BOOT = <?!= boot ?>;', 'const BOOT = window.__BOOT__;');
if (!app.includes('<?!= adminPage ?>')) throw new Error('ไม่พบ ADMIN_PAGE ในสคริปต์หลัก');
app = app.replace('<?!= adminPage ?>', admin ? 'true' : 'false');
html = html.replace(m[0], [
  '<script src="config.js"></script>',
  '<script src="shim.js"></script>',
  '<script src="loader.js"></script>'
].join('\n'));

// 2) แทนที่แท็กเทมเพลตที่เหลือ
const TPL = {
  bgCss: DEF.bgCss, blurAmount: DEF.blur, overlayVal: DEF.overlay, cardBlurPx: DEF.cardBlur, cardBgCss: DEF.cardBg,
  pageTitle: DEF.title, pageSub: DEF.sub, footerText: DEF.footer, version: '', adminPage: admin ? 'true' : 'false'
};
html = html.replace(/<\?!?=\s*(\w+)\s*\?>/g, (all, k) => {
  if (!(k in TPL)) throw new Error('แท็กเทมเพลตที่ไม่รู้จัก: ' + all);
  return TPL[k];
});
if (/<\?/.test(html) || /<\?/.test(app)) throw new Error('ยังเหลือแท็กเทมเพลตของ Apps Script');

// 2.1) ปรับเฉพาะเวอร์ชัน GitHub Pages ให้เหมาะกับ iPhone / จอยาว
if (!html.includes('min-height:100vh;background:#000}')) throw new Error('ไม่พบกฎ body ใน Index.html');
// สีพื้นของหน้า (วาดทั้งผืน รวมถึงใต้แถบสถานะและตอนเลื่อนเกินขอบ) — loader.js ตั้ง --page-bg ให้ตรงกับสีบนสุดของภาพพื้นหลัง
html = html.replace('min-height:100vh;background:#000}', 'min-height:100vh;background:var(--page-edge,var(--page-bg,#0d1f1a))}');
html = html.replace('</style>\n</head>', [
  '/* ขยายพื้นหลังและฉากหลังเกินขอบจอบน/ล่าง 320px: ไม่ให้เห็นแถบสีดำเมื่อ viewport ไม่ครอบคลุมพื้นที่ใต้แถบสถานะหรือจอยาว */',
  '#bg{top:-320px;height:calc(100vh + 640px);height:calc(100lvh + 640px)}',
  'body::before{inset:-320px 0}',
  '</style>\n</head>'
].join('\n'));

// 3) ส่วนหัวที่ Apps Script เคยเติมให้เอง
// ไอคอนสร้างโดย assets/make-icons.py (เก็บไว้ใน docs/)
html = html.replace('<meta charset="utf-8">', [
  '<meta charset="utf-8">',
  admin ? '<script>window.__ADMIN__=true</script>' : '<script>if(/[?&]page=admin(&|$)/.test(location.search))location.replace("admin.html")</script>',
  // viewport-fit=cover ให้เนื้อหา/พื้นหลังเต็มจอ iPhone (ใช้ env(safe-area-inset-*) ใน CSS เว้นรอยบากและแถบปัดด้านล่าง)
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">',
  // เมื่อเพิ่มลงหน้าจอโฮมของ iOS: แถบสถานะโปร่งใส ตัวอักษร (เวลา/แบตเตอรี่) เป็นสีขาวทับพื้นหลังของเว็บ
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
  '<meta name="apple-mobile-web-app-title" content="' + (admin ? 'Portal Admin' : 'Portal') + '">',
  '<title>' + (admin ? 'Resource Portal · ผู้ดูแล' : 'Resource Portal') + '</title>',
  '<link rel="icon" href="favicon.ico" sizes="any">',
  '<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">',
  '<link rel="apple-touch-icon" href="apple-touch-icon.png">',
  // หน้าผู้ดูแลใช้ manifest ของตัวเอง (start_url เป็น admin.html) ไม่งั้นการเพิ่มไปหน้าโฮมของ iPhone/Android จะเปิดหน้าสาธารณะแทน
  '<link rel="manifest" href="' + (admin ? 'manifest.admin.webmanifest' : 'manifest.webmanifest') + '">',
  '<meta name="theme-color" content="#0d1f1a">',
  // ใช้สีที่จำไว้จากครั้งก่อนทันที (ก่อนวาดหน้าแรก) เพื่อไม่ให้แถบบน/ล่างกระพริบเป็นสีอื่นตอนรีเฟรช
  '<script>(function(){try{var q=JSON.parse(localStorage.getItem("portal.chrome")||"null");if(q&&/^#[0-9a-f]{6}$/i.test(q[0])&&/^#[0-9a-f]{6}$/i.test(q[1])){var r=document.documentElement.style;r.setProperty("--page-bg",q[0]);r.setProperty("--page-edge",q[1]);document.querySelector("meta[name=theme-color]").setAttribute("content",q[0])}}catch(e){}})()</script>'
].join('\n'));
return { html: html, app: app };
}

const MANIFEST_BASE = {
  name: 'Resource Portal', short_name: 'Portal', id: './', start_url: './', scope: './', display: 'standalone', lang: 'th', orientation: 'any',
  background_color: '#0d1f1a', theme_color: '#0d1f1a',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
};

const SHIM = `/* จำลอง google.script.run / url / history ด้วย fetch() ไปยัง Apps Script Web App (สร้างโดย build-pages.js) */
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
`;

const WEB_VERSION = (/const APP_VERSION\s*=\s*["']([^"']+)["']/.exec(fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8')) || [])[1] || '';
if (!WEB_VERSION) throw new Error('ไม่พบ APP_VERSION ใน Code.gs');

const LOADER = `/* โหลดค่าตั้งค่าหน้าเว็บจาก Apps Script (doGet?boot=1) แล้วจึงเริ่มแอป (สร้างโดย build-pages.js) */
(function () {
  var DEF = ${JSON.stringify({ bgCss: DEF.bgCss, defBg: DEF.bgCss, blur: DEF.blur, overlay: 50, cardBlur: DEF.cardBlur, cardBg: DEF.cardBg,
    footer: DEF.footer, title: DEF.title, sub: DEF.sub, banner: null, version: '' })};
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
    var base = [13, 31, 26], m = /url\\("?([^")]+)"?\\)/.exec(cssUrl || ''), tc = window.PORTAL_TOP_COLOR;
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
        function avg(yBox) {
          var c = document.createElement('canvas'); c.width = 24; c.height = 8;
          var x = c.getContext('2d'); x.drawImage(img, sx, oy + yBox / k, W / k, sliceH / k, 0, 0, 24, 8);
          var d = x.getImageData(0, 0, 24, 8).data, r = 0, g = 0, b = 0, n = d.length / 4;
          for (var i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          return blend([r / n, g / n, b / n], ov);
        }
        var t = avg(EXT), bt = avg(EXT + innerHeight - sliceH);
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
        'theme-color=' + (tcm ? tcm.content : '-') + ' | page-bg=' + document.documentElement.style.getPropertyValue('--page-bg') + ' | edge=' + document.documentElement.style.getPropertyValue('--page-edge') + ' | sample=' + (window.__topColorState || '-'),
        'viewport=' + document.querySelector('meta[name=viewport]').content
      ].join('\\n');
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
    var v = document.querySelector('footer small'); if (v) v.textContent = 'v' + ${JSON.stringify(WEB_VERSION)}; // เวอร์ชันของหน้าเว็บชุดนี้ อ่านจาก APP_VERSION ใน Code.gs ตอน build
    topColor(b.bgCss, b.overlay);
    window.__BOOT__ = b;
    var s = document.createElement('script'); s.src = window.__ADMIN__ ? 'app.admin.js' : 'app.js'; document.body.appendChild(s);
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
`;

const CONFIG = `// ใส่ URL ของ Web App ที่ Deploy จาก Apps Script (ลงท้ายด้วย /exec)
// Apps Script → Deploy → Manage deployments → คัดลอก "Web app URL"
window.PORTAL_API = 'https://script.google.com/macros/s/PASTE_DEPLOYMENT_ID/exec';
`;

fs.mkdirSync(OUT, { recursive: true });
const PUB = make(false), ADM = make(true);
fs.writeFileSync(path.join(OUT, 'index.html'), PUB.html);
fs.writeFileSync(path.join(OUT, 'app.js'), PUB.app + '\n');
fs.writeFileSync(path.join(OUT, 'admin.html'), ADM.html);
fs.writeFileSync(path.join(OUT, 'app.admin.js'), ADM.app + '\n');
fs.writeFileSync(path.join(OUT, 'shim.js'), SHIM);
fs.writeFileSync(path.join(OUT, 'loader.js'), LOADER);
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
const MANIFEST = MANIFEST_BASE;
const MANIFEST_ADMIN = Object.assign({}, MANIFEST_BASE, { name: 'Resource Portal · ผู้ดูแล', short_name: 'Portal Admin', id: './admin.html', start_url: './admin.html' });
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify(MANIFEST, null, 2) + '\n');
fs.writeFileSync(path.join(OUT, 'manifest.admin.webmanifest'), JSON.stringify(MANIFEST_ADMIN, null, 2) + '\n');
if (!fs.existsSync(path.join(OUT, 'config.js'))) fs.writeFileSync(path.join(OUT, 'config.js'), CONFIG);
console.log('สร้าง docs/ เรียบร้อย: index.html, admin.html, app.js, app.admin.js, shim.js, loader.js' + (fs.existsSync(path.join(OUT, 'config.js')) ? ', config.js' : ''));
