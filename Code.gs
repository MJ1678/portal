/**
 * Resource Portal — Code.gs (v3.7)
 *
 * เสิร์ฟหน้าเว็บได้ 2 แบบ: (1) Apps Script เสิร์ฟ Index.html เอง  (2) หน้าเว็บบน GitHub Pages (โฟลเดอร์ docs/) เรียก doPost/doGet?boot=1 เป็น JSON
 *
 * ชีตที่ใช้: DATA (ลิงก์) · custom (ผู้ดูแล + ตั้งค่าหน้าเว็บ) · USERS (ผู้ใช้ทั่วไป) · LOG (สถิติ)
 *            DEVICES (ค่าที่จำแยกเครื่อง) · TRASH (ถังขยะ) · AUDIT (ประวัติการแก้ไข) · NOTES (โน้ตลับที่เข้ารหัส)  — ชีตที่ยังไม่มีจะถูกสร้างให้เอง
 *
 * ความปลอดภัย: รหัสผ่านเก็บแบบเข้ารหัส (SHA-256 + salt) · ล็อกอินแล้วได้โทเคนชั่วคราว (6 ชม.) ไม่ส่งรหัสผ่านซ้ำ
 *              ล็อกอินผิดเกิน 5 ครั้งจะถูกล็อก 10 นาที · รหัสผ่านแบบเก่า (ข้อความธรรมดา) จะถูกแปลงให้เองเมื่อล็อกอินสำเร็จ
 *              โน้ตลับ: เข้ารหัสก่อนลงชีต NOTES (HMAC-SHA256 CTR + ตรวจความถูกต้อง) กุญแจเก็บใน Script Properties (NOTE_KEY) ไม่อยู่ในชีต
 *              เฉพาะผู้ดูแลที่ล็อกอินเท่านั้นที่เรียกอ่าน/เขียนได้ และทุกครั้งที่เปิดดูจะบันทึกลง AUDIT (ไม่บันทึกเนื้อหา)
 */

const APP_VERSION = "3.7.8";
const DEFAULT_FOOTER = "Health, Safety & Environmental";
const DEFAULT_TITLE = "PORTAL";
const DEFAULT_SUB = "ศูนย์รวมลิงก์ที่ใช้ในแผนก";
// พื้นหลังสำรองเมื่อไม่ได้ตั้งภาพ — ถ้าอยากใช้ภาพแทน ให้เปลี่ยนเป็น 'url("https://...")'
const DEFAULT_BG_CSS = "linear-gradient(135deg,#0d1f1a 0%,#10302a 45%,#0a1a24 100%)";
// DATA: id | title | desc | link | category | status | tag | active | start | end | access | health | fails | icon | color | tag_at (วันที่ตั้งป้ายใหม่/อัปเดต)
const DATA_HEADERS = ['id', 'title', 'desc', 'link', 'category', 'status', 'tag', 'active', 'start', 'end', 'access', 'health', 'fails', 'icon', 'color', 'tag_at'];
const COLS = DATA_HEADERS.length;
const SESSION_TTL = 21600; // วินาที (6 ชม. = สูงสุดของ CacheService)
const CACHE_TTL = 300;     // แคชข้อมูล/ตั้งค่า 5 นาที (ล้างทันทีเมื่อมีการแก้ไข)
const TRASH_DAYS = 30, LOG_DAYS = 180;
const NOTE_MAX = 2000;     // โน้ตลับยาวสุด (ตัวอักษร)

// ---------- พื้นฐาน ----------
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sh_(n) { return ss_().getSheetByName(n); }
function tz_() { return ss_().getSpreadsheetTimeZone() || 'Asia/Bangkok'; }
function cache_() { return CacheService.getScriptCache(); }
function clip_(x, n) { return Array.from(String(x == null ? '' : x).trim()).slice(0, n).join(''); }
function catOf_(c) { return String(c == null ? '' : c).trim() || 'ทั่วไป'; }
function ymd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const s = String(v == null ? '' : v).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function api_(fn) { try { return fn(); } catch (e) { return { error: e.message || String(e) }; } }

// กันแอดมินหลายคนเขียนชีตชนกัน
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { throw new Error("ระบบกำลังบันทึกข้อมูลอยู่ กรุณาลองใหม่อีกครั้ง"); }
  try { return fn(); } finally { lock.releaseLock(); }
}

// แคชค่าขนาดใหญ่ (CacheService จำกัด ~100KB ต่อคีย์ จึงแบ่งเป็นก้อนๆ)
function cachePutBig_(key, str, ttl) {
  const size = 30000, n = Math.max(1, Math.ceil(str.length / size)), o = {};
  for (let i = 0; i < n; i++) o[key + ':' + i] = str.substr(i * size, size);
  o[key + ':n'] = String(n);
  try { cache_().putAll(o, ttl); } catch (e) {}
}
function cacheGetBig_(key) {
  const c = cache_(), n = Number(c.get(key + ':n'));
  if (!n) return null;
  const keys = []; for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  const got = c.getAll(keys); let out = '';
  for (let i = 0; i < n; i++) { const v = got[key + ':' + i]; if (v == null) return null; out += v; }
  return out;
}
function cacheDropBig_(key) {
  const c = cache_(), n = Number(c.get(key + ':n')) || 0, keys = [key + ':n'];
  for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  c.removeAll(keys);
}
function bust_() { cacheDropBig_('data'); cache_().remove('cfg2'); cache_().remove('stats'); }

// แก้ข้อมูลในชีตด้วยมือ → ล้างแคชให้เห็นผลทันที
function onEdit(e) {
  try {
    const n = e && e.range ? e.range.getSheet().getName() : '';
    if (n === 'DATA' || n === 'custom') bust_();
  } catch (x) {}
}

// ---------- รหัสผ่าน / ผู้ใช้ / เซสชัน ----------
function hex_(bytes) { return bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
// รูปแบบรหัสผ่านที่เก็บ: s2$<รอบ>$<salt>$<แฮช> (SHA-256 วนซ้ำ PW_ITER รอบ) — รูปแบบเก่า sha256$<salt>$<แฮช> (รอบเดียว) ยังล็อกอินได้
// และจะถูกแปลงเป็นรูปแบบใหม่เองเมื่อล็อกอินสำเร็จ
const PW_ITER = 400;
function hashPw_(pw, salt, iter) {
  salt = salt || Utilities.getUuid().replace(/-/g, '').slice(0, 16); iter = iter || PW_ITER;
  const sb = Utilities.newBlob(salt).getBytes();
  let d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pw, Utilities.Charset.UTF_8);
  for (let i = 1; i < iter; i++) d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, d.concat(sb));
  return 's2$' + iter + '$' + salt + '$' + hex_(d);
}
function hashLegacy_(pw, salt) {
  return 'sha256$' + salt + '$' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pw, Utilities.Charset.UTF_8));
}
function isHashed_(v) { return /^(sha256\$[0-9a-f]{16}|s2\$\d{1,5}\$[0-9a-f]{16})\$[0-9a-f]{64}$/.test(String(v)); }
function pwOk_(stored, input) {
  stored = String(stored == null ? '' : stored); input = String(input == null ? '' : input);
  if (isHashed_(stored)) {
    const p = stored.split('$');
    return p[0] === 's2' ? hashPw_(input, p[2], Number(p[1])) === stored : hashLegacy_(input, p[1]) === stored;
  }
  return stored !== '' && stored === input; // รหัสแบบเก่า (ยังไม่เข้ารหัส)
}
// ลายนิ้วมือของรหัสผ่านที่เก็บอยู่: โทเคนผูกกับค่านี้ เปลี่ยนรหัสผ่านแล้วโทเคนเก่าใช้ไม่ได้ทันที
function fpOf_(stored) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'fp:' + stored, Utilities.Charset.UTF_8)).slice(0, 16); }

function usersSheet_() {
  let s = sh_('USERS');
  if (!s) {
    s = ss_().insertSheet('USERS');
    s.getRange('A1:F1').setValues([['user', 'password', 'groups', 'name', 'active', 'links']]).setFontWeight('bold');
    s.getRange('A:B').setNumberFormat('@'); s.getRange('F:F').setNumberFormat('@'); s.setFrozenRows(1); s.setColumnWidths(1, 6, 150);
  }
  if (String(s.getRange('F1').getValue()).trim() === '') { // ผู้ใช้เดิมที่ยังไม่มีคอลัมน์ links
    s.getRange('F1').setValue('links').setFontWeight('bold'); s.getRange('F:F').setNumberFormat('@');
  }
  return s;
}
function readUsers_() {
  const s = sh_('USERS');
  if (!s || s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, 6).getValues().map((r, i) => {
    const user = String(r[0]).trim();
    return { row: i + 2, user: user, pw: r[1], groups: String(r[2]).split(',').map(x => x.trim()).filter(Boolean),
             name: String(r[3] || '').trim() || user, active: String(r[4]).toUpperCase() !== 'FALSE',
             links: String(r[5] == null ? '' : r[5]).split(',').map(x => x.trim()).filter(Boolean) }; // id ลิงก์ที่ให้สิทธิ์รายคน
  }).filter(u => u.user);
}
function userRow_(name) { const k = String(name).trim().toLowerCase(); return readUsers_().filter(u => u.user.toLowerCase() === k)[0] || null; }
function adminRows_() {
  const s = sh_('custom');
  if (!s || s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, 2).getValues()
    .map((r, i) => ({ row: i + 2, user: String(r[0]).trim(), pw: r[1] })).filter(a => a.user);
}

