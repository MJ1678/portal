const APP_VERSION = "2.2.0";
const DEFAULT_FOOTER = "Health, Safety & Environmental";
const TZ = "Asia/Bangkok";       // เขตเวลาที่ใช้ตัดสินวันเริ่ม/วันซ่อนของลิงก์
const DEFAULT_BG = "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=2071&auto=format&fit=crop";
const DEFAULT_BG_COLOR = "#0b1215";
const MAX_FAILS = 5;             // ใส่รหัสผิดได้กี่ครั้งก่อนถูกล็อก
const LOCK_SECONDS = 600;        // ถูกล็อกกี่วินาที (10 นาที)
const CACHE_SECONDS = 60;        // ผู้เข้าชมทั่วไปอาจเห็นข้อมูลช้ากว่าชีตได้ไม่เกินเท่านี้
const MSG_BLOCKED = "ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่";
const MSG_NOTFOUND = "ไม่พบรายการนี้ในชีต DATA (อาจถูกลบหรือแก้ไขไปแล้ว)";
var CACHE_NS = "";               // ใช้ตอนรันชุดทดสอบเพื่อไม่ให้ปนกับแคชจริง

// ชีต DATA: id | title | desc | link | category | status | tag | active | start | end | access
// ชีต custom: A user | B password | C image_id | D blur | E footer | F bg_on | G bg_color | H portal_url | I notify_email
// ชีต USERS: user | password | groups | name | active | email   (email ใช้ล็อกอินอัตโนมัติด้วยบัญชี Google)
// ชีต AUDIT (ประวัติการแก้ไข), LINKCHECK (ผลตรวจลิงก์), LOG (สถิติ), DEVICES (ค่าที่จำตามเครื่อง)
const EMAIL_RE = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
const CHK_HEADERS = ['id', 'title', 'link', 'code', 'result', 'note', 'checked'];

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sh_(n) { return ss_().getSheetByName(n); }

// ---------- ตั้งค่าหน้าตา ----------
function settings_() {
  const st = { imageId: '', bgUrl: DEFAULT_BG, defBg: DEFAULT_BG, blur: 12, bgOn: true, bgColor: DEFAULT_BG_COLOR, portalUrl: '' };
  const sheet = sh_('custom');
  if (sheet) {
    const c = sheet.getRange("C2:I2").getValues()[0];
    const id = c[0] ? c[0].toString().trim() : '';
    if (id) { st.imageId = id; st.bgUrl = "https://lh3.googleusercontent.com/u/0/d/" + id; }
    const b = parseFloat(c[1]); if (!isNaN(b)) st.blur = b;
    st.bgOn = String(c[3]).toUpperCase() !== 'FALSE';
    const col = String(c[4]).trim(); if (/^#[0-9a-fA-F]{6}$/.test(col)) st.bgColor = col;
    const pu = String(c[5]).trim(); if (/^https?:\/\/\S+$/i.test(pu)) st.portalUrl = pu;
  }
  return st; // ค่านี้ถูกฝังในหน้าเว็บสาธารณะ จึงห้ามใส่ข้อมูลลับ (อีเมลแจ้งเตือนอยู่ใน notifyEmail_ แยกต่างหาก)
}

function notifyEmail_() {
  const s = sh_('custom'), v = s ? String(s.getRange('I2').getValue()).trim().toLowerCase() : '';
  return EMAIL_RE.test(v) ? v : '';
}

function isLight_(hex) {
  const v = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255);
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 0.55;
}

// หน้าสำหรับพนักงาน = ลิงก์เว็บปกติ | หน้าผู้ดูแล = ต่อท้ายลิงก์ด้วย ?page=admin (หน้าปกติไม่มีโค้ดส่วนผู้ดูแลเลย)
function doGet(e) {
  const adminPage = !!(e && e.parameter && e.parameter.page === 'admin');
  let st;
  try { st = settings_(); } catch (err) { console.log(err.toString()); st = { imageId: '', bgUrl: DEFAULT_BG, defBg: DEFAULT_BG, blur: 12, bgOn: true, bgColor: DEFAULT_BG_COLOR, portalUrl: '' }; }
  const tmp = HtmlService.createTemplateFromFile('Index');
  tmp.adminPage = adminPage; tmp.adminFlag = adminPage ? '1' : '';
  tmp.bgUrl = st.bgUrl; tmp.blurAmount = st.blur + 'px'; tmp.bgColor = st.bgColor;
  tmp.bodyClass = st.bgOn ? '' : ('noimg' + (isLight_(st.bgColor) ? ' light' : ''));
  tmp.bgJson = JSON.stringify(st).replace(/</g, '\\u003c');
  tmp.version = APP_VERSION; tmp.footerText = getFooter_();
  return tmp.evaluate().setTitle(adminPage ? 'Resource Portal · ผู้ดูแล' : 'Resource Portal')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ---------- รหัสผ่าน: เก็บเป็นแฮช และล็อกเมื่อใส่ผิดซ้ำ ----------
function hex_(bytes) { return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''); }
function sha_(s) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)); }
function hashPw_(pass, salt) {
  salt = salt || Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  return 'sha256$' + salt + '$' + sha_(salt + ':' + pass);
}
function isHashed_(v) { return String(v).indexOf('sha256$') === 0; }
// รหัสที่ยังเป็นข้อความธรรมดาในชีตก็ยังใช้ได้ และจะถูกแปลงเป็นแฮชให้เองตอนล็อกอินสำเร็จ
function pwMatch_(stored, pass) {
  stored = String(stored);
  if (isHashed_(stored)) { const p = stored.split('$'); return p.length === 3 && sha_(p[1] + ':' + pass) === p[2]; }
  return stored !== '' && stored === pass;
}
function upgradePw_(s, row, pass) { try { s.getRange(row, 2).setNumberFormat('@').setValue(hashPw_(pass)); } catch (e) {} }

