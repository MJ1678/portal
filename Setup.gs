/**
 * Setup.gs — ตั้งค่า Google Sheet สำหรับ Portal (รันครั้งเดียวได้ รันซ้ำก็ปลอดภัย)
 *
 * วิธีใช้: เปิด Apps Script ของไฟล์ Sheet นี้ → เลือกฟังก์ชัน setup → กด Run
 * หรือโหลดชีตใหม่แล้วใช้เมนู "Portal" ที่แถบด้านบน
 *
 * setup()      สร้างชีต DATA / custom / USERS / LOG / AUDIT / LINKCHECK ที่ยังไม่มี, เติมหัวคอลัมน์ที่ขาด
 *              และนำเข้าลิงก์ด้านล่าง "เฉพาะเมื่อ DATA ยังว่าง" (ไม่ทับข้อมูลเดิม)
 * resetLinks() ล้างชีต DATA แล้วนำเข้าลิงก์ด้านล่างใหม่ทั้งหมด (ถามยืนยันก่อน)
 */

const DEFAULT_FOOTER_TEXT = "Health, Safety & Environmental";
const DATA_HEADERS = ['id', 'title', 'desc', 'link', 'category', 'status', 'tag', 'active', 'start', 'end', 'access'];

// [ชื่อ, รายละเอียด, ลิงก์, หมวดหมู่, access, status, tag, active]  — 5 ช่องหลังเว้นว่างได้ (active ว่าง = TRUE)
// แก้ค่าต่างๆ ในชีต DATA ได้ภายหลัง
// ลิงก์จริงขององค์กรไม่เก็บไว้ใน repo (repo นี้เป็น public): ถ้าในโปรเจกต์ Apps Script มีไฟล์ PrivateLinks.gs
// (ประกาศ const PRIVATE_LINKS = [...] รูปแบบเดียวกับ EXAMPLE_LINKS) ระบบจะใช้รายการนั้นแทนตัวอย่างนี้โดยอัตโนมัติ
// ไฟล์ PrivateLinks.gs ถูกกันไว้ใน .gitignore จึงไม่ถูกส่งขึ้น GitHub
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
    .addItem('เข้ารหัสรหัสผ่านทั้งหมดในชีต', 'hashAllPasswords')
    .addItem('ตรวจลิงก์เสียทั้งหมด', 'checkLinksNow')
    .addItem('ล้างข้อมูลสถิติเก่า', 'cleanupNow')
    .addItem('รันชุดทดสอบ', 'runTests')
    .addItem('วิธีเข้าหน้าผู้ดูแล / ตั้งเวลาอัตโนมัติ / ล็อกอินด้วย Google', 'showHelp')
    .addSeparator()
    .addItem('ล้างและนำเข้าลิงก์ใหม่ทั้งหมด (ลบข้อมูลเดิม)', 'resetLinks')
    .addToUi();
}

// แปลงรหัสผ่านที่ยังเป็นข้อความธรรมดาในชีต custom และ USERS ให้เป็นแฮช (รันซ้ำได้ ไม่แปลงซ้ำ)
// ถ้าลืมรหัส: พิมพ์รหัสใหม่เป็นข้อความธรรมดาลงในช่อง password ระบบจะแปลงเป็นแฮชให้เองตอนล็อกอินครั้งถัดไป
function hashAllPasswords() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let n = 0;
  ['custom', 'USERS'].forEach(name => {
    const s = ss.getSheetByName(name);
    if (!s || s.getLastRow() < 2) return;
    const r = s.getRange(2, 2, s.getLastRow() - 1, 1);
    const out = r.getValues().map(x => {
      const t = String(x[0]);
      if (!t || isHashed_(t)) return [t];
      n++; return [hashPw_(t)];
    });
    r.setNumberFormat('@');
    r.setValues(out);
  });
  tell_('เข้ารหัสรหัสผ่านแล้ว ' + n + ' รายการ' + (n ? '\n\nรหัสเดิมยังใช้ล็อกอินได้เหมือนเดิม แต่ในชีตจะมองไม่เห็นรหัสจริงอีก' : ' (ไม่มีรหัสที่ยังเป็นข้อความธรรมดา)'));
}

function cleanupNow() {
  cleanupOldRows();
  tell_('ล้างสถิติ LOG ที่เก่ากว่า 180 วัน, DEVICES ที่ไม่ได้ใช้เกิน 90 วัน และประวัติ AUDIT ที่เก่ากว่า 365 วันแล้ว\n\nอยากให้ทำอัตโนมัติ: เปิดเมนู Triggers (ไอคอนนาฬิกา) ใน Apps Script > Add Trigger > เลือกฟังก์ชัน cleanupOldRows > Time-driven > Week timer');
}