// ตรวจชื่อผู้ใช้/รหัสผ่าน → { admin, user, name, fp } หรือ null (รหัสแบบเก่า/แฮชรอบเดียวจะถูกแปลงเป็นแบบใหม่ที่นี่)
function authUser_(u, p) {
  u = String(u || '').trim(); p = String(p == null ? '' : p);
  if (!u || !p) return null;
  const k = u.toLowerCase(), fresh = pw => String(pw).indexOf('s2$') === 0;
  const a = adminRows_().filter(x => x.user.toLowerCase() === k && pwOk_(x.pw, p))[0];
  if (a) {
    let st = a.pw;
    if (!fresh(st)) { st = hashPw_(p); sh_('custom').getRange(a.row, 2).setNumberFormat('@').setValue(st); }
    return { admin: true, user: a.user, name: a.user, fp: fpOf_(st) };
  }
  const m = readUsers_().filter(x => x.user.toLowerCase() === k && x.active && pwOk_(x.pw, p))[0];
  if (m) {
    let st = m.pw;
    if (!fresh(st)) { st = hashPw_(p); sh_('USERS').getRange(m.row, 2).setNumberFormat('@').setValue(st); }
    return { admin: false, user: m.user, name: m.name, fp: fpOf_(st) };
  }
  return null;
}

// ล็อกอินผิดเกิน 5 ครั้งต่ออุปกรณ์ → ล็อกอุปกรณ์นั้น 10 นาที (คนนอกจึงล็อกบัญชี admin ของคุณจากเครื่องคุณไม่ได้)
// ถ้าบัญชีเดียวกันถูกเดารวมทุกอุปกรณ์เกิน 40 ครั้ง → อุปกรณ์ที่ไม่เคยล็อกอินบัญชีนี้สำเร็จใน 6 ชม. จะถูกล็อก และบันทึกลง AUDIT
// (เครื่องที่เพิ่งล็อกอินสำเร็จจึงยังเข้าได้ตามปกติ)
function login(u, p, d) {
  u = String(u || '').trim();
  const k = u.toLowerCase().slice(0, 40), dev = validDevice_(d) ? d : 'x', c = cache_();
  const fd = 'f:' + k + ':' + dev, fu = 'fu:' + k, okk = 'ok:' + k + ':' + dev;
  if (Number(c.get(fd) || 0) >= 5 || (!c.get(okk) && Number(c.get(fu) || 0) >= 40))
    return { success: false, message: "ลองผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่" };
  const w = authUser_(u, p);
  if (!w) {
    c.put(fd, String(Number(c.get(fd) || 0) + 1), 600);
    const n = Number(c.get(fu) || 0) + 1; c.put(fu, String(n), 600);
    if (n === 40) audit_('', 'พบการเดารหัสผ่าน (ล็อกอุปกรณ์ใหม่ 10 นาที)', k.slice(0, 40));
    return { success: false, message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" };
  }
  c.remove(fd); c.put(okk, '1', SESSION_TTL);
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  c.put('s:' + token, JSON.stringify({ admin: w.admin, user: w.user, fp: w.fp }), SESSION_TTL);
  return { success: true, admin: w.admin, name: w.name, token: token };
}
function logout(t) { if (t) cache_().remove('s:' + t); return true; }

// โทเคน → ผู้ใช้ปัจจุบัน (อ่านบัญชี/กลุ่ม/สถานะล่าสุดจากชีตทุกครั้ง) หรือ null
// บัญชีถูกลบ/ระงับ หรือเปลี่ยนรหัสผ่านแล้ว (ลายนิ้วมือรหัสไม่ตรง) → โทเคนเดิมใช้ไม่ได้ทันที
function who_(t) {
  if (!t) return null;
  const raw = cache_().get('s:' + t);
  if (!raw) return null;
  let s; try { s = JSON.parse(raw); } catch (e) { return null; }
  if (!s.fp) return null;
  if (s.admin) {
    const a = adminRows_().filter(x => x.user.toLowerCase() === String(s.user).toLowerCase())[0];
    if (!a || fpOf_(a.pw) !== s.fp) return null;
    return { admin: true, user: a.user, name: a.user, groups: [] };
  }
  const u = userRow_(s.user);
  if (!u || !u.active || fpOf_(u.pw) !== s.fp) return null;
  return { admin: false, user: u.user, name: u.name, groups: u.groups.map(g => g.toLowerCase()), links: u.links };
}
function needAdmin_(t) { const w = who_(t); if (!w || !w.admin) throw new Error("Unauthorized"); return w; }

// access: ว่าง = ทุกคนเห็น | login = ผู้ล็อกอินทุกคน | ชื่อกลุ่ม (คั่นด้วย ,) = เฉพาะกลุ่มนั้น
//         private = เฉพาะผู้ที่ถูกกำหนดสิทธิ์รายคน (คอลัมน์ links ของชีต USERS)
// นอกจากนี้ผู้ใช้ที่ได้รับสิทธิ์รายคน (links มี id ของลิงก์) จะเห็นลิงก์นั้นเสมอ
function canSee_(it, who) {
  const a = (it.access || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!a.length) return true;
  if (!who) return false;
  return who.admin || a.indexOf('login') > -1 || a.some(g => who.groups.indexOf(g) > -1) || (who.links || []).indexOf(String(it.id)) > -1;
}
function allGroups_() {
  const set = {};
  readUsers_().forEach(u => u.groups.forEach(g => { set[g] = 1; }));
  return Object.keys(set);
}

// ---------- ตั้งค่าหน้าเว็บ (ชีต custom) ----------
// C2=ภาพพื้นหลัง D2=blur(px) E2=footer F2=หัวเรื่อง G2=คำอธิบาย H2=ประกาศ I2=ระดับประกาศ J2=ประกาศถึงวันที่
// K2=ป้ายใหม่หมดอายุ(วัน; 0=ไม่หมดอายุ) L2=เบลอปุ่มลิงก์(px) M2=สีปุ่มลิงก์ N2=ความทึบสีปุ่ม(%) O2=ความมืดฉากหลัง(%)
// ย้ายภาพพื้นหลังเก่าที่อัปโหลดไว้ (portal-bg-*) ลงถังขยะ Drive เหลือเฉพาะภาพที่ใช้อยู่ตอนนี้ (ตั้งค่าไว้ใน image)
// ลบเฉพาะไฟล์ที่ระบบนี้สร้างเองในโฟลเดอร์ Portal Assets และเป็นแค่ย้ายลงถังขยะ (กู้คืนได้ 30 วัน) — ล้มเหลวก็ข้ามได้ ไม่กระทบการบันทึก
function pruneBackgrounds_(image) {
  try {
    const m = String(image || '').match(/\/d\/([\w-]{10,})/) || String(image || '').match(/[?&]id=([\w-]{10,})/) || String(image || '').match(/^([\w-]{10,})$/);
    const keep = m ? m[1] : '', it = DriveApp.getFoldersByName('Portal Assets');
    if (!it.hasNext()) return;
    const files = it.next().getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (/^portal-bg-\d+\.(jpg|png|webp)$/.test(f.getName()) && f.getId() !== keep) f.setTrashed(true);
    }
  } catch (e) { console.log('pruneBackgrounds_: ' + e); }
}
function bgSource_(raw) {
  const v = raw == null ? "" : String(raw).trim();
  if (!v) return "";
  const isDrive = /\/d\/[\w-]{10,}/.test(v) || /[?&]id=[\w-]{10,}/.test(v);
  if (/^https:\/\//i.test(v) && !isDrive) return /^[^\s"'()<>\\]+$/.test(v) ? v : "";
  const m = v.match(/\/d\/([\w-]{10,})/) || v.match(/[?&]id=([\w-]{10,})/) || v.match(/^([\w-]{10,})$/);
  return m ? "https://lh3.googleusercontent.com/u/0/d/" + m[1] : "";
}

function num_(x, d, lo, hi) {
  if (x === '' || x == null) return d;
  const n = parseFloat(x);
  return isNaN(n) ? d : Math.max(lo, Math.min(hi, n));
}
function cardBg_(hex, alpha) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || '')), n = m ? parseInt(m[1], 16) : 0;
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + (num_(alpha, 20, 0, 100) / 100).toFixed(2) + ')';
}
function readSettings_() {
  const c = cache_(), hit = c.get('cfg2');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  let v = ['', '', '', '', '', '', '', '', '', '', '', '', ''];
  try { const s = sh_('custom'); if (s) v = s.getRange("C2:O2").getValues()[0]; } catch (e) { console.log(e.toString()); }
  const t = x => (x == null ? '' : String(x).trim()), lv = t(v[6]), cc = t(v[10]);
  const st = {
    image: t(v[0]),
    blur: num_(v[1], 12, 0, 60),
    footer: t(v[2]) || DEFAULT_FOOTER,
    title: t(v[3]) || DEFAULT_TITLE,
    sub: t(v[4]) || DEFAULT_SUB,
    banner: t(v[5]),
    bannerLevel: ['info', 'warn', 'danger'].indexOf(lv) > -1 ? lv : 'info',
    bannerUntil: ymd_(v[7]),
    newDays: Math.round(num_(v[8], 14, 0, 365)),
    cardBlur: num_(v[9], 6, 0, 30),
    cardColor: /^#[0-9a-fA-F]{6}$/.test(cc) ? cc.toLowerCase() : '#000000',
    cardAlpha: num_(v[11], 20, 0, 90),
    overlay: num_(v[12], 50, 0, 90)
  };
  try { c.put('cfg2', JSON.stringify(st), CACHE_TTL); } catch (e) {}
  return st;
}
function publicSettings_(st) {
  const src = bgSource_(st.image);
  const live = st.banner && (!st.bannerUntil || today_() <= st.bannerUntil);
  return { bgCss: src ? 'url("' + src + '")' : DEFAULT_BG_CSS, defBg: DEFAULT_BG_CSS, blur: st.blur + 'px',
           overlay: st.overlay, cardBlur: st.cardBlur + 'px', cardBg: cardBg_(st.cardColor, st.cardAlpha),
           footer: st.footer, title: st.title, sub: st.sub,
           banner: live ? { text: st.banner, level: st.bannerLevel } : null };
}
function getFooter_() { return readSettings_().footer; }

