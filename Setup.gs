/**
 * Setup.gs — ตั้งค่า Google Sheet สำหรับ Portal (รันครั้งเดียวได้ รันซ้ำก็ปลอดภัย)
 *
 * วิธีใช้: เปิด Apps Script ของไฟล์ Sheet นี้ → เลือกฟังก์ชัน setup → กด Run
 * หรือโหลดชีตใหม่แล้วใช้เมนู "Portal" ที่แถบด้านบน
 *
 * setup()      สร้างชีต DATA / custom / LOG ที่ยังไม่มี, เติมหัวคอลัมน์ที่ขาด
 *              และนำเข้าลิงก์ด้านล่าง "เฉพาะเมื่อ DATA ยังว่าง" (ไม่ทับข้อมูลเดิม)
 * resetLinks() ล้างชีต DATA แล้วนำเข้าลิงก์ด้านล่างใหม่ทั้งหมด (ถามยืนยันก่อน)
 *
 * เมนู Portal ยังมี:
 *   authorizeAll()      รันครั้งเดียวเพื่ออนุญาตสิทธิ์ Drive (อัปโหลดพื้นหลัง) และการเรียกเว็บ (ตรวจลิงก์) แล้ว Deploy เวอร์ชันใหม่
 *   installTriggers()   ติดตั้งงานอัตโนมัติ: ตรวจสถานะลิงก์ทุกชั่วโมง + ล้างข้อมูลเก่าทุกวัน
 *   hashAllPasswords()  แปลงรหัสผ่านที่เป็นข้อความธรรมดาในชีต custom / USERS ให้เข้ารหัสทั้งหมดทันที
 *   migrateIcons()      แยกอีโมจิท้าย/หน้าชื่อลิงก์ไปไว้ในคอลัมน์ icon
 */

const DEFAULT_FOOTER_TEXT = "Health, Safety & Environmental";
// DATA_HEADERS / hashPw_ / isHashed_ อยู่ใน Code.gs (ใช้ร่วมกัน)