function showHelp() {
  tell_('หน้าผู้ดูแล\nเปิดลิงก์เว็บแอปเดิม แล้วต่อท้ายด้วย ?page=admin (ถ้าลิงก์มี ? อยู่แล้วให้ใช้ &page=admin) หน้าปกติสำหรับพนักงานจะไม่มีโค้ดส่วนผู้ดูแลเลย\n\n' +
    'ตั้งเวลาอัตโนมัติ (Apps Script > Triggers > Add Trigger > Time-driven)\n• cleanupOldRows รายสัปดาห์: ล้างสถิติเก่า\n• checkLinksScheduled รายวัน: ตรวจลิงก์เสีย และอีเมลแจ้งเตือนถ้าตั้งอีเมลไว้ในหน้าตั้งค่า\n\n' +
    'ล็อกอินด้วย Google (SSO)\nใส่อีเมล Google ของพนักงานในคอลัมน์ email ของชีต USERS แล้ว Deploy เป็น Execute as: Me และ Who has access: Anyone within <โดเมน Google Workspace ของคุณ> พนักงานในโดเมนเดียวกันจะเห็นลิงก์ตามกลุ่มทันทีโดยไม่ต้องใส่รหัส (ถ้า Google ไม่ส่งอีเมลมา ระบบจะใช้การล็อกอินด้วยรหัสผ่านตามปกติ) ผู้ดูแลต้องใส่รหัสผ่านเสมอ');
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

  // 2) custom: A=user, B=password, C=image_id (รหัสไฟล์ภาพพื้นหลังใน Drive), D=blur, E=footer
  const custom = ss.getSheetByName('custom') || ss.insertSheet('custom');
  ['user', 'password', 'image_id', 'blur', 'footer', 'bg_on', 'bg_color', 'portal_url', 'notify_email'].forEach((h, i) => {
    const c = custom.getRange(1, i + 1);
    if (c.getValue() === '') c.setValue(h).setFontWeight('bold');
  });
  if (custom.getRange('A2').getValue() === '' && custom.getRange('B2').getValue() === '') {
    const pass = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
    custom.getRange('B2').setNumberFormat('@');
    custom.getRange('A2:B2').setValues([['admin', hashPw_(pass)]]);
    notes.push('สร้างผู้ดูแลใหม่  ชื่อผู้ใช้: admin  รหัสผ่าน: ' + pass + '\n(จดไว้ตอนนี้ เพราะในชีตจะเก็บเป็นรหัสเข้ารหัส มองเห็นรหัสจริงไม่ได้ ถ้าลืมให้พิมพ์รหัสใหม่ทับในช่อง B2)');
  }
  if (custom.getRange('D2').getValue() === '') custom.getRange('D2').setValue(12);
  if (custom.getRange('E2').getValue() === '') custom.getRange('E2').setValue(DEFAULT_FOOTER_TEXT);
  if (custom.getRange('F2').getValue() === '') custom.getRange('F2').setNumberFormat('@').setValue('TRUE');       // เปิดภาพพื้นหลัง
  if (custom.getRange('G2').getValue() === '') custom.getRange('G2').setNumberFormat('@').setValue('#0b1215');  // สีพื้นหลัง
  custom.getRange('H1').setNote('ลิงก์เว็บแอป (ลงท้าย /exec) ใช้สร้าง QR Code ของหน้าเว็บ ตั้งได้ในหน้าผู้ดูแล > ตั้งค่า');
  custom.getRange('I1').setNote('อีเมลที่ให้ระบบแจ้งเมื่อตรวจพบลิงก์เสียใหม่ (ใช้กับ checkLinksScheduled) ตั้งได้ในหน้าผู้ดูแล > ตั้งค่า');
  custom.setColumnWidths(1, 9, 150);

  // 2.1) USERS: user | password | groups | name | active | email  (ผู้ใช้ทั่วไปที่เห็นลิงก์ตามกลุ่ม)
  let users = ss.getSheetByName('USERS');
  if (!users) {
    users = ss.insertSheet('USERS');
    users.getRange('A1:F1').setValues([['user', 'password', 'groups', 'name', 'active', 'email']]).setFontWeight('bold');
    users.getRange('A:B').setNumberFormat('@');
    users.getRange('A2:E2').setValues([['staff01', hashPw_('1234'), 'HR', 'ตัวอย่างพนักงาน HR', 'FALSE']]);
    users.getRange('C1').setNote('ชื่อกลุ่มคั่นด้วย , เช่น HR,IT ต้องตรงกับที่ตั้งในคอลัมน์ access ของชีต DATA');
    users.getRange('E1').setNote('ใส่ FALSE เพื่อระงับการใช้งานชั่วคราว');
    users.setFrozenRows(1); users.setColumnWidths(1, 6, 150);
    notes.push('สร้างชีต USERS พร้อมผู้ใช้ตัวอย่าง (ปิดใช้งานอยู่) แก้ไขหรือเพิ่มผู้ใช้ในชีตนี้ได้เลย');
  }
  if (users.getRange('F1').getValue() === '') users.getRange('F1').setValue('email').setFontWeight('bold');
  users.getRange('F1').setNote('อีเมล Google ของพนักงาน: ใส่แล้วพนักงานเข้าได้โดยไม่ต้องใส่รหัส (ต้อง Deploy แบบ Anyone within domain ของ Google Workspace) เว้นรหัสผ่านว่างได้ถ้าใช้ Google อย่างเดียว');

  // 3) LOG: เวลา | id | ชื่อ | ผู้ใช้ (ไม่ใส่หัวคอลัมน์ เพราะระบบนับสถิติอ่านจากแถวแรก)
  const log = ss.getSheetByName('LOG') || ss.insertSheet('LOG');
  log.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');

  // 4) ประวัติการแก้ไข และผลตรวจลิงก์ (สร้างด้วยฟังก์ชันเดียวกับที่หน้าเว็บใช้)
  auditSheet_(); chkSheet_();
  notes.push('หน้าผู้ดูแล: เปิดลิงก์เว็บแอปแล้วต่อท้ายด้วย ?page=admin (ดูวิธีตั้งเวลาอัตโนมัติและ SSO ได้ที่เมนู Portal > วิธีเข้าหน้าผู้ดูแล)');

  tell_(notes.join('\n\n'));
}