// ---------- JSON API (ให้หน้าเว็บที่โฮสต์บน GitHub Pages เรียกใช้) ----------
// หน้าเว็บส่ง POST (Content-Type: text/plain) เป็น JSON {fn, args} แล้วได้ {ok, result} หรือ {ok:false, error} กลับมา
// เรียกได้เฉพาะฟังก์ชันที่ลงชื่อไว้ในรายการนี้ (ฟังก์ชันตั้งค่า เช่น setup / installTriggers เรียกจากภายนอกไม่ได้)
// สิทธิ์ของแต่ละฟังก์ชันยังตรวจด้วยโทเคนล็อกอินเหมือนเดิม
function apiMap_() {
  return { login, logout, getData, getStats, getSettings, saveSettings, uploadBackground, changePassword,
           listAudit, getNote, saveNote, saveData, updateData, setActive, deleteData, listTrash, restoreData,
           purgeData, emptyTrash, moveData, reorderData, renameCategory, moveCategory, listUsers, saveUser,
           setUserActive, deleteUser, logClick, checkLinksNow, getPrefs, savePrefs, startup };
}
function jsonOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const fn = String(req.fn || ''), map = apiMap_();
    if (!Object.prototype.hasOwnProperty.call(map, fn)) throw new Error("ไม่รู้จักคำสั่งนี้");
    return jsonOut_({ ok: true, result: map[fn].apply(null, Array.isArray(req.args) ? req.args : []) });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doGet(e) {
  if (e && e.parameter && e.parameter.boot) { // โหมด API: ค่าตั้งค่าหน้าเว็บ (ชื่อ/พื้นหลัง/ประกาศ ฯลฯ) สำหรับ GitHub Pages
    try { return jsonOut_(Object.assign(publicSettings_(readSettings_()), { version: APP_VERSION })); }
    catch (err) { return jsonOut_({ error: err && err.message ? err.message : String(err) }); }
  }
  const pub = publicSettings_(readSettings_());
  const admin = !!(e && e.parameter && e.parameter.page === 'admin');
  const tmp = HtmlService.createTemplateFromFile('Index');
  tmp.adminPage = admin; // หน้าปกติไม่มีโค้ดส่วนผู้ดูแลเลย (บล็อก <? if (adminPage) { ?> ใน Index.html) ส่วน ?page=admin ได้ครบ
  tmp.bgCss = pub.bgCss; tmp.blurAmount = pub.blur;
  tmp.overlayVal = (pub.overlay / 100).toFixed(2); tmp.cardBlurPx = pub.cardBlur; tmp.cardBgCss = pub.cardBg;
  tmp.pageTitle = pub.title; tmp.pageSub = pub.sub; tmp.footerText = pub.footer;
  tmp.version = APP_VERSION;
  tmp.boot = JSON.stringify(pub).replace(/</g, '\\u003c'); // ส่งค่าตั้งค่าให้หน้าเว็บ (กัน </script>)
  return tmp.evaluate().setTitle(admin ? 'Resource Portal · ผู้ดูแล' : 'Resource Portal')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getSettings(t) {
  return api_(() => {
    needAdmin_(t);
    const st = readSettings_();
    let appUrl = ''; try { appUrl = ScriptApp.getService().getUrl(); } catch (e) {}
    return { raw: st, pub: publicSettings_(st), appUrl: appUrl };
  });
}

// บันทึกบางส่วนได้: ส่งมาเฉพาะช่องที่ต้องการแก้ ช่องที่ไม่ส่งจะคงค่าเดิม
function saveSettings(f, t) {
  return api_(() => {
    needAdmin_(t); f = f || {};
    const cur = readSettings_(), has = k => Object.prototype.hasOwnProperty.call(f, k), g = (k, d) => has(k) ? f[k] : d;
    const image = clip_(g('image', cur.image), 500);
    if (image && !bgSource_(image)) throw new Error("ลิงก์หรือรหัสภาพไม่ถูกต้อง (ใช้รหัสไฟล์ Drive, ลิงก์แชร์ Drive หรือ https://...)");
    const lvIn = g('bannerLevel', cur.bannerLevel), lv = ['info', 'warn', 'danger'].indexOf(lvIn) > -1 ? lvIn : 'info';
    const cc = String(g('cardColor', cur.cardColor)), cardColor = /^#[0-9a-fA-F]{6}$/.test(cc) ? cc.toLowerCase() : '#000000';
    const row = [
      image,
      num_(g('blur', cur.blur), 12, 0, 60),
      clip_(g('footer', cur.footer), 80) || DEFAULT_FOOTER,
      clip_(g('title', cur.title), 12) || DEFAULT_TITLE,
      clip_(g('sub', cur.sub), 80) || DEFAULT_SUB,
      clip_(g('banner', cur.banner), 200),
      lv,
      ymd_(g('bannerUntil', cur.bannerUntil)),
      Math.round(num_(g('newDays', cur.newDays), 14, 0, 365)),
      num_(g('cardBlur', cur.cardBlur), 6, 0, 30),
      cardColor,
      num_(g('cardAlpha', cur.cardAlpha), 20, 0, 90),
      num_(g('overlay', cur.overlay), 50, 0, 90)
    ];
    withLock_(() => {
      const s = sh_('custom');
      if (!s) throw new Error("ไม่พบชีต 'custom'");
      ['title', 'subtitle', 'banner', 'banner_level', 'banner_until', 'new_days', 'card_blur', 'card_color', 'card_alpha', 'overlay'].forEach((h, i) => {
        const c = s.getRange(1, 6 + i); if (c.getValue() === '') c.setValue(h).setFontWeight('bold');
      });
      s.getRange('J2').setNumberFormat('@');
      s.getRange('C2:O2').setValues([row]);
    });
    bust_(); audit_(t, 'แก้ไขการตั้งค่า', '');
    pruneBackgrounds_(image);
    return { ok: true, settings: publicSettings_(readSettings_()) };
  });
}

// อัปโหลดภาพพื้นหลัง (หน้าเว็บย่อเป็น JPEG ก่อนส่ง) → เก็บในโฟลเดอร์ Drive "Portal Assets" แล้วคืนรหัสไฟล์
function uploadBackground(dataUrl, t) {
  return api_(() => {
    needAdmin_(t);
    const str = String(dataUrl || ''), m = /^data:(image\/(?:jpeg|png|webp));base64,/.exec(str);
    if (!m) throw new Error("ไฟล์ภาพไม่ถูกต้อง (รองรับ JPG / PNG / WEBP)");
    const bytes = Utilities.base64Decode(str.slice(m[0].length));
    if (bytes.length > 8 * 1024 * 1024) throw new Error("ไฟล์ใหญ่เกินไป (สูงสุด 8 MB)");
    const ext = m[1] === 'image/png' ? '.png' : m[1] === 'image/webp' ? '.webp' : '.jpg';
    const it = DriveApp.getFoldersByName('Portal Assets');
    const folder = it.hasNext() ? it.next() : DriveApp.createFolder('Portal Assets');
    const file = folder.createFile(Utilities.newBlob(bytes, m[1], 'portal-bg-' + Date.now() + ext));
    let shared = 'anyone';
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
    catch (e1) {
      try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); shared = 'domain'; }
      catch (e2) { shared = 'none'; }
    }
    return { ok: true, id: file.getId(), shared: shared };
  });
}

// เปลี่ยนรหัสผ่านของผู้ดูแลที่ล็อกอินอยู่
function changePassword(newPass, t) {
  return api_(() => {
    const w = needAdmin_(t), np = String(newPass || '');
    if (np.length < 6 || np.length > 64) throw new Error("รหัสผ่านใหม่ต้องยาว 6–64 ตัวอักษร");
    withLock_(() => {
      const a = adminRows_().filter(x => x.user.toLowerCase() === w.user.toLowerCase())[0];
      if (!a) throw new Error("ไม่พบบัญชีผู้ดูแล");
      sh_('custom').getRange(a.row, 2).setNumberFormat('@').setValue(hashPw_(np));
    });
    audit_(t, 'เปลี่ยนรหัสผ่านผู้ดูแล', w.user);
    return { ok: true };
  });
}

