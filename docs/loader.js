/* โหลดค่าตั้งค่าหน้าเว็บจาก Apps Script (doGet?boot=1) แล้วจึงเริ่มแอป (สร้างโดย build-pages.js) */
(function () {
  var DEF = {"bgCss":"linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)","defBg":"linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)","blur":"12px","overlay":50,"cardBlur":"6px","cardBg":"rgba(0,0,0,0.20)","footer":"Health, Safety & Environmental","title":"PORTAL","sub":"ศูนย์รวมลิงก์ที่ใช้ในแผนก","banner":null,"version":""};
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