function resetLinks() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('ล้างลิงก์ทั้งหมดในชีต DATA แล้วนำเข้ารายการเริ่มต้นใหม่?\n\nลิงก์ที่คุณเพิ่มเอง สิทธิ์ (access) วันตั้งเวลา และลำดับที่จัดไว้จะหายทั้งหมด', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = ss.getSheetByName('DATA') || ss.insertSheet('DATA');
  prepareData_(data);
  if (data.getLastRow() > 1) data.getRange(2, 1, data.getLastRow() - 1, data.getMaxColumns()).clearContent();
  seedLinks_(data);
  tell_('นำเข้าลิงก์ ' + seedList_().length + ' รายการใหม่เรียบร้อย');
}

function prepareData_(s) {
  if (s.getRange('A1').getValue() === '') s.getRange(1, 1, 1, 5).setValues([DATA_HEADERS.slice(0, 5)]);
  if (s.getRange('F1').getValue() === '') s.getRange(1, 6, 1, 5).setValues([DATA_HEADERS.slice(5, 10)]);
  if (s.getRange('K1').getValue() === '') s.getRange('K1').setValue('access');
  s.getRange('K1').setNote('สิทธิ์การมองเห็น: เว้นว่าง = ทุกคนเห็น | login = ผู้ล็อกอินทุกคน | ชื่อกลุ่ม เช่น HR,IT (คั่นด้วย ,) = เฉพาะกลุ่มนั้น');
  s.getRange(1, 1, 1, DATA_HEADERS.length).setFontWeight('bold');
  s.getRange('A:A').setNumberFormat('@'); // id เป็นข้อความ ไม่ให้กลายเป็น 1.7E+12
  s.getRange('I:J').setNumberFormat('@'); // วันที่ start/end เก็บเป็น yyyy-mm-dd
  s.setFrozenRows(1);
  s.setColumnWidth(2, 240); s.setColumnWidth(3, 300); s.setColumnWidth(4, 360); s.setColumnWidth(5, 180);
}

function seedLinks_(s) {
  const t = new Date().getTime();
  const rows = seedList_().map((l, i) => [String(t + i), l[0], l[1], l[2], l[3], l[5] || '', l[6] || '', l[7] || 'TRUE', '', '', l[4] || '']);
  s.getRange(2, 1, rows.length, DATA_HEADERS.length).setValues(rows);
}

function tell_(msg) {
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert('Portal Setup', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
}