// ---------- ประวัติการแก้ไข ----------
function audit_(t, action, target, detail) {
  try {
    const w = who_(t);
    let s = sh_('AUDIT');
    if (!s) { s = ss_().insertSheet('AUDIT'); s.getRange('A1:E1').setValues([['time', 'user', 'action', 'target', 'detail']]).setFontWeight('bold'); s.setFrozenRows(1); }
    s.appendRow([new Date(), w ? w.user : '', action, target || '', detail || '']);
  } catch (e) {}
}
function listAudit(t) {
  return api_(() => {
    needAdmin_(t);
    const s = sh_('AUDIT');
    if (!s || s.getLastRow() < 2) return { rows: [] };
    const n = Math.min(150, s.getLastRow() - 1), z = tz_();
    const rows = s.getRange(s.getLastRow() - n + 1, 1, n, 5).getValues().map(r => ({
      t: r[0] instanceof Date ? Utilities.formatDate(r[0], z, 'yyyy-MM-dd HH:mm') : String(r[0]),
      u: String(r[1]), a: String(r[2]), x: String(r[3]), d: String(r[4]) })).reverse();
    return { rows: rows };
  });
}

// ---------- โน้ตลับ (ชีต NOTES: id | note (เข้ารหัส) | updated | by) ----------
// เก็บบันทึกช่วยจำ/รหัสผ่านของแต่ละลิงก์ แยกจากชีต DATA เพื่อไม่ให้ติดไปกับแคชหรือข้อมูลที่ส่งให้ผู้ใช้ทั่วไป
// เข้ารหัส: HMAC-SHA256 ทำงานเป็นตัวสร้างสตรีมกุญแจแบบ CTR (XOR กับข้อความ) แล้วเซ็นกำกับด้วย HMAC (encrypt-then-MAC) ผูกกับ id ของลิงก์
// กุญแจหลัก NOTE_KEY สุ่มสร้างเองครั้งแรกที่ใช้งาน เก็บใน Script Properties (Project Settings) ไม่อยู่ในชีต
// ข้อควรระวัง: ห้ามลบ NOTE_KEY และควรสำรองค่าไว้ที่ปลอดภัย — ถ้าหายจะถอดรหัสโน้ตเดิมไม่ได้
let NOTE_KEYS_ = null;
function sb_(x) { x = x & 255; return x > 127 ? x - 256 : x; } // ไบต์แบบมีเครื่องหมาย (รูปแบบที่ Apps Script ใช้)
function strBytes_(s) { return Utilities.newBlob(String(s)).getBytes(); }
function noteKeys_() { // เรียกนอก withLock_ เสมอ (ตอนสร้างกุญแจครั้งแรกจะล็อกเอง)
  if (NOTE_KEYS_) return NOTE_KEYS_;
  const props = PropertiesService.getScriptProperties();
  let master = props.getProperty('NOTE_KEY');
  if (!master) {
    withLock_(() => {
      master = props.getProperty('NOTE_KEY');
      if (!master) {
        master = [1, 2, 3, 4].map(() => Utilities.getUuid().replace(/-/g, '')).join('');
        props.setProperty('NOTE_KEY', master);
      }
    });
  }
  NOTE_KEYS_ = {
    enc: Utilities.computeHmacSha256Signature('portal-note-enc', master),
    mac: Utilities.computeHmacSha256Signature('portal-note-mac', master)
  };
  return NOTE_KEYS_;
}
function noteNonce_() { // 16 ไบต์สุ่มต่อโน้ตต่อการบันทึกแต่ละครั้ง
  const h = Utilities.getUuid().replace(/-/g, ''), b = [];
  for (let i = 0; i < 32; i += 2) b.push(sb_(parseInt(h.substr(i, 2), 16)));
  return b;
}
function noteCtr_(encKey, nonce, data) { // XOR ข้อมูลกับสตรีมกุญแจ (เข้ารหัสและถอดรหัสใช้ฟังก์ชันเดียวกัน)
  const out = new Array(data.length);
  for (let off = 0, ctr = 0; off < data.length; off += 32, ctr++) {
    const ks = Utilities.computeHmacSha256Signature(nonce.concat([sb_(ctr >>> 24), sb_(ctr >>> 16), sb_(ctr >>> 8), sb_(ctr)]), encKey);
    for (let j = 0; j < 32 && off + j < data.length; j++) out[off + j] = sb_(data[off + j] ^ ks[j]);
  }
  return out;
}
function noteTag_(macKey, id, body) { return Utilities.computeHmacSha256Signature(strBytes_(id).concat([0], body), macKey); }
function noteEnc_(id, plain) {
  const k = noteKeys_(), nonce = noteNonce_(), body = nonce.concat(noteCtr_(k.enc, nonce, strBytes_(plain)));
  return 'n1:' + Utilities.base64Encode(body.concat(noteTag_(k.mac, id, body)));
}
function noteDec_(id, stored) {
  const s = String(stored == null ? '' : stored);
  if (s.indexOf('n1:') !== 0) throw new Error("รูปแบบโน้ตไม่ถูกต้อง");
  const all = Utilities.base64Decode(s.slice(3));
  if (all.length < 48) throw new Error("ข้อมูลโน้ตเสียหาย");
  const body = all.slice(0, all.length - 32), tag = all.slice(all.length - 32), k = noteKeys_(), want = noteTag_(k.mac, id, body);
  let diff = 0; for (let i = 0; i < 32; i++) diff |= (tag[i] ^ want[i]);
  if (diff !== 0) throw new Error("ถอดรหัสโน้ตไม่สำเร็จ (กุญแจ NOTE_KEY ไม่ตรง หรือข้อมูลถูกแก้ไข)");
  return Utilities.newBlob(noteCtr_(k.enc, body.slice(0, 16), body.slice(16))).getDataAsString('UTF-8');
}