// [ชื่อ, รายละเอียด, ลิงก์, หมวดหมู่, access, status, tag, active]  — 5 ช่องหลังเว้นว่างได้ (active ว่าง = TRUE)
// ตัวอย่างลิงก์เริ่มต้น (แก้ไขหรือเพิ่มได้ในชีต DATA หรือผ่านหน้าเว็บ)
// ลิงก์จริงขององค์กรไม่เก็บไว้ใน repo: ถ้าในโปรเจกต์ Apps Script มีไฟล์ PrivateLinks.gs (ประกาศ const PRIVATE_LINKS ในรูปแบบเดียวกัน)
// ระบบจะใช้รายการนั้นแทนตัวอย่างนี้โดยอัตโนมัติ — ไฟล์ PrivateLinks.gs ถูกกันไว้ใน .gitignore ห้าม commit
const EXAMPLE_LINKS = [
  ['ตัวอย่างระบบรายงาน', 'ตัวอย่างลิงก์ที่ทุกคนเห็น',
    'https://example.com/report', 'รายงานและข้อมูล'],
  ['ตัวอย่างระบบเบิกอุปกรณ์', 'ตัวอย่างลิงก์ที่เห็นเฉพาะผู้ล็อกอิน',
    'https://example.com/request', 'ใบอนุญาตและเบิกอุปกรณ์', 'login', 'ok', 'new']
];
function seedList_() { return (typeof PRIVATE_LINKS !== 'undefined' && PRIVATE_LINKS.length) ? PRIVATE_LINKS : EXAMPLE_LINKS; }

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Portal')
    .addItem('ตั้งค่าชีตเริ่มต้น', 'setup')
    .addItem('ล้างและนำเข้าลิงก์ใหม่ทั้งหมด', 'resetLinks')
    .addSeparator()
    .addItem('อนุญาตสิทธิ์ (Drive / ตรวจลิงก์)', 'authorizeAll')
    .addItem('ติดตั้งงานอัตโนมัติ (ตรวจลิงก์ / ล้างข้อมูลเก่า)', 'installTriggers')
    .addItem('เข้ารหัสรหัสผ่านทั้งหมด', 'hashAllPasswords')
    .addItem('แยกอีโมจิในชื่อเป็นไอคอน', 'migrateIcons')
    .addToUi();
}

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const notes = [];

  // 1) DATA
  const data = ss.getSheetByName('DATA') || ss.insertSheet('DATA');
  prepareData_(data);
  if (data.getLastRow() < 2) {
    seedLinks_(data);
    notes.push('นำเข้าลิงก์ ' + seedList_().length + ' รายการลงชีต DATA');
  } else {
    notes.push('ชีต DATA มีข้อมูลอยู่แล้ว จึงไม่นำเข้าซ้ำ (ใช้เมนู Portal > ล้างและนำเข้าใหม่ หากต้องการ)');
  }

  // 2) custom: A=user, B=password, C=image_id (รหัสไฟล์/ลิงก์ภาพพื้นหลัง — เว้นว่าง = พื้นหลังไล่สี), D=blur (0 = ไม่เบลอ), E=footer, F=title, G=subtitle, H=banner, I=banner_level, J=banner_until,
  //    K=new_days (ป้ายใหม่หมดอายุกี่วัน), L=card_blur, M=card_color, N=card_alpha, O=overlay
  //    C–O ตั้งได้จากหน้าเว็บ (เครื่องมือ → ตั้งค่าหน้าเว็บ / ปรับแต่งหน้าตา): ล็อกอินผู้ดูแล → ปุ่ม "ตั้งค่า"
  const custom = ss.getSheetByName('custom') || ss.insertSheet('custom');
  ['user', 'password', 'image_id', 'blur', 'footer', 'title', 'subtitle', 'banner', 'banner_level', 'banner_until', 'new_days', 'card_blur', 'card_color', 'card_alpha', 'overlay'].forEach((h, i) => {
    const c = custom.getRange(1, i + 1);
    if (c.getValue() === '') c.setValue(h).setFontWeight('bold');
  });
  if (custom.getRange('A2').getValue() === '' && custom.getRange('B2').getValue() === '') {
    const pass = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
    custom.getRange('B2').setNumberFormat('@');
    custom.getRange('A2:B2').setValues([['admin', hashPw_(pass)]]);
    notes.push('สร้างผู้ดูแลใหม่  ชื่อผู้ใช้: admin  รหัสผ่าน: ' + pass + '  (แนะนำให้เปลี่ยนในชีต custom)');
  }
  if (custom.getRange('D2').getValue() === '') custom.getRange('D2').setValue(12);
  if (custom.getRange('E2').getValue() === '') custom.getRange('E2').setValue(DEFAULT_FOOTER_TEXT);
  if (custom.getRange('F2').getValue() === '') custom.getRange('F2').setValue(DEFAULT_TITLE);
  if (custom.getRange('G2').getValue() === '') custom.getRange('G2').setValue(DEFAULT_SUB);
  custom.getRange('C1').setNote('รหัสไฟล์ หรือลิงก์แชร์ของภาพใน Google Drive (หรือ https://... ตรงๆ) เว้นว่าง = ใช้พื้นหลังไล่สี');
  custom.getRange('D1').setNote('ความเบลอของพื้นหลัง (px) ใส่ 0 = ไม่เบลอ');
  custom.setColumnWidths(1, 15, 130);

  // 2.1) USERS: user | password | groups | name | active  (ผู้ใช้ทั่วไปที่เห็นลิงก์ตามกลุ่ม)
  let users = ss.getSheetByName('USERS');
  if (!users) {
    users = ss.insertSheet('USERS');
    users.getRange('A1:F1').setValues([['user', 'password', 'groups', 'name', 'active', 'links']]).setFontWeight('bold');
    users.getRange('A:B').setNumberFormat('@'); users.getRange('F:F').setNumberFormat('@');
    users.getRange('F1').setNote('id ของลิงก์ที่ให้สิทธิ์เปิดรายคน (คั่นด้วย ,) — ตั้งได้จากหน้าเว็บ: เครื่องมือ → ผู้ใช้งาน');
    users.getRange('A2:E2').setValues([['staff01', hashPw_('1234'), 'HR', 'ตัวอย่างพนักงาน HR', 'FALSE']]);
    users.getRange('C1').setNote('ชื่อกลุ่มคั่นด้วย , เช่น HR,IT ต้องตรงกับที่ตั้งในคอลัมน์ access ของชีต DATA');
    users.getRange('E1').setNote('ใส่ FALSE เพื่อระงับการใช้งานชั่วคราว');
    users.setFrozenRows(1); users.setColumnWidths(1, 6, 150);
    notes.push('สร้างชีต USERS พร้อมผู้ใช้ตัวอย่าง (ปิดใช้งานอยู่) — เพิ่ม/แก้ไขผู้ใช้ได้จากหน้าเว็บ (ล็อกอินผู้ดูแล → เครื่องมือ → ผู้ใช้งาน)');
  }

  // 3) LOG: เวลา | id | ชื่อ | ผู้ใช้ (ไม่ใส่หัวคอลัมน์ เพราะระบบนับสถิติอ่านจากแถวแรก)
  const log = ss.getSheetByName('LOG') || ss.insertSheet('LOG');
  log.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');

  tell_(notes.join('\n\n'));
}