function cacheKey_(k) { return CACHE_NS + k; }
function failKey_(u) { return cacheKey_('fail:' + sha_(String(u).toLowerCase()).slice(0, 24)); }
function isBlocked_(u) { const v = CacheService.getScriptCache().get(failKey_(u)); return !!v && parseInt(v, 10) >= MAX_FAILS; }
function noteFail_(u) {
  const c = CacheService.getScriptCache(), k = failKey_(u), n = (parseInt(c.get(k), 10) || 0) + 1;
  c.put(k, String(n), LOCK_SECONDS);
  if (n === MAX_FAILS && isAdminName_(u)) audit_('(ระบบ)', 'ล็อกบัญชีผู้ดูแลชั่วคราว', u, 'ใส่รหัสผิดครบ ' + MAX_FAILS + ' ครั้ง');
}
function clearFails_(u) { CacheService.getScriptCache().remove(failKey_(u)); }

function findAdmin_(u, p) {
  const s = sh_('custom');
  if (!s || s.getLastRow() < 2) return null;
  const rows = s.getRange(2, 1, s.getLastRow() - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() !== u || !pwMatch_(rows[i][1], p)) continue;
    if (!isHashed_(rows[i][1])) upgradePw_(s, i + 2, p);
    return { admin: true, user: u, name: u, groups: [] };
  }
  return null;
}

// หาตำแหน่งคอลัมน์ email / links ในชีต USERS จากหัวคอลัมน์ (เลขคอลัมน์เริ่มที่ 1, ไม่พบ = 0)
function ucols_(s) {
  const h = s.getRange(1, 1, 1, Math.max(1, s.getLastColumn())).getValues()[0].map(x => String(x).trim().toLowerCase());
  return { email: h.indexOf('email') + 1, links: h.indexOf('links') + 1, width: h.length };
}
// คอลัมน์ links = รหัสลิงก์ (id) ที่ผู้ใช้คนนี้ได้รับสิทธิ์รายคน คั่นด้วย ,
function userLinks_(r, c) {
  return c.links ? String(r[c.links - 1]).split(',').map(x => x.trim()).filter(Boolean) : [];
}

function findUser_(u, p) {
  const s = sh_('USERS');
  if (!s || s.getLastRow() < 2) return null;
  const c = ucols_(s);
  const rows = s.getRange(2, 1, s.getLastRow() - 1, Math.max(5, c.width)).getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (String(r[0]).trim() !== u || String(r[4]).toUpperCase() === 'FALSE' || !pwMatch_(r[1], p)) continue;
    if (!isHashed_(r[1])) upgradePw_(s, i + 2, p);
    return { admin: false, user: u, name: String(r[3] || u),
             groups: String(r[2]).split(',').map(x => x.trim().toLowerCase()).filter(Boolean), links: userLinks_(r, c) };
  }
  return null;
}

// คืน {admin,user,name,groups} | {blocked:true} | null  (ชื่อหรือรหัสว่างไม่ผ่านเสมอ)
function authenticate_(u, p) {
  u = String(u == null ? '' : u).trim(); p = String(p == null ? '' : p);
  if (!u || !p) return null;
  if (isBlocked_(u)) return { blocked: true };
  const w = findAdmin_(u, p) || findUser_(u, p);
  if (w) { clearFails_(u); return w; }
  noteFail_(u);
  return null;
}

// ---------- ล็อกอินอัตโนมัติด้วยบัญชี Google (SSO) ----------
// ใช้ได้เมื่อ Deploy เป็น "Anyone within <โดเมนของคุณ>" (Google Workspace) เท่านั้น มิฉะนั้น Google จะไม่บอกอีเมลผู้เข้าชม
// จับคู่กับคอลัมน์ email ในชีต USERS และได้สิทธิ์เป็นผู้ใช้ทั่วไปเท่านั้น (ผู้ดูแลต้องใส่รหัสผ่านเสมอ)
function sessionEmail_() {
  try { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; }
}

function ssoUser_() {
  const em = sessionEmail_();
  if (!em) return null;
  const s = sh_('USERS');
  if (!s || s.getLastRow() < 2) return null;
  const c = ucols_(s);
  if (!c.email) return null;
  const rows = s.getRange(2, 1, s.getLastRow() - 1, Math.max(5, c.width)).getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], name = String(r[0]).trim();
    if (!name || String(r[c.email - 1]).trim().toLowerCase() !== em || String(r[4]).toUpperCase() === 'FALSE') continue;
    return { admin: false, sso: true, user: name, name: String(r[3] || name),
             groups: String(r[2]).split(',').map(x => x.trim().toLowerCase()).filter(Boolean), links: userLinks_(r, c) };
  }
  return null;
}

// ส่งชื่อ+รหัสมา = ใช้ตามนั้นเท่านั้น | ไม่ส่งอะไรมา = ลองใช้บัญชี Google ที่เปิดหน้าเว็บอยู่
function whoami_(u, p) {
  if (u || p) { const w = authenticate_(u, p); return w && !w.blocked ? w : null; }
  return ssoUser_();
}
function auth_(u, p) { const w = authenticate_(u, p); if (!w || w.blocked || !w.admin) throw new Error("Unauthorized"); }

function checkLogin(user, pass) {
  const w = authenticate_(user, pass);
  if (w && w.blocked) return { success: false, message: MSG_BLOCKED };
  return w && w.admin ? { success: true } : { success: false, message: "ข้อมูลไม่ถูกต้อง" };
}