function notesSheet_() {
  let s = sh_('NOTES');
  if (!s) {
    s = ss_().insertSheet('NOTES');
    s.getRange('A1:D1').setValues([['id', 'note (encrypted)', 'updated', 'by']]).setFontWeight('bold');
    s.getRange('A:B').setNumberFormat('@'); s.setFrozenRows(1); s.setColumnWidth(1, 150); s.setColumnWidth(2, 360);
    s.getRange('B1').setNote('โน้ตที่เข้ารหัสแล้ว — แก้ไขหรือลบด้วยมือไม่ได้ผลลัพธ์ที่อ่านได้ ใช้หน้าเว็บ (ผู้ดูแล) แทน');
  }
  return s;
}
function noteRow_(s, id) {
  const n = s.getLastRow(); if (n < 2) return -1;
  const v = s.getRange(2, 1, n - 1, 1).getValues(), k = String(id).trim();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim() === k) return i + 2;
  return -1;
}
function noteIds_() { // { id: 1 } ของลิงก์ที่มีโน้ต (ไม่ถอดรหัส)
  const s = sh_('NOTES'), o = {};
  if (!s || s.getLastRow() < 2) return o;
  s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(r => { const id = String(r[0]).trim(); if (id && String(r[1]).trim()) o[id] = 1; });
  return o;
}
function noteId_(id) {
  id = String(id == null ? '' : id).trim();
  if (!/^[\w.-]{1,40}$/.test(id)) throw new Error("รหัสลิงก์ไม่ถูกต้อง");
  return id;
}
function dropNotes_(ids) { // ลบโน้ตของลิงก์เหล่านี้ (เรียกในหรือนอก withLock_ ก็ได้)
  const s = sh_('NOTES'); if (!s || s.getLastRow() < 2) return;
  const set = {}; ids.forEach(i => { set[String(i).trim()] = 1; });
  const v = s.getRange(2, 1, s.getLastRow() - 1, 1).getValues();
  for (let i = v.length - 1; i >= 0; i--) if (set[String(v[i][0]).trim()]) s.deleteRow(i + 2);
}
function pruneNotes_() { // ลบโน้ตกำพร้า (ลิงก์ไม่อยู่ทั้งใน DATA และ TRASH แล้ว)
  const s = sh_('NOTES'); if (!s || s.getLastRow() < 2) return;
  const live = {};
  [sh_('DATA'), trashGet_()].forEach(sheet => {
    if (sheet && sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().forEach(r => { live[String(r[0]).trim()] = 1; });
  });
  const v = s.getRange(2, 1, s.getLastRow() - 1, 1).getValues();
  for (let i = v.length - 1; i >= 0; i--) if (!live[String(v[i][0]).trim()]) s.deleteRow(i + 2);
}

function getNote(id, t) {
  return api_(() => {
    needAdmin_(t); id = noteId_(id);
    const d = sh_('DATA'), dr = d ? findRow_(d, id) : -1;
    if (dr < 0) throw new Error("ไม่พบลิงก์นี้ (อาจถูกลบไปแล้ว)");
    const s = sh_('NOTES'), r = s ? noteRow_(s, id) : -1;
    if (r < 0) return { note: '', updated: '' };
    const row = s.getRange(r, 1, 1, 4).getValues()[0];
    const note = noteDec_(id, row[1]);
    audit_(t, 'เปิดดูโน้ตลับ', String(d.getRange(dr, 2).getValue()));
    return { note: note, updated: row[2] instanceof Date ? Utilities.formatDate(row[2], tz_(), 'yyyy-MM-dd HH:mm') : String(row[2]) };
  });
}
function saveNote(id, text, t) {
  return api_(() => {
    const w = needAdmin_(t); id = noteId_(id);
    const plain = String(text == null ? '' : text).replace(/\r\n/g, '\n');
    if (Array.from(plain).length > NOTE_MAX) throw new Error("โน้ตยาวเกิน " + NOTE_MAX + " ตัวอักษร");
    noteKeys_(); // สร้าง/โหลดกุญแจก่อนเข้า lock
    const has = plain.trim() !== '';
    let title = '';
    withLock_(() => {
      const d = sh_('DATA'), dr = d ? findRow_(d, id) : -1;
      if (dr < 0) throw new Error("ไม่พบลิงก์นี้ (อาจถูกลบไปแล้ว)");
      title = String(d.getRange(dr, 2).getValue());
      const s = notesSheet_(), r = noteRow_(s, id);
      if (!has) { if (r > 0) s.deleteRow(r); return; }
      const row = [id, noteEnc_(id, plain), new Date(), w.user];
      if (r > 0) s.getRange(r, 1, 1, 4).setValues([row]); else s.appendRow(row);
    });
    audit_(t, has ? 'บันทึกโน้ตลับ' : 'ลบโน้ตลับ', title);
    return { ok: true, has: has };
  });
}

// ---------- ข้อมูลลิงก์ (ชีต DATA) ----------
function ensureHeaders_(s) {
  const cur = s.getRange(1, 1, 1, COLS).getValues()[0];
  let changed = false;
  DATA_HEADERS.forEach((h, i) => { if (cur[i] === '' || cur[i] == null) { s.getRange(1, i + 1).setValue(h).setFontWeight('bold'); changed = true; } });
  if (changed) { s.getRange('A:A').setNumberFormat('@'); s.getRange('I:J').setNumberFormat('@'); s.getRange('P:P').setNumberFormat('@'); }
}

// แถวที่มีป้าย (ใหม่/อัปเดต) แต่ยังไม่มีวันที่ตั้งป้าย: ใช้วันที่จาก id (ถ้าเป็นเวลาสร้าง) ไม่งั้นใช้วันนี้
function ensureTagDates_(s) {
  const n = s.getLastRow();
  if (n < 2) return;
  const ids = s.getRange(2, 1, n - 1, 1).getValues(), tg = s.getRange(2, 7, n - 1, 1).getValues(), at = s.getRange(2, 16, n - 1, 1).getValues();
  let ch = false;
  for (let i = 0; i < n - 1; i++) {
    if (String(tg[i][0]).trim() && !ymd_(at[i][0])) {
      const ms = Number(ids[i][0]);
      at[i][0] = (ms > 1e12 && ms < 3e12) ? Utilities.formatDate(new Date(ms), tz_(), 'yyyy-MM-dd') : today_();
      ch = true;
    }
  }
  if (ch) { const c = s.getRange(2, 16, n - 1, 1); c.setNumberFormat('@'); c.setValues(at); }
}

function daysSince_(d) {
  const a = Date.parse(d + 'T00:00:00Z'), b = Date.parse(today_() + 'T00:00:00Z');
  return isNaN(a) ? 0 : Math.floor((b - a) / 86400000);
}
// ป้ายหมดอายุเองหลัง nd วัน (0 = ไม่หมดอายุ): คืนรายการที่ล้างป้ายแล้ว / ผู้ดูแลเห็นจำนวนวันที่เหลือ (tagLeft) และธง tagExpired
function applyTagExpiry_(items, nd, admin) {
  return items.map(it => {
    if (!it.tag) return it;
    const o = Object.assign({}, it), at = ymd_(it.tag_at);
    if (nd > 0 && at) {
      const left = nd - daysSince_(at);
      if (left <= 0) { o.tag = ''; o.tagExpired = '1'; } else if (admin) o.tagLeft = left;
    }
    return o;
  });
}

// แถวที่พิมพ์เพิ่มเองในชีตแต่ยังไม่มี id จะได้ id อัตโนมัติ (ไม่งั้นระบบจะมองไม่เห็นแถวนั้น)
function ensureIds_(s) {
  const n = s.getLastRow();
  if (n < 2 || s.getRange("A1").getValue().toString().trim().toLowerCase() !== 'id') return;
  const v = s.getRange(2, 1, n - 1, 2).getValues(), t = new Date().getTime();
  let changed = false;
  v.forEach((r, i) => { if (!r[0] && r[1]) { r[0] = String(t + i); changed = true; } });
  if (changed) {
    const c = s.getRange(2, 1, n - 1, 1);
    c.setNumberFormat("@"); c.setValues(v.map(r => [r[0]]));
  }
}

// วันที่เป็นข้อความ yyyy-MM-dd ตามเขตเวลาของชีต (วันที่รูปแบบอื่นที่พิมพ์เองในชีตจะถูกแปลงให้) — เทียบเป็น "วัน" ไม่ใช่เวลา UTC
function dayOf_(v) {
  const k = ymd_(v); if (k) return k;
  const s = String(v == null ? '' : v).trim(); if (!s) return '';
  const d = new Date(s); return isNaN(d) ? '' : Utilities.formatDate(d, tz_(), 'yyyy-MM-dd');
}
function isLive_(it) {
  if (String(it.active).toUpperCase() === 'FALSE') return false;
  const td = today_(), s = dayOf_(it.start), e = dayOf_(it.end);
  if (s && td < s) return false;   // ถึงวันเริ่มแล้วจึงแสดง (00:00 ตามเขตเวลาชีต)
  if (e && td > e) return false;   // แสดงถึงสิ้นวันสุดท้าย
  return true;
}

function needsRepair_(s) {
  if (s.getRange(1, 1, 1, COLS).getValues()[0].some(h => h === '' || h == null)) return true;
  const n = s.getLastRow(); if (n < 2) return false;
  return s.getRange(2, 1, n - 1, COLS).getValues().some(r => (!r[0] && r[1]) || (String(r[6]).trim() && !ymd_(r[15])));
}
// อ่านลิงก์ทั้งหมด (ผ่านแคช 5 นาที — ล้างทันทีเมื่อมีการแก้ไข)
function loadItems_() {
  const hit = cacheGetBig_('data');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const sheet = sh_('DATA');
  if (!sheet) throw new Error("ไม่พบชีต 'DATA'");
  if (needsRepair_(sheet)) { // งานซ่อมชีต (เติมหัวคอลัมน์/id/วันที่ป้าย) ทำในล็อกเท่านั้น และทำเมื่อจำเป็นจริง ๆ — ผู้เข้าชมหลายคนพร้อมกันจะไม่สร้าง id ชนกัน
    try { withLock_(() => { ensureHeaders_(sheet); ensureIds_(sheet); ensureTagDates_(sheet); }); } catch (e) { console.log(e.toString()); }
  }
  const data = sheet.getDataRange().getDisplayValues();
  const h = data[0].map(x => x.toString().trim().toLowerCase());
  const items = data.slice(1).filter(r => r[0]).map(r => { const o = {}; h.forEach((k, i) => { if (k) o[k] = r[i]; }); return o; });
  cachePutBig_('data', JSON.stringify(items), CACHE_TTL);
  return items;
}

function getData(t) {
  return api_(() => {
    const who = who_(t), admin = !!(who && who.admin);
    let items = applyTagExpiry_(loadItems_(), readSettings_().newDays, admin);
    if (admin) { // ผู้ดูแลเห็นเพียงว่าลิงก์ไหนมีโน้ต (hasNote) ไม่ได้รับเนื้อหา
      const nid = noteIds_();
      items = items.map(it => nid[String(it.id)] ? Object.assign({}, it, { hasNote: '1' }) : it);
    } else {
      items = items.filter(it => isLive_(it) && canSee_(it, who)).map(it => { const o = Object.assign({}, it); delete o.access; delete o.fails; delete o.tag_at; delete o.tagExpired; return o; });
    }
    return { items: items, version: APP_VERSION, footer: getFooter_(), session: !!who, groups: admin ? allGroups_() : undefined };
  });
}

function findRow_(s, id) {
  const n = s.getLastRow();
  if (n < 2) return -1;
  const ids = s.getRange(1, 1, n, 1).getValues();
  for (let i = 1; i < ids.length; i++) if (ids[i][0].toString().trim() === id.toString().trim()) return i + 1;
  return -1;
}

function cleanForm_(f) {
  f = f || {};
  const title = clip_(f.title, 120);
  if (!title) throw new Error("กรุณาระบุชื่อระบบ");
  const link = String(f.link || '').trim();
  if (!/^https?:\/\/\S+$/i.test(link) || link.length > 1500) throw new Error("ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://");
  return { title: title, desc: clip_(f.desc, 300), link: link, category: clip_(f.category, 60),
           status: ['ok', 'maintenance', 'down'].indexOf(f.status) > -1 ? f.status : '',
           tag: ['new', 'updated'].indexOf(f.tag) > -1 ? f.tag : '',
           start: ymd_(f.start), end: ymd_(f.end), access: clip_(f.access, 200), icon: clip_(f.icon, 6),
           color: /^#[0-9a-fA-F]{6}$/.test(String(f.color || '')) ? String(f.color).toLowerCase() : '' };
}
function rowOf_(id, f) {
  return [id, f.title, f.desc, f.link, f.category, f.status, f.tag, 'TRUE', f.start, f.end, f.access, '', '', f.icon, f.color, f.tagAt || ''];
}

function saveData(f, t) {
  return api_(() => {
    needAdmin_(t);
    const c = cleanForm_(f);
    c.tagAt = c.tag ? today_() : '';
    withLock_(() => { const s = sh_('DATA'); ensureHeaders_(s); s.appendRow(rowOf_(String(new Date().getTime()), c)); });
    bust_(); audit_(t, 'เพิ่มลิงก์', c.title);
    return getData(t);
  });
}

function updateData(id, f, t) {
  return api_(() => {
    needAdmin_(t);
    const c = cleanForm_(f);
    withLock_(() => {
      const s = sh_('DATA'); ensureHeaders_(s);
      const r = findRow_(s, id);
      if (r < 0) throw new Error("ไม่พบรายการนี้ในชีต DATA (อาจถูกลบหรือแก้ไขไปแล้ว)");
      const v = rowOf_(id, c), oldLink = String(s.getRange(r, 4).getValue());
      s.getRange(r, 1, 1, 7).setValues([v.slice(0, 7)]);   // คงค่าเปิด/ปิด (คอลัมน์ H) ไว้ตามเดิม
      s.getRange(r, 9, 1, 3).setValues([v.slice(8, 11)]);  // start, end, access
      s.getRange(r, 14).setValue(v[13]);                   // icon
      s.getRange(r, 15).setValue(v[14]);                   // color (สีกรอบ)
      // วันที่ตั้งป้าย: เริ่มนับใหม่เมื่อเปลี่ยนป้าย หรือเลือกป้ายซ้ำหลังหมดอายุ; ล้างป้าย = ล้างวันที่
      const oldTag = String(s.getRange(r, 7).getValue()).trim(), oldAt = ymd_(s.getRange(r, 16).getValue()), nd = readSettings_().newDays;
      const expired = nd > 0 && oldAt && daysSince_(oldAt) >= nd;
      const newAt = !c.tag ? '' : ((c.tag !== oldTag || expired || !oldAt) ? today_() : oldAt);
      const pc = s.getRange(r, 16); pc.setNumberFormat('@'); pc.setValue(newAt);
      if (oldLink !== c.link) s.getRange(r, 12, 1, 2).setValues([['', '']]); // เปลี่ยนลิงก์ → ล้างผลตรวจเดิม
    });
    bust_(); audit_(t, 'แก้ไขลิงก์', c.title);
    return getData(t);
  });
}

function setActive(id, active, t) {
  return api_(() => {
    needAdmin_(t); let title = '';
    withLock_(() => {
      const s = sh_('DATA'), r = findRow_(s, id);
      if (r > 0) { title = String(s.getRange(r, 2).getValue()); s.getRange(r, 8).setValue(active ? 'TRUE' : 'FALSE'); }
    });
    bust_(); audit_(t, active ? 'เปิดลิงก์' : 'ซ่อนลิงก์', title);
    return getData(t);
  });
}

// ลบ = ย้ายไปชีต TRASH (กู้คืนได้ภายใน 30 วัน) — โน้ตลับของลิงก์ยังเก็บไว้ จะกลับมาพร้อมตอนกู้คืน
// เปิดชีต TRASH (ถ้ามี) และปรับโครงสร้างเก่า (ก่อนมีคอลัมน์ color) ให้เข้ากับโครงสร้างใหม่
function trashGet_() {
  const s = ss_().getSheetByName('TRASH');
  if (!s) return null;
  const hdr = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0], at = hdr.indexOf('deleted_at') + 1;
  if (at > 0 && at < COLS + 1) {
    s.insertColumnsBefore(at, COLS + 1 - at);
    for (let k = at; k <= COLS; k++) s.getRange(1, k).setValue(DATA_HEADERS[k - 1]).setFontWeight('bold');
  }
  return s;
}
function trashSheet_() {
  let s = trashGet_();
  if (!s) {
    s = ss_().insertSheet('TRASH');
    s.getRange(1, 1, 1, COLS + 2).setValues([DATA_HEADERS.concat(['deleted_at', 'deleted_by'])]).setFontWeight('bold');
    s.getRange('A:A').setNumberFormat('@'); s.setFrozenRows(1);
  }
  return s;
}
function trashList_() {
  const s = trashGet_();
  if (!s || s.getLastRow() < 2) return [];
  const z = tz_();
  return s.getRange(2, 1, s.getLastRow() - 1, COLS + 2).getValues().map(r => ({
    id: String(r[0]), title: String(r[1]), category: catOf_(r[4]),
    at: r[COLS] instanceof Date ? Utilities.formatDate(r[COLS], z, 'yyyy-MM-dd HH:mm') : String(r[COLS]), by: String(r[COLS + 1]) })).filter(x => x.id).reverse();
}
function deleteData(id, t) {
  return api_(() => {
    const w = needAdmin_(t); let title = '';
    withLock_(() => {
      const s = sh_('DATA'), r = findRow_(s, id);
      if (r < 0) return;
      const row = s.getRange(r, 1, 1, COLS).getValues()[0];
      title = String(row[1]);
      trashSheet_().appendRow(row.concat([new Date(), w.user]));
      s.deleteRow(r);
    });
    bust_(); audit_(t, 'ลบลิงก์ (ย้ายไปถังขยะ)', title);
    return getData(t);
  });
}
function listTrash(t) { return api_(() => { needAdmin_(t); return { items: trashList_() }; }); }
function restoreData(id, t) {
  return api_(() => {
    needAdmin_(t); let title = '';
    withLock_(() => {
      const s = trashGet_();
      if (!s || s.getLastRow() < 2) throw new Error("ไม่พบรายการในถังขยะ");
      const ids = s.getRange(2, 1, s.getLastRow() - 1, 1).getValues();
      let r = -1; for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === String(id).trim()) { r = i + 2; break; }
      if (r < 0) throw new Error("ไม่พบรายการในถังขยะ");
      const row = s.getRange(r, 1, 1, COLS).getValues()[0];
      title = String(row[1]);
      sh_('DATA').appendRow(row);
      s.deleteRow(r);
    });
    bust_(); audit_(t, 'กู้คืนลิงก์', title);
    const d = getData(t); d.trash = trashList_(); return d;
  });
}
function purgeData(id, t) {
  return api_(() => {
    needAdmin_(t);
    withLock_(() => {
      const s = trashGet_(); if (!s || s.getLastRow() < 2) return;
      const ids = s.getRange(2, 1, s.getLastRow() - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === String(id).trim()) { s.deleteRow(i + 2); dropNotes_([id]); break; }
    });
    audit_(t, 'ลบถาวร', String(id));
    return { trash: trashList_() };
  });
}
function emptyTrash(t) {
  return api_(() => {
    needAdmin_(t);
    withLock_(() => {
      const s = trashGet_();
      if (s && s.getLastRow() > 1) {
        dropNotes_(s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(r => r[0]));
        s.deleteRows(2, s.getLastRow() - 1);
      }
    });
    audit_(t, 'ล้างถังขยะ', '');
    return { trash: [] };
  });
}