// รันครั้งเดียวเพื่ออนุญาตสิทธิ์ Drive — จำเป็นสำหรับปุ่ม "อัปโหลดภาพ" ในหน้าตั้งค่าบนเว็บ
function authorizeDrive() {
  DriveApp.getRootFolder();
  tell_('อนุญาตสิทธิ์ Drive เรียบร้อย แล้วให้ Deploy เวอร์ชันใหม่อีกครั้ง');
}

function resetLinks() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('ล้างลิงก์ทั้งหมดในชีต DATA แล้วนำเข้ารายการเริ่มต้นใหม่?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = ss.getSheetByName('DATA') || ss.insertSheet('DATA');
  prepareData_(data);
  if (data.getLastRow() > 1) data.getRange(2, 1, data.getLastRow() - 1, data.getMaxColumns()).clearContent();
  bust_();
  seedLinks_(data);
  tell_('นำเข้าลิงก์ ' + seedList_().length + ' รายการใหม่เรียบร้อย');
}

function prepareData_(s) {
  ensureHeaders_(s); // เติมหัวคอลัมน์ที่ขาด (id … icon)
  s.getRange('K1').setNote('สิทธิ์การมองเห็น: เว้นว่าง = ทุกคนเห็น | login = ผู้ล็อกอินทุกคน | ชื่อกลุ่ม เช่น HR,IT (คั่นด้วย ,) = เฉพาะกลุ่มนั้น');
  s.getRange('L1').setNote('ระบบตรวจลิงก์อัตโนมัติเขียนให้ (down = เปิดไม่ได้) — ไม่ต้องแก้เอง');
  s.getRange('N1').setNote('ไอคอน (อีโมจิ) แสดงหน้าชื่อลิงก์');
  s.getRange('O1').setNote('สีกรอบของปุ่มลิงก์ (#rrggbb) — เว้นว่าง = ใช้สีตามหมวดหมู่');
  s.getRange('P1').setNote('วันที่ตั้งป้าย ใหม่/อัปเดต (ระบบเขียนให้) — ป้ายจะหายเองตามจำนวนวันที่ตั้งในหน้าตั้งค่า');
  s.getRange('P:P').setNumberFormat('@');
  s.getRange(1, 1, 1, COLS).setFontWeight('bold');
  s.getRange('A:A').setNumberFormat('@'); // id เป็นข้อความ ไม่ให้กลายเป็น 1.7E+12
  s.getRange('I:J').setNumberFormat('@'); // วันที่ start/end เก็บเป็น yyyy-mm-dd
  s.setFrozenRows(1);
  s.setColumnWidth(2, 240); s.setColumnWidth(3, 300); s.setColumnWidth(4, 360); s.setColumnWidth(5, 180);
}