function login(u, p) {
  const w = authenticate_(u, p);
  if (w && w.blocked) return { success: false, message: MSG_BLOCKED };
  if (w && w.admin) audit_(w.user, 'เข้าสู่ระบบผู้ดูแล', '', '');
  return w ? { success: true, admin: w.admin, name: w.name } : { success: false, message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" };
}

// ---------- ข้อมูลลิงก์ ----------
function t_(v, max) { // ตัดความยาว และกันข้อความที่ขึ้นต้นด้วย = + - @ ไม่ให้ชีตตีความเป็นสูตร
  v = String(v == null ? '' : v).trim().slice(0, max);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

// รหัสรายการ: เวลา + เลขสุ่ม 3 หลัก กันซ้ำเมื่อบันทึกพร้อมกันภายในมิลลิวินาทีเดียวกัน
function newId_() { return String(new Date().getTime()) + ('00' + Math.floor(Math.random() * 1000)).slice(-3); }

function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

// รับค่าวันที่ได้ทั้ง yyyy-mm-dd และ dd/mm/yyyy (ปี พ.ศ. ก็ได้) แล้วคืน yyyy-mm-dd
function normDate_(v) {
  v = String(v == null ? '' : v).trim();
  if (!v) return '';
  let a, y, m, d;
  if ((a = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +a[1]; m = +a[2]; d = +a[3]; }
  else if ((a = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) { d = +a[1]; m = +a[2]; y = +a[3]; }
  else return '';
  if (y > 2400) y -= 543;
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
}

function cell_(k, v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, (k === 'start' || k === 'end') ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
  if (k === 'start' || k === 'end') return normDate_(v);
  return v == null ? '' : String(v);
}

function isLive_(it, today) {
  if (String(it.active).toUpperCase() === 'FALSE') return false;
  if (it.start && today < it.start) return false;
  if (it.end && today > it.end) return false;   // ซ่อนหลังวันที่สิ้นสุด (วันสุดท้ายยังแสดง)
  return true;
}

function ensureHeaders_(s) {
  if (s.getRange("F1").getValue() === "") {
    s.getRange("F1:J1").setValues([["status", "tag", "active", "start", "end"]]);
    s.getRange("I:J").setNumberFormat("@"); // วันที่เก็บเป็นข้อความ yyyy-mm-dd
  }
  if (s.getRange("K1").getValue() === "") s.getRange("K1").setValue("access");
}

// แถวที่พิมพ์เพิ่มเองในชีตแต่ยังไม่มี id จะได้ id อัตโนมัติ (ทำในตัวล็อก ไม่ให้สองคนเขียนทับกัน)
function fillIds_(sheetName, nameCol) {
  const l = LockService.getScriptLock(); l.waitLock(15000);
  try {
    const s = sh_(sheetName || 'DATA'), n = s.getLastRow(), k = nameCol || 2;
    if (n < 2 || String(s.getRange("A1").getValue()).trim().toLowerCase() !== 'id') return;
    const v = s.getRange(2, 1, n - 1, k).getValues(), t = new Date().getTime();
    let changed = false;
    v.forEach((r, i) => { if (!r[0] && r[k - 1]) { r[0] = String(t + i); changed = true; } });
    if (changed) {
      const c = s.getRange(2, 1, n - 1, 1);
      c.setNumberFormat("@"); c.setValues(v.map(r => [r[0]]));
      clearCache_();
    }
  } finally { l.releaseLock(); }
}

function readItems_() {
  const s = sh_('DATA');
  if (!s) throw new Error("ไม่พบชีต 'DATA'");
  let v = s.getDataRange().getValues();
  if (v.length > 1 && v.slice(1).some(r => !r[0] && r[1])) { fillIds_(); v = s.getDataRange().getValues(); }
  const h = v[0].map(x => String(x).trim().toLowerCase());
  if (h.indexOf('id') < 0) throw new Error("ชีต DATA ต้องมีหัวคอลัมน์ id ที่คอลัมน์ A (แล้วตามด้วย title, desc, link, category ...)");
  return v.slice(1).filter(r => r[0] !== '' && r[0] != null).map(r => {
    const o = {}; h.forEach((k, i) => { if (k) o[k] = cell_(k, r[i]); }); return o;
  });
}

function clearCache_() { try { CacheService.getScriptCache().remove(cacheKey_('items')); } catch (e) {} }

function allItems_(fresh) {
  const c = CacheService.getScriptCache(), key = cacheKey_('items');
  if (!fresh) { const hit = c.get(key); if (hit) { try { return JSON.parse(hit); } catch (e) {} } }
  const items = readItems_();
  try { c.put(key, JSON.stringify(items), CACHE_SECONDS); } catch (e) {} // ใหญ่เกิน 100KB ก็ข้ามแคช
  return items;
}

function getFooter_() {
  const s = sh_('custom'), v = s ? s.getRange("E2").getValue() : "";
  return v ? v.toString() : DEFAULT_FOOTER;
}

function getData(user, pass) {
  try {
    const who = whoami_(user, pass), admin = !!(who && who.admin);
    if (admin) { const d = sh_('DATA'); if (d) ensureHeaders_(d); }
    let items = allItems_(admin);
    if (!admin) { const today = today_(); items = items.filter(it => isLive_(it, today) && canSee_(it, who)).map(it => { delete it.access; return it; }); }
    const out = { items: items, version: APP_VERSION, footer: getFooter_() };
    if (who && !who.admin) out.me = { name: who.name, sso: !!who.sso };
    if (admin) {
      out.groups = allGroups_(); out.notifyEmail = notifyEmail_();
      const m = chkMap_(); let broken = 0, warn = 0, at = '';
      items.forEach(it => {
        const c = m[it.id]; if (!c) return;
        it.chk = c.res; it.chkCode = c.code; it.chkNote = c.note; if (c.at > at) at = c.at;
        if (String(it.active).toUpperCase() === 'FALSE') return; // ลิงก์ที่ซ่อนอยู่ไม่นับเป็นปัญหา
        if (c.res === 'broken') broken++; else if (c.res === 'warn') warn++;
      });
      out.check = { broken: broken, warn: warn, at: at };
    }
    return out;
  } catch (e) { return { error: e.toString() }; }
}

// access: ว่าง = ทุกคนเห็น | login = ผู้ล็อกอินทุกคน | ชื่อกลุ่ม (คั่นด้วย ,) = เฉพาะกลุ่มนั้น
function canSee_(it, who) {
  const a = (it.access || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!a.length) return true;
  if (!who) return false;
  return who.admin || a.indexOf('login') > -1 || a.some(g => who.groups.indexOf(g) > -1) || (who.links || []).indexOf(String(it.id)) > -1;
}

function allGroups_() {
  const s = sh_('USERS');
  if (!s || s.getLastRow() < 2) return [];
  const set = {};
  s.getRange(2, 3, s.getLastRow() - 1, 1).getValues().forEach(r =>
    String(r[0]).split(',').forEach(g => { g = g.trim(); if (g) set[g] = 1; }));
  return Object.keys(set);
}

// ---------- การเขียนข้อมูล (ผู้ดูแล) ----------
// ตรวจสิทธิ์ → ล็อก (กันสองคนเขียนพร้อมกัน) → เขียน → บันทึกประวัติ (AUDIT) → ล้างแคช → ส่งข้อมูลใหม่กลับ
// fn(ctx) ใส่ ctx.action / ctx.target / ctx.detail เพื่อให้ลงประวัติ (ห้ามใส่รหัสผ่าน)
function write_(u, p, fn, action) {
  try {
    auth_(u, p);
    const ctx = { action: action || '', target: '', detail: '' };
    const l = LockService.getScriptLock(); l.waitLock(15000);
    let res;
    try {
      const d = sh_('DATA'); if (d) ensureHeaders_(d);
      res = fn(ctx); clearCache_();
      if (ctx.action) audit_(String(u).trim(), ctx.action, ctx.target, ctx.detail);
    } finally { l.releaseLock(); }
    return res !== undefined ? res : getData(u, p);
  } catch (e) { return { error: e.toString() }; }
}

// ---------- ประวัติการแก้ไข (ชีต AUDIT: เวลา | ผู้ดูแล | การกระทำ | รายการ | รายละเอียด) ----------
function auditSheet_() {
  let s = sh_('AUDIT');
  if (!s) {
    s = ss_().insertSheet('AUDIT');
    s.getRange('A1:E1').setValues([['time', 'admin', 'action', 'target', 'detail']]).setFontWeight('bold');
    s.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    s.setFrozenRows(1);
  }
  return s;
}

function audit_(actor, action, target, detail) {
  try { auditSheet_().appendRow([new Date(), t_(actor, 60), t_(action, 80), t_(target, 200), t_(detail, 300)]); } catch (e) {}
}

function getAudit(u, p) {
  try {
    auth_(u, p);
    const s = sh_('AUDIT');
    if (!s || s.getLastRow() < 2) return { rows: [] };
    const take = Math.min(s.getLastRow() - 1, 300), v = s.getRange(s.getLastRow() - take + 1, 1, take, 5).getValues();
    return { rows: v.reverse().map(r => ({
      at: r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'yyyy-MM-dd HH:mm') : String(r[0]),
      actor: String(r[1]), action: String(r[2]), target: String(r[3]), detail: String(r[4]) })) };
  } catch (e) { return { error: e.toString() }; }
}

function clean_(f) {
  f = f || {};
  const title = t_(f.title, 200), link = String(f.link || '').trim();
  if (!title) throw new Error("กรุณาใส่ชื่อระบบ");
  if (!/^https?:\/\/\S+$/i.test(link)) throw new Error("ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https:// และห้ามมีช่องว่าง");
  return {
    title: title, desc: t_(f.desc, 500), link: link, category: t_(f.category, 100),
    status: ['ok', 'maintenance', 'down'].indexOf(f.status) > -1 ? f.status : '',
    tag: ['new', 'updated'].indexOf(f.tag) > -1 ? f.tag : '',
    start: normDate_(f.start), end: normDate_(f.end),
    access: String(f.access || '').split(',').map(x => x.trim()).filter(Boolean).join(',').slice(0, 200)
  };
}

function rowOf_(id, c) {
  return [id, c.title, c.desc, c.link, c.category, c.status, c.tag, 'TRUE', c.start, c.end, c.access];
}

function findRow_(s, id) {
  const n = s.getLastRow();
  if (n < 2) return -1;
  const ids = s.getRange(1, 1, n, 1).getValues(), want = String(id).trim();
  for (let i = 1; i < n; i++) if (String(ids[i][0]).trim() === want) return i + 1;
  return -1;
}

function saveFooter(text, u, p) {
  return write_(u, p, ctx => {
    const v = t_(text, 80) || DEFAULT_FOOTER;
    sh_('custom').getRange("E2").setValue(v);
    ctx.action = 'แก้ข้อความท้ายหน้า'; ctx.detail = v;
  });
}

function saveData(f, u, p) {
  return write_(u, p, ctx => {
    const c = clean_(f), s = sh_('DATA'), r = s.getLastRow() + 1, id = newId_();
    s.getRange(r, 1).setNumberFormat('@');
    s.getRange(r, 9, 1, 2).setNumberFormat('@'); // ให้วันที่คงเป็นข้อความ ไม่ถูกแปลงเป็นวันที่ตามภาษาของชีต
    s.getRange(r, 1, 1, 11).setValues([rowOf_(id, c)]);
    ctx.action = 'เพิ่มลิงก์'; ctx.target = c.title; ctx.detail = [c.category, c.link].filter(Boolean).join(' | ');
  });
}

function updateData(id, f, u, p) {
  return write_(u, p, ctx => {
    const c = clean_(f), s = sh_('DATA'), r = findRow_(s, id);
    if (r < 0) throw new Error(MSG_NOTFOUND);
    const old = s.getRange(r, 1, 1, 11).getValues()[0];
    const v = rowOf_(String(id).trim(), c); // คงค่าเปิด/ปิด (คอลัมน์ H) ไว้ตามเดิม
    s.getRange(r, 1, 1, 7).setValues([v.slice(0, 7)]);
    s.getRange(r, 9, 1, 2).setNumberFormat('@');
    s.getRange(r, 9, 1, 3).setValues([v.slice(8, 11)]);
    const names = { 1: 'ชื่อ', 2: 'รายละเอียด', 3: 'ลิงก์', 4: 'หมวด', 5: 'สถานะ', 6: 'ป้าย', 8: 'เริ่ม', 9: 'สิ้นสุด', 10: 'สิทธิ์' };
    const diff = Object.keys(names).filter(k => cell_(k === '8' ? 'start' : k === '9' ? 'end' : '', old[k]) !== String(v[k])).map(k => names[k]);
    ctx.action = 'แก้ไขลิงก์'; ctx.target = c.title; ctx.detail = diff.length ? 'เปลี่ยน: ' + diff.join(', ') + (diff.indexOf('ลิงก์') > -1 ? ' | เดิม ' + old[3] : '') : 'ไม่มีการเปลี่ยนแปลง';
  });
}

function setActive(id, active, u, p) {
  return write_(u, p, ctx => {
    const s = sh_('DATA'), r = findRow_(s, id);
    if (r < 0) throw new Error(MSG_NOTFOUND);
    s.getRange(r, 8).setValue(active ? 'TRUE' : 'FALSE');
    ctx.action = active ? 'เปิดลิงก์' : 'ซ่อนลิงก์'; ctx.target = String(s.getRange(r, 2).getValue());
  });
}

function deleteData(id, u, p) {
  return write_(u, p, ctx => {
    const s = sh_('DATA'), r = findRow_(s, id);
    if (r < 0) throw new Error(MSG_NOTFOUND);
    ctx.action = 'ลบลิงก์'; ctx.target = String(s.getRange(r, 2).getValue()); ctx.detail = String(s.getRange(r, 4).getValue()); // เก็บลิงก์ไว้เผื่อกู้คืน
    s.deleteRow(r);
  });
}

// ย้ายขึ้น/ลงภายในหมวดหมู่เดียวกัน (สลับทั้งแถวกับรายการข้างเคียงในหมวดเดียวกัน)
function moveData(id, dir, u, p) {
  return write_(u, p, ctx => {
    if (dir !== 'up' && dir !== 'down') throw new Error("ทิศทางไม่ถูกต้อง");
    const s = sh_('DATA'), n = s.getLastRow(), all = s.getRange(1, 1, n, 5).getValues(), r = findRow_(s, id);
    if (r < 0) throw new Error(MSG_NOTFOUND);
    const cat = all[r - 1][4], step = dir === 'up' ? -1 : 1;
    let t = r + step;
    while (t > 1 && t <= n && all[t - 1][4] !== cat) t += step;
    if (t > 1 && t <= n) {
      const cols = s.getLastColumn(), a = s.getRange(r, 1, 1, cols), b = s.getRange(t, 1, 1, cols);
      const va = a.getValues(), vb = b.getValues();
      a.setValues(vb); b.setValues(va);
      ctx.action = 'จัดลำดับลิงก์'; ctx.target = String(all[r - 1][1]); ctx.detail = dir === 'up' ? 'เลื่อนขึ้น' : 'เลื่อนลง';
    }
  });
}

// ลากวาง: ย้ายแถว id ไปไว้ก่อน/หลังแถว targetId ในหมวดหมู่เดียวกัน (ใช้ moveRows จึงคงรูปแบบเซลล์ไว้ครบ)
function moveTo(id, targetId, after, u, p) {
  return write_(u, p, ctx => {
    const s = sh_('DATA'), r = findRow_(s, id), t = findRow_(s, targetId);
    if (r < 0 || t < 0) throw new Error(MSG_NOTFOUND);
    if (r === t) return;
    const cats = s.getRange(1, 5, s.getLastRow(), 1).getValues();
    if (String(cats[r - 1][0]) !== String(cats[t - 1][0])) throw new Error("ย้ายได้เฉพาะภายในหมวดหมู่เดียวกัน");
    const dest = after ? t + 1 : t; // ตำแหน่งปลายทางนับตามแถวก่อนย้าย
    if (dest !== r && dest !== r + 1) { // dest = r หรือ r+1 คือวางที่เดิม
      s.moveRows(s.getRange(r, 1, 1, 1), dest);
      ctx.action = 'จัดลำดับลิงก์'; ctx.target = String(s.getRange(r < dest ? dest - 1 : dest, 2).getValue()); ctx.detail = 'ลากวาง';
    }
  });
}

// ---------- สถิติ: ชีต LOG (เวลา | id | ชื่อ | ผู้ใช้) ----------
function logClick(id, title, u, p) {
  try {
    id = String(id == null ? '' : id).slice(0, 40);
    let name = '';
    if (id !== '_view') { // บันทึกเฉพาะ id ที่มีอยู่จริง และใช้ชื่อจากชีต ไม่เชื่อค่าที่หน้าเว็บส่งมา
      const it = allItems_(false).filter(x => x.id === id)[0];
      if (!it) return;
      name = it.title;
    }
    const s = sh_('LOG') || ss_().insertSheet('LOG');
    const who = whoami_(u, p);
    s.appendRow([new Date(), id, name, who ? who.user : '']);
  } catch (e) {}
}

function getStats(u, p) {
  try {
    auth_(u, p);
    const s = sh_('LOG'); const out = { views: 0, clicks: {} };
    if (s && s.getLastRow() > 0) {
      s.getRange(1, 2, s.getLastRow(), 1).getValues().forEach(r => {
        const k = r[0].toString();
        if (k === '_view') out.views++; else if (k) out.clicks[k] = (out.clicks[k] || 0) + 1;
      });
    }
    return out;
  } catch (e) { return { views: 0, clicks: {} }; }
}

// ล้างแถวเก่า: LOG เก็บ 180 วัน, DEVICES เก็บ 90 วัน, AUDIT เก็บ 365 วัน (รันเองจากเมนู Portal หรือตั้งเวลารายสัปดาห์ในหน้า Triggers)
function cleanupOldRows() {
  const l = LockService.getScriptLock(); l.waitLock(30000);
  try {
    const day = 86400000, now = new Date().getTime();
    // [ชีต, แถวแรกของข้อมูล, จำนวนคอลัมน์, เก็บกี่วัน, คอลัมน์ที่เป็นวันเวลา]
    [['LOG', 1, 4, 180, 0], ['DEVICES', 2, 3, 90, 2], ['AUDIT', 2, 5, 365, 0]].forEach(spec => {
      const s = sh_(spec[0]), first = spec[1], width = spec[2], keepDays = spec[3];
      if (!s || s.getLastRow() < first) return;
      const count = s.getLastRow() - first + 1, v = s.getRange(first, 1, count, width).getValues();
      const dateCol = spec[4];
      const keep = v.filter(r => !(r[dateCol] instanceof Date) || now - r[dateCol].getTime() <= keepDays * day);
      if (keep.length === v.length) return;
      s.getRange(first, 1, count, width).clearContent();
      if (keep.length) s.getRange(first, 1, keep.length, width).setValues(keep);
    });
  } finally { l.releaseLock(); }
}

// ---------- จำค่าที่ผู้ใช้เลือก (ดาว / ใช้ล่าสุด / หมวด) แยกตามเครื่อง ----------
// ชีต DEVICES: device | prefs (JSON) | updated  ใช้รหัสเครื่องสุ่มที่หน้าเว็บสร้างให้
function validDevice_(d) { return /^[a-f0-9]{24}$/.test(String(d)); }

function prefSheet_() {
  let s = sh_('DEVICES');
  if (!s) {
    s = ss_().insertSheet('DEVICES');
    s.getRange('A1:C1').setValues([['device', 'prefs', 'updated']]).setFontWeight('bold');
    s.getRange('A:B').setNumberFormat('@');
  }
  return s;
}

function findDevice_(s, d) {
  const n = s.getLastRow();
  if (n < 2) return -1;
  const f = s.getRange(2, 1, n - 1, 1).createTextFinder(d).matchEntireCell(true).findNext();
  return f ? f.getRow() : -1;
}

function getPrefs(d) {
  try {
    if (!validDevice_(d)) return {};
    const s = prefSheet_(), r = findDevice_(s, d);
    return r > 0 ? JSON.parse(s.getRange(r, 2).getValue() || '{}') : {};
  } catch (e) { return {}; }
}

function savePrefs(d, p) {
  try {
    if (!validDevice_(d) || !p) return false;
    const clean = {
      pins: (p.pins || []).slice(0, 100).map(x => String(x).slice(0, 40)),
      recent: (p.recent || []).slice(0, 5).map(x => String(x).slice(0, 40)),
      cat: String(p.cat || '').slice(0, 100)
    };
    const s = prefSheet_(), r = findDevice_(s, d), row = [d, JSON.stringify(clean), new Date()];
    if (r > 0) s.getRange(r, 1, 1, 3).setValues([row]);
    else if (s.getLastRow() < 20000) s.appendRow(row); // กันคนนอกสร้างแถวไม่จำกัด
    else return false;
    return true;
  } catch (e) { return false; }
}

// ---------- ตั้งค่าพื้นหลัง (ผู้ดูแล) ----------
function driveId_(v) {
  const m = String(v || '').match(/[A-Za-z0-9_-]{25,}/); // รหัสไฟล์ Drive คือข้อความยาวที่สุดในลิงก์
  return m ? m[0] : '';
}

function saveSettings(f, u, p) {
  return write_(u, p, ctx => {
    const c = sh_('custom');
    if (c.getRange('F1').getValue() === '') c.getRange('F1:G1').setValues([['bg_on', 'bg_color']]).setFontWeight('bold');
    if (c.getRange('H1').getValue() === '') c.getRange('H1:I1').setValues([['portal_url', 'notify_email']]).setFontWeight('bold');
    const color = /^#[0-9a-fA-F]{6}$/.test(String(f.bgColor)) ? String(f.bgColor) : DEFAULT_BG_COLOR;
    const blur = Math.max(0, Math.min(30, parseFloat(f.blur) || 0));
    let pu = null, ne = null;
    if (f.portalUrl !== undefined) {
      pu = String(f.portalUrl || '').trim();
      if (pu && !/^https?:\/\/\S+$/i.test(pu)) throw new Error("ลิงก์เว็บต้องขึ้นต้นด้วย http:// หรือ https:// และห้ามมีช่องว่าง");
    }
    if (f.notifyEmail !== undefined) {
      ne = String(f.notifyEmail || '').trim().toLowerCase();
      if (ne && !EMAIL_RE.test(ne)) throw new Error("รูปแบบอีเมลแจ้งเตือนไม่ถูกต้อง");
    }
    c.getRange('C2').setValue(driveId_(f.imageId));
    c.getRange('D2').setValue(blur);
    c.getRange('F2:G2').setNumberFormat('@').setValues([[f.bgOn ? 'TRUE' : 'FALSE', color]]);
    if (pu !== null) c.getRange('H2').setNumberFormat('@').setValue(pu.slice(0, 300));
    if (ne !== null) c.getRange('I2').setNumberFormat('@').setValue(ne);
    ctx.action = 'แก้ตั้งค่าหน้าเว็บ'; ctx.detail = (f.bgOn ? 'แสดงภาพ' : 'ปิดภาพ') + ' สี ' + color;
    const st = settings_(); st.notifyEmail = notifyEmail_();
    return st;
  });
}

// ---------- จัดการผู้ใช้ผ่านหน้าเว็บ ----------
function userSheet_() {
  let s = sh_('USERS');
  if (!s) {
    s = ss_().insertSheet('USERS');
    s.getRange('A1:F1').setValues([['user', 'password', 'groups', 'name', 'active', 'email']]).setFontWeight('bold');
    s.getRange('A:B').setNumberFormat('@');
    s.setFrozenRows(1);
  }
  if (!ucols_(s).email) s.getRange(1, Math.max(6, s.getLastColumn() + 1)).setValue('email').setFontWeight('bold'); // ชีตเดิมที่ F เป็น links จะได้ email ที่ G
  return s;
}

function userRow_(s, name) {
  const n = s.getLastRow();
  if (n < 2) return -1;
  const v = s.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim() === name) return i + 2;
  return -1;
}

function isAdminName_(name) {
  const s = sh_('custom');
  if (!s || s.getLastRow() < 2) return false;
  return s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().some(r => String(r[0]).trim() === name);
}

function usersResult_() {
  const s = userSheet_(), n = s.getLastRow(), c = ucols_(s);
  const users = n < 2 ? [] : s.getRange(2, 1, n - 1, Math.max(5, c.width)).getValues()
    .filter(r => r[0] !== '')
    .map(r => ({ user: String(r[0]), groups: String(r[2]), name: String(r[3]), active: String(r[4]).toUpperCase() !== 'FALSE', email: String(r[c.email - 1]), links: userLinks_(r, c).join(',') }));
  return { users: users, groups: allGroups_() }; // ไม่ส่งรหัสผ่านกลับไปที่หน้าเว็บ
}

function listUsers(u, p) {
  try { auth_(u, p); return usersResult_(); } catch (e) { return { error: e.toString() }; }
}

function saveUser(f, u, p) {
  return write_(u, p, ctx => {
    const user = String(f.user || '').trim(), orig = String(f.orig || '').trim(), pass = String(f.password || '');
    if (!/^[^\s,]{2,40}$/.test(user)) throw new Error("ชื่อผู้ใช้ต้องยาว 2–40 ตัวอักษร และห้ามมีช่องว่างหรือเครื่องหมาย ,");
    if (isAdminName_(user)) throw new Error("ชื่อนี้ซ้ำกับบัญชีผู้ดูแล");
    const s = userSheet_(), c = ucols_(s), r = orig ? userRow_(s, orig) : -1, clash = userRow_(s, user);
    if (clash > 0 && clash !== r) throw new Error("มีชื่อผู้ใช้นี้อยู่แล้ว");
    const email = String(f.email || '').trim().toLowerCase();
    if (email && !EMAIL_RE.test(email)) throw new Error("รูปแบบอีเมลไม่ถูกต้อง");
    if (email) {
      const n = s.getLastRow();
      const em = n < 2 ? [] : s.getRange(2, c.email, n - 1, 1).getValues();
      for (let i = 0; i < em.length; i++) if (String(em[i][0]).trim().toLowerCase() === email && i + 2 !== r) throw new Error("อีเมลนี้ถูกใช้กับผู้ใช้อื่นแล้ว");
    }
    if (pass && pass.length < 4) throw new Error("รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร");
    if (r < 0 && !pass && !email) throw new Error("ต้องตั้งรหัสผ่าน (อย่างน้อย 4 ตัวอักษร) หรือใส่อีเมลสำหรับล็อกอินด้วย Google");
    const groups = String(f.groups || '').split(',').map(x => x.trim()).filter(Boolean).join(',');
    const name = t_(f.name, 80) || user;
    if (r < 0) {
      const nr = s.getLastRow() + 1; // ไม่ตั้งรหัสผ่านได้ถ้ามีอีเมล = ใช้ได้เฉพาะล็อกอินด้วย Google
      s.getRange(nr, 1, 1, 2).setNumberFormat('@').setValues([[user, pass ? hashPw_(pass) : '']]);
      s.getRange(nr, 3, 1, 3).setValues([[groups, name, 'TRUE']]);
      s.getRange(nr, c.email).setValue(email);
    } else {
      const keep = pass ? hashPw_(pass) : String(s.getRange(r, 2).getValue());
      s.getRange(r, 1, 1, 2).setNumberFormat('@').setValues([[user, keep]]);
      s.getRange(r, 3, 1, 2).setValues([[groups, name]]);
      s.getRange(r, c.email).setValue(email);
    }
    ctx.action = r < 0 ? 'เพิ่มผู้ใช้' : 'แก้ไขผู้ใช้'; ctx.target = user;
    ctx.detail = [groups ? 'กลุ่ม ' + groups : '', email ? 'อีเมล ' + email : '', pass ? 'ตั้ง/เปลี่ยนรหัสผ่าน' : ''].filter(Boolean).join(' | ');
    return usersResult_();
  });
}

function setUserActive(user, active, u, p) {
  return write_(u, p, ctx => {
    const s = userSheet_(), r = userRow_(s, String(user).trim());
    if (r > 0) { s.getRange(r, 5).setValue(active ? 'TRUE' : 'FALSE'); ctx.action = active ? 'เปิดใช้ผู้ใช้' : 'ระงับผู้ใช้'; ctx.target = String(user).trim(); }
    return usersResult_();
  });
}

function deleteUser(user, u, p) {
  return write_(u, p, ctx => {
    const s = userSheet_(), r = userRow_(s, String(user).trim());
    if (r > 0) { s.deleteRow(r); ctx.action = 'ลบผู้ใช้'; ctx.target = String(user).trim(); }
    return usersResult_();
  });
}

// ---------- ตรวจลิงก์เสีย (ชีต LINKCHECK) ----------
// ใช้ GET เข้าไปที่แต่ละลิงก์ที่เปิดอยู่: 200-399 = ปกติ | 401/403 = ต้องล็อกอิน (ไม่ถือว่าเสีย) | 404/410/5xx/ติดต่อไม่ได้ = เสีย | อื่นๆ = ควรตรวจ
function fetchCode_(url) { // แยกเป็นฟังก์ชันเฉพาะเพื่อให้ชุดทดสอบจำลองได้
  return UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PortalLinkCheck/1.0)' } }).getResponseCode();
}

function mail_(to, subject, body) { MailApp.sendEmail(to, subject, body); }

function classify_(code) {
  if (code >= 200 && code < 400) return 'ok';
  if (code === 401 || code === 403) return 'login';
  if (code === 404 || code === 410 || code >= 500) return 'broken';
  return 'warn';
}

function chkSheet_() {
  let s = sh_('LINKCHECK');
  if (!s) {
    s = ss_().insertSheet('LINKCHECK');
    s.getRange(1, 1, 1, CHK_HEADERS.length).setValues([CHK_HEADERS]).setFontWeight('bold');
    s.getRange('A:A').setNumberFormat('@');
    s.setFrozenRows(1);
  }
  return s;
}

function fmtAt_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm') : String(v); }

function chkMap_() {
  const s = sh_('LINKCHECK'), m = {};
  if (!s || s.getLastRow() < 2) return m;
  s.getRange(2, 1, s.getLastRow() - 1, 7).getValues().forEach(r => {
    if (r[0] === '' || r[0] == null) return;
    m[String(r[0])] = { res: String(r[4]), code: r[3] === '' ? '' : (Number(r[3]) || ''), note: String(r[5]), at: fmtAt_(r[6]) };
  });
  return m;
}

// ตรวจทีละลิงก์ ไม่เกิน maxMs (ที่เหลือใช้ผลครั้งก่อน) แล้วเขียนผลทั้งหมดลงชีต LINKCHECK
function runLinkCheck_(maxMs) {
  const t0 = new Date().getTime(), prev = chkMap_();
  const items = readItems_().filter(it => /^https?:\/\//i.test(it.link) && String(it.active).toUpperCase() !== 'FALSE');
  const rows = []; let checked = 0, partial = false;
  items.forEach(it => {
    if (!partial && new Date().getTime() - t0 > maxMs) partial = true;
    if (partial) { // หมดเวลา: คงผลครั้งก่อนไว้ (ถ้ามี)
      const o = prev[it.id];
      if (o) rows.push([it.id, it.title, it.link, o.code, o.res, o.note, o.at]);
      return;
    }
    let code = '', res, note = '';
    try { code = fetchCode_(it.link); res = classify_(code); if (res !== 'ok') note = 'HTTP ' + code; }
    catch (e) { res = 'broken'; note = String(e).replace(/^Exception:\s*/, '').slice(0, 120); }
    checked++;
    rows.push([it.id, it.title, it.link, code, res, note, new Date()]);
  });
  const l = LockService.getScriptLock(); l.waitLock(15000);
  try {
    const s = chkSheet_(), n = s.getLastRow();
    if (n > 1) s.getRange(2, 1, n - 1, 7).clearContent();
    if (rows.length) s.getRange(2, 1, rows.length, 7).setValues(rows);
  } finally { l.releaseLock(); }
  const count = k => rows.filter(r => r[4] === k).length;
  return { total: items.length, checked: checked, broken: count('broken'), warn: count('warn'), partial: partial,
           brokenIds: rows.filter(r => r[4] === 'broken').map(r => String(r[0])), prevBroken: Object.keys(prev).filter(k => prev[k].res === 'broken') };
}

function checkLinks(u, p) { // ปุ่ม "ตรวจลิงก์" ในหน้าผู้ดูแล
  try {
    auth_(u, p);
    const r = runLinkCheck_(240000);
    audit_(String(u).trim(), 'ตรวจลิงก์เสีย', '', 'ตรวจ ' + r.checked + '/' + r.total + ' | เสีย ' + r.broken + ' | ควรตรวจ ' + r.warn + (r.partial ? ' | ตรวจไม่ครบ (หมดเวลา)' : ''));
    const d = getData(u, p); d.checkResult = { total: r.total, checked: r.checked, broken: r.broken, warn: r.warn, partial: r.partial };
    return d;
  } catch (e) { return { error: e.toString() }; }
}

// ตั้งเป็น Trigger รายวัน/รายสัปดาห์ได้: ตรวจแล้วอีเมลแจ้งเฉพาะลิงก์ที่เพิ่งเสีย (ถ้าตั้งอีเมลแจ้งเตือนไว้ในหน้าตั้งค่า)
function checkLinksScheduled() {
  const r = runLinkCheck_(270000), fresh = r.brokenIds.filter(id => r.prevBroken.indexOf(id) < 0), to = notifyEmail_();
  audit_('(ระบบ)', 'ตรวจลิงก์อัตโนมัติ', '', 'ตรวจ ' + r.checked + '/' + r.total + ' | เสีย ' + r.broken + ' | ใหม่ ' + fresh.length);
  if (to && fresh.length) {
    const m = chkMap_();
    const items = readItems_().filter(it => fresh.indexOf(it.id) > -1);
    const body = 'พบลิงก์ที่เข้าไม่ได้เพิ่ม ' + fresh.length + ' รายการ:\n\n' + items.map(it => '- ' + it.title + '\n  ' + it.link + '\n  ' + (m[it.id] ? m[it.id].note : '')).join('\n\n') + '\n\nเข้าไปแก้ไขได้ที่หน้าผู้ดูแลของ Portal';
    try { mail_(to, '[Portal] พบลิงก์เสีย ' + fresh.length + ' รายการ', body); } catch (e) { audit_('(ระบบ)', 'ส่งอีเมลแจ้งเตือนไม่สำเร็จ', to, String(e).slice(0, 200)); }
  }
  return r;
}

function checkLinksNow() { // จากเมนู Portal
  const r = runLinkCheck_(270000);
  audit_('(เมนูชีต)', 'ตรวจลิงก์เสีย', '', 'ตรวจ ' + r.checked + '/' + r.total + ' | เสีย ' + r.broken + ' | ควรตรวจ ' + r.warn);
  tell_('ตรวจลิงก์ ' + r.checked + ' จาก ' + r.total + ' รายการ\nเสีย: ' + r.broken + '   ควรตรวจ: ' + r.warn + (r.partial ? '\n\n(หมดเวลาก่อนตรวจครบ รันซ้ำเพื่อตรวจที่เหลือ)' : '') + '\n\nดูรายละเอียดที่ชีต LINKCHECK หรือในหน้าผู้ดูแล');
}