// ย้ายขึ้น/ลงภายในหมวดหมู่เดียวกัน
function moveData(id, dir, t) {
  return api_(() => {
    needAdmin_(t);
    withLock_(() => {
      const s = sh_('DATA'), n = s.getLastRow(), all = s.getRange(1, 1, n, 5).getValues();
      const r = findRow_(s, id);
      if (r < 0) throw new Error("ไม่พบรายการนี้ในชีต DATA (อาจถูกลบหรือแก้ไขไปแล้ว)");
      const cat = catOf_(all[r - 1][4]), step = dir === 'up' ? -1 : 1;
      let k = r + step;
      while (k > 1 && k <= n && catOf_(all[k - 1][4]) !== cat) k += step;
      if (k > 1 && k <= n) { // สลับทั้งแถวกับรายการข้างเคียงในหมวดเดียวกัน
        const cols = s.getLastColumn(), a = s.getRange(r, 1, 1, cols), b = s.getRange(k, 1, 1, cols);
        const va = a.getValues(), vb = b.getValues();
        a.setValues(vb); b.setValues(va);
      }
    });
    bust_();
    return getData(t);
  });
}

// ลากวาง: ย้ายแถว id ไปไว้ก่อน/หลังแถว targetId (ต้องอยู่หมวดเดียวกัน)
function reorderData(id, targetId, after, t) {
  return api_(() => {
    needAdmin_(t);
    withLock_(() => {
      const s = sh_('DATA'), r = findRow_(s, id), g = findRow_(s, targetId);
      if (r < 0 || g < 0) throw new Error("ไม่พบรายการนี้ในชีต DATA (อาจถูกลบหรือแก้ไขไปแล้ว)");
      if (r === g) return;
      if (catOf_(s.getRange(r, 5).getValue()) !== catOf_(s.getRange(g, 5).getValue())) throw new Error("ย้ายได้เฉพาะภายในหมวดหมู่เดียวกัน");
      const dest = after ? g + 1 : g;
      if (dest === r || dest === r + 1) return;
      s.moveRows(s.getRange(r, 1, 1, 1), dest);
    });
    bust_();
    return getData(t);
  });
}