function seedLinks_(s) {
  const t = new Date().getTime(), today = Utilities.formatDate(new Date(), SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const rows = seedList_().map((l, i) => [String(t + i), l[0], l[1], l[2], l[3], l[5] || '', l[6] || '', l[7] || 'TRUE', '', '', l[4] || '', '', '', '', '', l[6] ? today : '']);
  s.getRange(2, 1, rows.length, COLS).setValues(rows);
}

// รันครั้งเดียว: อนุญาตสิทธิ์ Drive (อัปโหลดพื้นหลัง) + เรียกเว็บภายนอก (ตรวจลิงก์) + ตั้ง trigger แล้วค่อย Deploy เวอร์ชันใหม่
function authorizeAll() {
  DriveApp.getRootFolder();
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  ScriptApp.getProjectTriggers();
  tell_('อนุญาตสิทธิ์เรียบร้อย — จากนั้น Deploy → Manage deployments → New version อีกครั้ง');
}

// งานอัตโนมัติ: ตรวจสถานะลิงก์ทุกชั่วโมง, ล้างข้อมูลเก่า (LOG/AUDIT/TRASH) ทุกวันตี 3
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => {
    const f = t.getHandlerFunction();
    if (f === 'checkLinks' || f === 'maintenance') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkLinks').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('maintenance').timeBased().everyDays(1).atHour(3).create();
  tell_('ติดตั้งงานอัตโนมัติแล้ว: ตรวจลิงก์ทุกชั่วโมง และล้างข้อมูลเก่าทุกวัน (ตรวจซ้ำได้ ไม่สร้างซ้ำ)');
}

// แปลงรหัสผ่านที่ยังเป็นข้อความธรรมดาให้เข้ารหัส (ล็อกอินด้วยรหัสเดิมได้เหมือนเดิม)
function hashAllPasswords() {
  let n = 0;
  ['custom', 'USERS'].forEach(name => {
    const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
    if (!s || s.getLastRow() < 2) return;
    const rng = s.getRange(2, 2, s.getLastRow() - 1, 1), v = rng.getValues();
    rng.setNumberFormat('@');
    v.forEach(r => { const x = String(r[0]); if (x && !isHashed_(x)) { r[0] = hashPw_(x); n++; } else { r[0] = x; } });
    rng.setValues(v);
  });
  tell_('เข้ารหัสรหัสผ่านแล้ว ' + n + ' รายการ');
}

// แยกอีโมจิที่อยู่ท้าย/หน้าชื่อลิงก์ (ใน DATA) ไปไว้คอลัมน์ icon (เฉพาะแถวที่ icon ยังว่าง)
function migrateIcons() {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('DATA');
  if (!s || s.getLastRow() < 2) return;
  ensureHeaders_(s);
  const n = s.getLastRow() - 1, titles = s.getRange(2, 2, n, 1), icons = s.getRange(2, 14, n, 1);
  const tv = titles.getValues(), iv = icons.getValues();
  const tail = /\s*([\p{Extended_Pictographic}\uFE0F\u200D]+)\s*$/u, head = /^\s*([\p{Extended_Pictographic}\uFE0F\u200D]+)\s*/u;
  let c = 0;
  tv.forEach((r, i) => {
    if (iv[i][0]) return;
    const t = String(r[0]), m = t.match(tail) || t.match(head);
    if (m && t.replace(m[0], '').trim()) { iv[i][0] = m[1]; r[0] = t.replace(m[0], '').trim(); c++; }
  });
  titles.setValues(tv); icons.setValues(iv);
  const ss = SpreadsheetApp.getActiveSpreadsheet(); ss.getSheetByName('DATA'); bust_();
  tell_('แยกไอคอนแล้ว ' + c + ' รายการ (อีโมจิที่อยู่กลางชื่อจะไม่ถูกแตะ)');
}

function tell_(msg) {
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert('Portal Setup', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
}