// ---------- หมวดหมู่ ----------
function renameCategory(oldName, newName, t) {
  return api_(() => {
    needAdmin_(t);
    const nn = clip_(newName, 60);
    if (!nn) throw new Error("กรุณาระบุชื่อหมวดหมู่");
    withLock_(() => {
      const s = sh_('DATA'), n = s.getLastRow();
      if (n < 2) return;
      const rng = s.getRange(2, 5, n - 1, 1), v = rng.getValues();
      let c = 0; v.forEach(r => { if (catOf_(r[0]) === oldName) { r[0] = nn; c++; } });
      if (c) rng.setValues(v);
    });
    bust_(); audit_(t, 'เปลี่ยนชื่อหมวดหมู่', oldName, '→ ' + nn);
    return getData(t);
  });
}
function moveCategory(name, dir, t) {
  return api_(() => {
    needAdmin_(t);
    withLock_(() => {
      const s = sh_('DATA'), n = s.getLastRow();
      if (n < 3) return;
      const rng = s.getRange(2, 1, n - 1, s.getLastColumn()), rows = rng.getValues();
      const order = []; rows.forEach(r => { const c = catOf_(r[4]); if (order.indexOf(c) < 0) order.push(c); });
      const i = order.indexOf(name);
      if (i < 0) throw new Error("ไม่พบหมวดหมู่นี้");
      const j = dir === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= order.length) return;
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
      const rank = {}; order.forEach((c, k) => { rank[c] = k; });
      rng.setValues(rows.map((r, k) => ({ r: r, k: k })).sort((a, b) => rank[catOf_(a.r[4])] - rank[catOf_(b.r[4])] || a.k - b.k).map(x => x.r));
    });
    bust_(); audit_(t, 'ย้ายหมวดหมู่', name, dir === 'up' ? 'ขึ้น' : 'ลง');
    return getData(t);
  });
}

// ---------- จัดการผู้ใช้ (ชีต USERS) ----------
function usersOut_() { return readUsers_().map(u => ({ user: u.user, name: u.name, groups: u.groups, active: u.active, links: u.links })); }
function listUsers(t) { return api_(() => { needAdmin_(t); return { users: usersOut_(), groups: allGroups_() }; }); }

// เพิ่มผู้ใช้ใหม่ (f.orig ว่าง) หรือแก้ไขผู้ใช้เดิม (f.orig = ชื่อผู้ใช้เดิม; รหัสผ่านเว้นว่าง = ไม่เปลี่ยน)
function saveUser(f, t) {
  return api_(() => {
    needAdmin_(t); f = f || {};
    const orig = String(f.orig || '').trim(), isNew = !orig;
    const user = isNew ? String(f.user || '').trim() : orig;
    if (!/^[A-Za-z0-9_.@-]{3,32}$/.test(user)) throw new Error("ชื่อผู้ใช้ต้องเป็นอังกฤษ/ตัวเลข/ . _ - @ ความยาว 3–32 ตัว");
    const name = clip_(f.name, 60) || user, pw = String(f.password || '');
    const groups = Array.from(new Set(String(f.groups || '').split(',').map(g => clip_(g, 30)).filter(Boolean))).slice(0, 20);
    // สิทธิ์เปิดลิงก์รายคน: เก็บเฉพาะ id ที่มีอยู่จริงในชีต DATA
    const hasLinks = Object.prototype.hasOwnProperty.call(f, 'links');
    const valid = {}; loadItems_().forEach(i => { valid[String(i.id)] = 1; });
    const links = Array.from(new Set((Array.isArray(f.links) ? f.links : String(f.links || '').split(',')).map(x => String(x).trim()).filter(x => valid[x]))).slice(0, 300);
    if (isNew || pw) { if (pw.length < 6 || pw.length > 64) throw new Error("รหัสผ่านต้องยาว 6–64 ตัวอักษร"); }
    withLock_(() => {
      const s = usersSheet_(), k = user.toLowerCase();
      if (isNew) {
        if (readUsers_().some(u => u.user.toLowerCase() === k) || adminRows_().some(a => a.user.toLowerCase() === k))
          throw new Error("ชื่อผู้ใช้นี้ถูกใช้แล้ว");
        s.getRange('F:F').setNumberFormat('@');
        s.appendRow([user, hashPw_(pw), groups.join(','), name, 'TRUE', links.join(',')]);
      } else {
        const u = readUsers_().filter(x => x.user.toLowerCase() === k)[0];
        if (!u) throw new Error("ไม่พบผู้ใช้นี้");
        s.getRange(u.row, 3).setValue(groups.join(','));
        s.getRange(u.row, 4).setValue(name);
        if (hasLinks) { const lc = s.getRange(u.row, 6); lc.setNumberFormat('@'); lc.setValue(links.join(',')); }
        if (pw) s.getRange(u.row, 2).setNumberFormat('@').setValue(hashPw_(pw));
      }
    });
    audit_(t, isNew ? 'เพิ่มผู้ใช้' : (pw ? 'แก้ไขผู้ใช้ + ตั้งรหัสใหม่' : 'แก้ไขผู้ใช้'), user, 'กลุ่ม: ' + groups.join(',') + ' · ลิงก์รายคน: ' + (hasLinks ? links.length : '-'));
    return { users: usersOut_(), groups: allGroups_() };
  });
}
function setUserActive(user, active, t) {
  return api_(() => {
    needAdmin_(t);
    withLock_(() => {
      const u = userRow_(user);
      if (!u) throw new Error("ไม่พบผู้ใช้นี้");
      usersSheet_().getRange(u.row, 5).setValue(active ? 'TRUE' : 'FALSE');
    });
    audit_(t, active ? 'เปิดใช้งานผู้ใช้' : 'ระงับผู้ใช้', String(user));
    return { users: usersOut_(), groups: allGroups_() };
  });
}
function deleteUser(user, t) {
  return api_(() => {
    needAdmin_(t);
    withLock_(() => {
      const u = userRow_(user);
      if (!u) throw new Error("ไม่พบผู้ใช้นี้");
      usersSheet_().deleteRow(u.row);
    });
    audit_(t, 'ลบผู้ใช้', String(user));
    return { users: usersOut_(), groups: allGroups_() };
  });
}

// ---------- สถิติ: ชีต LOG (เวลา | id | ชื่อ | ผู้ใช้) ----------
// กันคนนอกยิงรัว ๆ: นับต่อนาทีรวมทั้งระบบ เกินแล้วข้ามการบันทึก (สถิติ/ค่าที่จำอาจตกหล่นบ้างเมื่อถูกยิง แต่ชีตไม่พอง)
const LOG_PER_MIN = 300, PREF_PER_MIN = 200, DEVICE_DAYS = 180;
function rateOk_(name, max) {
  const c = cache_(), k = 'rl:' + name + ':' + Math.floor(Date.now() / 60000), n = Number(c.get(k) || 0);
  if (n >= max) return false;
  try { c.put(k, String(n + 1), 120); } catch (e) {}
  return true;
}
// ชื่อลิงก์มาจากชีต DATA เสมอ ไม่รับจากผู้เรียก (ไม่งั้นใครก็ใส่ข้อความ/สูตรลงชีต LOG ได้) และรับเฉพาะ id ที่มีอยู่จริง
function logClick(id, title, t) {
  id = String(id == null ? '' : id);
  let name = '';
  if (id !== '_view') {
    if (!/^\d{6,20}$/.test(id)) return;
    const it = loadItems_().filter(x => String(x.id) === id)[0];
    if (!it) return;
    name = clip_(it.title, 120);
  }
  if (!rateOk_('log', LOG_PER_MIN)) return;
  const w = who_(t);
  const s = sh_('LOG') || ss_().insertSheet('LOG');
  s.appendRow([new Date(), id, name, w ? w.user : '']);
}

function computeStats_() {
  const z = tz_(), now = new Date(), dayKey = d => Utilities.formatDate(d, z, 'yyyy-MM-dd');
  const days = [], dv = {};
  for (let i = 13; i >= 0; i--) { const k = dayKey(new Date(now.getTime() - i * 86400000)); days.push(k); dv[k] = 0; }
  const cut14 = now.getTime() - 15 * 86400000, cut30 = now.getTime() - 30 * 86400000;
  const clicks = {}, c30 = {}; let views = 0;
  const s = sh_('LOG');
  if (s && s.getLastRow() > 0) {
    s.getRange(1, 1, s.getLastRow(), 2).getValues().forEach(r => {
      const id = String(r[1]); if (!id) return;
      const d = r[0] instanceof Date ? r[0] : new Date(r[0]), ms = d.getTime();
      if (id === '_view') { views++; if (!isNaN(ms) && ms >= cut14) { const k = dayKey(d); if (k in dv) dv[k]++; } }
      else { clicks[id] = (clicks[id] || 0) + 1; if (!isNaN(ms) && ms >= cut30) c30[id] = (c30[id] || 0) + 1; }
    });
  }
  const items = loadItems_(), title = {};
  items.forEach(i => { title[i.id] = i.title; });
  const top = Object.keys(c30).filter(id => title[id]).sort((a, b) => c30[b] - c30[a]).slice(0, 5).map(id => ({ id: id, title: title[id], n: c30[id] }));
  const unused = items.filter(i => isLive_(i) && !c30[i.id]).map(i => ({ id: i.id, title: i.title })).slice(0, 30);
  const dayRows = days.map(k => ({ d: k, v: dv[k] }));
  return { views: views, clicks: clicks, days: dayRows, today: dv[days[13]], week: dayRows.slice(7).reduce((a, x) => a + x.v, 0), top: top, unused: unused };
}
function getStats(t) {
  return api_(() => {
    needAdmin_(t);
    const hit = cache_().get('stats');
    if (hit) { try { return JSON.parse(hit); } catch (e) {} }
    const out = computeStats_();
    try { cache_().put('stats', JSON.stringify(out), CACHE_TTL); } catch (e) {}
    return out;
  });
}

// ---------- ตรวจสถานะลิงก์อัตโนมัติ (คอลัมน์ health / fails) ----------
// ถือว่า "เปิดไม่ได้" เมื่อ 404 / 410 / 5xx / เชื่อมต่อไม่ได้ ติดกัน 2 รอบ — ส่วน 401/403/หน้าล็อกอิน (เช่น SharePoint) ไม่นับว่าเสีย
// ตรวจทีละชุด LC_CHUNK ลิงก์ (ลิงก์เดียวที่ DNS ล้มจะไม่ทำให้ทั้งชุดล้ม) และหยุดเมื่อใกล้หมดเวลา LC_BUDGET_MS แล้วไปต่อรอบถัดไป (จำตำแหน่งไว้)
const LC_CHUNK = 20, LC_BUDGET_MS = 240000;
function checkLinksCore_() {
  const s = sh_('DATA');
  if (!s || s.getLastRow() < 2) return { checked: 0, total: 0, down: 0 };
  ensureHeaders_(s);
  const snap = s.getRange(2, 1, s.getLastRow() - 1, 8).getValues()
    .map(r => ({ id: String(r[0]), link: String(r[3]).trim(), on: String(r[7]).toUpperCase() !== 'FALSE' }))
    .filter(x => x.id && x.on && /^https?:\/\//i.test(x.link));
  const props = PropertiesService.getScriptProperties(), t0 = Date.now();
  let pos = Number(props.getProperty('LC_POS')) || 0; if (pos >= snap.length) pos = 0;
  const order = snap.slice(pos).concat(snap.slice(0, pos));
  const opt = u => ({ url: u, method: 'get', muteHttpExceptions: true, followRedirects: true });
  const bad = {}; let done = 0;
  for (let i = 0; i < order.length && (i === 0 || Date.now() - t0 < LC_BUDGET_MS); i += LC_CHUNK) {
    const part = order.slice(i, i + LC_CHUNK);
    let resp = null;
    try { resp = UrlFetchApp.fetchAll(part.map(x => opt(x.link))); } catch (e) { resp = null; }
    part.forEach((x, k) => {
      let code = -1;
      try { code = (resp ? resp[k] : UrlFetchApp.fetch(x.link, opt(x.link))).getResponseCode(); } catch (e) { code = -1; }
      bad[x.id] = code === -1 || code === 404 || code === 410 || code >= 500;
    });
    done += part.length;
  }
  props.setProperty('LC_POS', String(snap.length ? (pos + done) % snap.length : 0));
  withLock_(() => {
    const n = s.getLastRow() - 1; if (n < 1) return;
    const ids = s.getRange(2, 1, n, 1).getValues(), hf = s.getRange(2, 12, n, 2).getValues();
    for (let i = 0; i < n; i++) {
      const id = String(ids[i][0]);
      if (!(id in bad)) continue;
      const fails = bad[id] ? (Number(hf[i][1]) || 0) + 1 : 0;
      hf[i] = [fails >= 2 ? 'down' : (bad[id] ? hf[i][0] : 'ok'), fails];
    }
    s.getRange(2, 12, n, 2).setValues(hf);
  });
  bust_();
  return { checked: done, total: snap.length, down: Object.keys(bad).filter(k => bad[k]).length };
}
function checkLinks() { try { checkLinksCore_(); } catch (e) { console.log(e.toString()); } } // ตั้ง trigger รายชั่วโมง (เมนู Portal > ติดตั้งงานอัตโนมัติ)
function checkLinksNow(t) {
  return api_(() => {
    needAdmin_(t);
    const r = checkLinksCore_(), d = getData(t);
    d.note = 'ตรวจ ' + r.checked + (r.checked < r.total ? '/' + r.total : '') + ' ลิงก์' + (r.checked < r.total ? ' (ที่เหลือจะตรวจต่อรอบถัดไป)' : '') + ' — พบปัญหา ' + r.down + ' ลิงก์' + (r.down ? ' (จะขึ้นสถานะ "ใช้งานไม่ได้" เมื่อพบซ้ำ 2 รอบ)' : '');
    return d;
  });
}

// ---------- งานประจำวัน: ล้างข้อมูลเก่า (trigger รายวัน) ----------
function pruneLeading_(s, col, startRow, days) {
  if (!s || s.getLastRow() < startRow) return;
  const cutoff = Date.now() - days * 86400000, n = s.getLastRow() - startRow + 1;
  const v = s.getRange(startRow, col, n, 1).getValues();
  let k = 0;
  while (k < v.length && v[k][0] instanceof Date && v[k][0].getTime() < cutoff) k++;
  if (k >= s.getMaxRows() - startRow + 1) k = Math.max(0, k - 1);
  if (k > 0) s.deleteRows(startRow, k);
}
// ชีต DEVICES ไม่ได้เรียงตามเวลา (แก้แถวเดิมในที่เดิม) จึงสแกนทั้งหมดแล้วลบเป็นช่วง ๆ จากล่างขึ้นบน
function pruneDevices_() {
  const s = sh_('DEVICES'); if (!s || s.getLastRow() < 2) return;
  const cutoff = Date.now() - DEVICE_DAYS * 86400000, v = s.getRange(2, 3, s.getLastRow() - 1, 1).getValues();
  let end = -1;
  for (let i = v.length - 1; i >= -1; i--) {
    const old = i >= 0 && v[i][0] instanceof Date && v[i][0].getTime() < cutoff;
    if (old && end < 0) end = i;
    if (!old && end >= 0) { s.deleteRows(i + 3, end - i); end = -1; }
  }
}
function maintenance() {
  try {
    withLock_(() => {
      pruneLeading_(sh_('LOG'), 1, 1, LOG_DAYS);
      pruneLeading_(sh_('AUDIT'), 1, 2, LOG_DAYS);
      pruneLeading_(trashGet_(), COLS + 1, 2, TRASH_DAYS);
      pruneNotes_(); // ลบโน้ตของลิงก์ที่ถูกลบถาวรไปแล้ว
      pruneDevices_(); // ลบค่าที่จำของเครื่องที่ไม่ได้ใช้เกิน DEVICE_DAYS วัน
    });
    bust_();
  } catch (e) { console.log(e.toString()); }
}

// ---------- จำค่าที่ผู้ใช้เลือก (ดาว / ใช้ล่าสุด / หมวดที่เปิดอยู่) แยกตามเครื่อง ----------
// เก็บในชีต DEVICES: device | prefs (JSON) | updated  โดยใช้รหัสเครื่องสุ่มที่หน้าเว็บสร้างให้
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
// เริ่มต้นหน้าเว็บในคำขอเดียว: รายการลิงก์ + ค่าที่จำของเครื่อง (+ บันทึกการเข้าชมของผู้เข้าชมทั่วไป เมื่อ view=true)
// แทนที่เดิมที่ต้องยิงเซิร์ฟเวอร์ 3 ครั้ง (getData, getPrefs, logClick) ทุกครั้งที่เปิดหน้า
function startup(t, d, view) {
  const data = getData(t);
  if (view === true && !(data && data.error)) logClick('_view', '', '');
  return { data: data, prefs: getPrefs(d) };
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
    if (!validDevice_(d) || !p || !rateOk_('pref', PREF_PER_MIN)) return false;
    const clean = {
      pins: (p.pins || []).slice(0, 100).map(String),
      recent: (p.recent || []).slice(0, 5).map(String),
      cat: String(p.cat || '').slice(0, 100)
    };
    const s = prefSheet_(), r = findDevice_(s, d), row = [d, JSON.stringify(clean), new Date()];
    if (r > 0) s.getRange(r, 1, 1, 3).setValues([row]); else s.appendRow(row);
    return true;
  } catch (e) { return false; }
}