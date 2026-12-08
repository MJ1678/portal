/**
 * Tests.gs — ชุดทดสอบ รันได้จากเมนู Portal > รันชุดทดสอบ หรือเลือกฟังก์ชัน runTests ในหน้า Apps Script
 *
 * ทดสอบกับ "ชีตจำลองในหน่วยความจำ" เท่านั้น ไม่แตะข้อมูลจริงใน Google Sheet ของคุณ
 * (แคชใช้ชื่อนำหน้า test: และถูกล้างทุกครั้งที่เริ่ม)
 */

function fakeBook_(sheets) {
  const colNum = s => s.split('').reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

  function Sheet(rows) { this.d = rows.map(r => r.slice()); }
  Sheet.prototype.getLastRow = function () {
    for (let i = this.d.length - 1; i >= 0; i--) if (this.d[i].some(v => v !== '' && v != null)) return i + 1;
    return 0;
  };
  Sheet.prototype.getLastColumn = function () { return Math.max(0, ...this.d.map(r => { for (let j = r.length - 1; j >= 0; j--) if (r[j] !== '' && r[j] != null) return j + 1; return 0; })); };
  Sheet.prototype.getMaxColumns = function () { return Math.max(26, this.getLastColumn()); };
  Sheet.prototype.getDataRange = function () { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); };
  Sheet.prototype.appendRow = function (arr) { this.d[this.getLastRow()] = arr.slice(); };
  Sheet.prototype.deleteRow = function (r) { this.d.splice(r - 1, 1); };
  Sheet.prototype.setFrozenRows = function () {};
  Sheet.prototype.getMaxRows = function () { return 1000; };
  Sheet.prototype.moveRows = function (rng, dest) { // dest นับตามแถวก่อนย้าย เหมือนของจริง
    const r = rng.getRow(), nr = rng.getNumRows(), moved = this.d.splice(r - 1, nr);
    this.d.splice(r < dest ? dest - 1 - nr : dest - 1, 0, ...moved);
  };
  Sheet.prototype.setColumnWidth = function () {};
  Sheet.prototype.setColumnWidths = function () {};
  Sheet.prototype.getRange = function (r, c, nr, nc) {
    const s = this;
    if (typeof r === 'string') {
      const m = r.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
      if (!m) { const noop = { setNumberFormat() { return noop; }, setFontWeight() { return noop; }, setNote() { return noop; } }; return noop; }
      const c1 = colNum(m[1]), r1 = +m[2], c2 = m[3] ? colNum(m[3]) : c1, r2 = m[4] ? +m[4] : r1;
      r = r1; c = c1; nr = r2 - r1 + 1; nc = c2 - c1 + 1;
    }
    nr = nr || 1; nc = nc || 1;
    const rng = {
      getRow() { return r; }, getNumRows() { return nr; },
      getValues() { const o = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = (s.d[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined || v === null ? '' : v); } o.push(row); } return o; },
      getValue() { const v = (s.d[r - 1] || [])[c - 1]; return v === undefined || v === null ? '' : v; },
      setValues(v) { v.forEach((row, i) => { s.d[r - 1 + i] = s.d[r - 1 + i] || []; row.forEach((x, j) => { s.d[r - 1 + i][c - 1 + j] = x; }); }); return rng; },
      setValue(x) { s.d[r - 1] = s.d[r - 1] || []; s.d[r - 1][c - 1] = x; return rng; },
      clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (s.d[r - 1 + i]) s.d[r - 1 + i][c - 1 + j] = ''; return rng; },
      createTextFinder(t) {
        const f = { matchEntireCell() { return f; }, findNext() { for (let i = 0; i < nr; i++) if (String((s.d[r - 1 + i] || [])[c - 1]) === t) return { getRow: () => r + i }; return null; } };
        return f;
      },
      setNumberFormat() { return rng; }, setFontWeight() { return rng; }, setNote() { return rng; }
    };
    return rng;
  }

  const book = { sheets: {} };
  Object.keys(sheets).forEach(k => { book.sheets[k] = new Sheet(sheets[k]); });
  book.getSheetByName = n => book.sheets[n] || null;
  book.insertSheet = n => (book.sheets[n] = new Sheet([]));
  return book;
}

function runTests() {
  const failures = [], realSs = ss_, realNs = CACHE_NS, realSess = sessionEmail_, realFetch = fetchCode_, realMail = mail_;
  let passed = 0;
  const ok = (cond, name) => { if (cond) passed++; else failures.push(name); };
  const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '  (ได้ ' + JSON.stringify(a) + ' ควรได้ ' + JSON.stringify(b) + ')');

  const header = ['id', 'title', 'desc', 'link', 'category', 'status', 'tag', 'active', 'start', 'end', 'access'];
  const A = ['admin', 'secret'];
  const fresh = extra => {
    CACHE_NS = 'test:' + Math.random().toString(36).slice(2) + ':';
    const book = fakeBook_(Object.assign({
      custom: [['user', 'password', 'image_id', 'blur', 'footer', 'bg_on', 'bg_color'], ['admin', 'secret', '', 12, '', 'TRUE', '#0b1215'], [], ['', '', '', 'โน้ตที่พิมพ์ทิ้งไว้']],
      USERS: [['user', 'password', 'groups', 'name', 'active', 'email'], ['hr1', '1234', 'HR', 'พนักงาน HR', 'TRUE', 'Hr1@Example.com'], ['off1', '1234', 'HR', 'ถูกระงับ', 'FALSE', 'off@example.com']],
      DATA: [header,
        ['1', 'ทุกคน', 'd', 'https://a.example', 'A', '', '', 'TRUE', '', '', ''],
        ['2', 'เฉพาะ HR', 'd', 'https://b.example', 'A', '', '', 'TRUE', '', '', 'HR'],
        ['3', 'ผู้ล็อกอิน', 'd', 'https://c.example', 'B', '', '', 'TRUE', '', '', 'login'],
        ['4', 'ซ่อนอยู่', 'd', 'https://d.example', 'B', '', '', 'FALSE', '', '', ''],
        ['5', 'หมวด A ท้าย', 'd', 'https://e.example', 'A', '', '', 'TRUE', '', '', '']]
    }, extra || {}));
    ss_ = () => book;
    return book;
  };
  const titles = r => (r.items || []).map(i => i.title);

  try {
    // 1) ล็อกอิน: ค่าว่างต้องไม่ผ่านเด็ดขาด แม้ชีต custom มีแถวว่าง/โน้ตทิ้งไว้
    fresh();
    ok(!checkLogin('', '').success, 'ชื่อและรหัสว่างต้องไม่ผ่าน');
    ok(!checkLogin('admin', '').success, 'รหัสว่างต้องไม่ผ่าน');
    ok(!checkLogin('', 'secret').success, 'ชื่อว่างต้องไม่ผ่าน');
    ok(saveData({ title: 'x', link: 'https://x.example' }, '', '').error, 'เขียนข้อมูลด้วยสิทธิ์ว่างต้องถูกปฏิเสธ');
    ok(checkLogin('admin', 'secret').success, 'ผู้ดูแลล็อกอินด้วยรหัสถูกต้องต้องผ่าน');
    ok(!checkLogin('admin', 'wrong').success, 'รหัสผิดต้องไม่ผ่าน');

    // 2) ล็อกเมื่อผิดซ้ำ
    fresh();
    for (let i = 0; i < MAX_FAILS; i++) login('admin', 'bad' + i);
    const blocked = login('admin', 'secret');
    ok(!blocked.success && blocked.message === MSG_BLOCKED, 'ผิดครบ ' + MAX_FAILS + ' ครั้งต้องถูกล็อก แม้ใส่รหัสถูก');
    ok(login('hr1', '1234').success, 'การล็อกต้องไม่กระทบผู้ใช้คนอื่น');
    fresh();
    for (let i = 0; i < MAX_FAILS - 1; i++) login('admin', 'bad' + i);
    ok(login('admin', 'secret').success, 'ผิดไม่ครบกำหนดแล้วใส่ถูกต้องผ่านได้');
    for (let i = 0; i < MAX_FAILS - 1; i++) login('admin', 'bad' + i);
    ok(login('admin', 'secret').success, 'ใส่ถูกแล้วตัวนับต้องรีเซ็ต');

    // 3) แฮชรหัสผ่าน: รหัสเดิมยังใช้ได้ และถูกแปลงเป็นแฮชให้เอง
    let b = fresh();
    ok(login('admin', 'secret').success, 'รหัสแบบข้อความเดิมยังล็อกอินได้');
    const stored = String(b.sheets.custom.d[1][1]);
    ok(isHashed_(stored) && stored.indexOf('secret') < 0, 'หลังล็อกอินรหัสต้องถูกแปลงเป็นแฮช');
    ok(login('admin', 'secret').success && !login('admin', 'secreT').success, 'รหัสที่เป็นแฮชล็อกอินได้เมื่อถูกต้องเท่านั้น');
    ok(!login('off1', '1234').success, 'ผู้ใช้ที่ถูกระงับล็อกอินไม่ได้');

    // 4) จัดการผู้ใช้
    b = fresh();
    let r = saveUser({ user: 'somchai', password: '1234', name: 'สมชาย', groups: 'HR, IT' }, ...A);
    ok(!r.error && r.users.some(x => x.user === 'somchai'), 'เพิ่มผู้ใช้ได้');
    ok(JSON.stringify(r).indexOf('1234') < 0 && JSON.stringify(r).indexOf('sha256') < 0, 'ผลลัพธ์ต้องไม่มีรหัสผ่านหรือแฮช');
    ok(isHashed_(b.sheets.USERS.d[b.sheets.USERS.getLastRow() - 1][1]), 'รหัสผู้ใช้ใหม่ต้องเก็บเป็นแฮช');
    ok(login('somchai', '1234').success && !login('somchai', '1234').admin, 'ผู้ใช้ใหม่ล็อกอินได้และไม่ใช่ผู้ดูแล');
    ok(saveUser({ user: 'somchai', password: '9999' }, ...A).error, 'ชื่อซ้ำต้องถูกปฏิเสธ');
    ok(saveUser({ user: 'admin', password: '9999' }, ...A).error, 'ชื่อซ้ำกับผู้ดูแลต้องถูกปฏิเสธ');
    ok(saveUser({ user: 'a b', password: '9999' }, ...A).error, 'ชื่อที่มีช่องว่างต้องถูกปฏิเสธ');
    ok(saveUser({ user: 'new1', password: '12' }, ...A).error, 'รหัสสั้นเกินต้องถูกปฏิเสธ');
    ok(saveUser({ user: 'zzz', password: '1234' }, 'hr1', '1234').error, 'ผู้ใช้ทั่วไปต้องจัดการผู้ใช้ไม่ได้');
    saveUser({ orig: 'somchai', user: 'somchai2', password: '', name: 'x', groups: 'HR' }, ...A);
    ok(login('somchai2', '1234').success, 'แก้ไขโดยเว้นรหัสผ่านต้องไม่เปลี่ยนรหัสเดิม');
    saveUser({ orig: 'somchai2', user: 'somchai2', password: '5555', groups: 'HR' }, ...A);
    ok(login('somchai2', '5555').success && !login('somchai2', '1234').success, 'เปลี่ยนรหัสผ่านแล้วรหัสเก่าใช้ไม่ได้');
    setUserActive('somchai2', false, ...A);
    ok(!login('somchai2', '5555').success, 'ระงับแล้วล็อกอินไม่ได้');
    r = deleteUser('somchai2', ...A);
    ok(!r.users.some(x => x.user === 'somchai2'), 'ลบผู้ใช้ได้');

    // 5) สิทธิ์การมองเห็นลิงก์
    fresh();
    let g = getData();
    eq(titles(g), ['ทุกคน', 'หมวด A ท้าย'], 'ผู้เข้าชมทั่วไปเห็นเฉพาะลิงก์สาธารณะที่เปิดอยู่');
    ok(g.items.every(i => !('access' in i)) && !('groups' in g), 'ผู้เข้าชมทั่วไปต้องไม่ได้รับฟิลด์ access หรือรายชื่อกลุ่ม');
    eq(titles(getData('hr1', '1234')), ['ทุกคน', 'เฉพาะ HR', 'ผู้ล็อกอิน', 'หมวด A ท้าย'], 'ผู้ใช้กลุ่ม HR เห็นลิงก์ HR และลิงก์ผู้ล็อกอิน');
    eq(titles(getData('hr1', 'wrong')), ['ทุกคน', 'หมวด A ท้าย'], 'ล็อกอินไม่ผ่านต้องเห็นเท่าผู้เข้าชมทั่วไป');
    g = getData(...A);
    ok(g.items.length === 5 && Array.isArray(g.groups) && 'access' in g.items[1], 'ผู้ดูแลเห็นทุกรายการ รวมที่ซ่อนอยู่และฟิลด์ access');

    // 6) วันที่ตั้งเวลา
    ok(isLive_({ start: '2026-12-10' }, '2026-12-09') === false, 'ก่อนวันเริ่มต้องยังไม่แสดง');
    ok(isLive_({ start: '2026-12-10' }, '2026-12-10') === true, 'วันเริ่มต้องแสดง');
    ok(isLive_({ end: '2026-12-08' }, '2026-12-08') === true, 'วันสุดท้ายต้องยังแสดง');
    ok(isLive_({ end: '2026-12-08' }, '2026-12-09') === false, 'หลังวันสุดท้ายต้องซ่อน');
    eq(normDate_('08/12/2026'), '2026-12-08', 'dd/mm/yyyy ต้องอ่านเป็นวันก่อนเดือน');
    eq(normDate_('08/12/2569'), '2026-12-08', 'ปี พ.ศ. ต้องแปลงเป็น ค.ศ.');
    eq(normDate_('2026-12-8'), '2026-12-08', 'เติมศูนย์นำหน้า');
    eq(normDate_('abc'), '', 'ค่าที่อ่านไม่ได้ต้องเป็นค่าว่าง');
    eq(cell_('end', new Date('2026-12-08T17:30:00Z')), '2026-12-09', 'เวลา 00:30 ตามเวลาไทยต้องนับเป็นวันถัดไป');
    b = fresh();
    b.sheets.DATA.d.push(['6', 'หมดอายุแล้ว', 'd', 'https://f.example', 'A', '', '', 'TRUE', new Date('2020-01-01T00:00:00Z'), new Date('2020-01-02T00:00:00Z'), '']);
    ok(titles(getData()).indexOf('หมดอายุแล้ว') < 0, 'ลิงก์ที่เซลล์วันที่เป็นชนิดวันที่และหมดอายุแล้วต้องไม่แสดง');

    // 7) ตรวจข้อมูลที่บันทึก
    fresh();
    ok(saveData({ title: 'x', link: 'javascript:alert(1)' }, ...A).error, 'ลิงก์ javascript: ต้องถูกปฏิเสธ');
    ok(saveData({ title: 'x', link: 'ftp://a.example' }, ...A).error, 'ลิงก์ที่ไม่ใช่ http(s) ต้องถูกปฏิเสธ');
    ok(saveData({ title: '', link: 'https://a.example' }, ...A).error, 'ไม่มีชื่อต้องถูกปฏิเสธ');
    r = saveData({ title: 'ใหม่', desc: '=1+1', link: 'https://new.example', category: 'A', start: '2026-12-01', end: '2026-12-31' }, ...A);
    ok(!r.error && titles(r).indexOf('ใหม่') > -1, 'บันทึกลิงก์ที่ถูกต้องได้');
    const added = r.items.filter(i => i.title === 'ใหม่')[0];
    eq([added.start, added.end], ['2026-12-01', '2026-12-31'], 'วันที่ที่บันทึกต้องกลับมาเป็น yyyy-mm-dd');
    ok(String(added.desc).charAt(0) === "'", 'ข้อความที่ขึ้นต้นด้วย = ต้องถูกกันไม่ให้เป็นสูตร');
    r = updateData(added.id, { title: 'ใหม่แก้แล้ว', link: 'https://new2.example', category: 'A', start: '', end: '' }, ...A);
    ok(titles(r).indexOf('ใหม่แก้แล้ว') > -1 && r.items.filter(i => i.id === added.id)[0].active === 'TRUE', 'แก้ไขแล้วต้องคงสถานะเปิดใช้งานไว้');
    ok(updateData('nope', { title: 'x', link: 'https://a.example' }, ...A).error, 'แก้ไขรายการที่ไม่มีอยู่ต้องแจ้งข้อผิดพลาด');

    // 8) แถวที่พิมพ์เองไม่มี id, ชีตไม่มีคอลัมน์ id
    b = fresh();
    b.sheets.DATA.d.push(['', 'พิมพ์เอง', 'd', 'https://g.example', 'A', '', '', 'TRUE', '', '', '']);
    g = getData();
    ok(titles(g).indexOf('พิมพ์เอง') > -1 && g.items.every(i => i.id), 'แถวที่ไม่มี id ต้องได้ id และแสดงผล');
    fresh({ DATA: [['Title', 'Description', 'Link', 'Category'], ['a', 'b', 'https://a.example', 'A']] });
    ok(String(getData().error).indexOf('id') > -1, 'ชีต DATA ไม่มีคอลัมน์ id ต้องมีข้อความบอกชัดเจน');

    // 9) ลำดับ
    fresh();
    r = moveData('1', 'down', ...A);
    eq(r.items.filter(i => i.category === 'A').map(i => i.id), ['2', '1', '5'], 'เลื่อนลงต้องสลับกับรายการถัดไปในหมวดเดียวกัน');
    r = moveData('5', 'up', ...A);
    eq(r.items.filter(i => i.category === 'A').map(i => i.id), ['2', '5', '1'], 'เลื่อนขึ้นต้องสลับกับรายการก่อนหน้า');
    r = moveData('2', 'up', ...A);
    eq(r.items.filter(i => i.category === 'A').map(i => i.id), ['2', '5', '1'], 'รายการบนสุดของหมวดเลื่อนขึ้นต้องไม่เปลี่ยน');
    ok(moveData('1', 'sideways', ...A).error, 'ทิศทางแปลกต้องถูกปฏิเสธ');

    // 10) แคช: ผู้เข้าชมทั่วไปเห็นข้อมูลจากแคช ผู้ดูแลเห็นสดเสมอ และการเขียนล้างแคช
    b = fresh();
    getData();
    b.sheets.DATA.d[1][1] = 'แก้ตรงในชีต';
    ok(titles(getData()).indexOf('แก้ตรงในชีต') < 0, 'ผู้เข้าชมทั่วไปเห็นจากแคช (ยังไม่เห็นการแก้ตรงในชีต)');
    ok(titles(getData(...A)).indexOf('แก้ตรงในชีต') > -1, 'ผู้ดูแลเห็นข้อมูลสดเสมอ');
    setActive('5', false, ...A);
    ok(titles(getData()).indexOf('แก้ตรงในชีต') > -1, 'หลังผู้ดูแลเขียน แคชต้องถูกล้าง');

    // 11) สถิติและความเสถียร
    b = fresh();
    logClick('1', 'ชื่อปลอมจากหน้าเว็บ');
    logClick('ไม่มีรหัสนี้', 'x');
    logClick('_view', '');
    const lg = b.sheets.LOG ? b.sheets.LOG.d : [];
    ok(lg.length === 2 && lg[0][2] === 'ทุกคน', 'บันทึกคลิกต้องใช้ชื่อจากชีต และไม่บันทึก id ที่ไม่มีอยู่จริง');
    ok(getStats(...A).clicks['1'] === 1 && getStats(...A).views === 1, 'ผู้ดูแลเห็นสถิติถูกต้อง');

    // 12) ล้างแถวเก่า
    b = fresh({
      LOG: [[new Date('2020-01-01'), '1', 'a', ''], [new Date(), '1', 'a', '']],
      DEVICES: [['device', 'prefs', 'updated'], ['a'.repeat(24), '{}', new Date('2020-01-01')], ['b'.repeat(24), '{}', new Date()]]
    });
    cleanupOldRows();
    ok(b.sheets.LOG.getLastRow() === 1 && b.sheets.DEVICES.getLastRow() === 2, 'ล้างแถวที่เก่าเกินกำหนดและเก็บแถวใหม่ไว้');

    // 13) จำค่าตามเครื่อง
    fresh();
    const dev = 'c'.repeat(24);
    ok(savePrefs(dev, { pins: ['1', '2'], recent: ['3'], cat: 'A' }) === true, 'บันทึกค่าตามเครื่องได้');
    eq(getPrefs(dev).pins, ['1', '2'], 'อ่านค่าตามเครื่องกลับมาได้');
    ok(savePrefs('bad', { pins: [] }) === false && Object.keys(getPrefs('bad')).length === 0, 'รหัสเครื่องที่ไม่ถูกรูปแบบต้องถูกปฏิเสธ');
    eq(getPrefs('d'.repeat(24)), {}, 'เครื่องใหม่ต้องเริ่มด้วยค่าว่าง ไม่ปนกับเครื่องอื่น');

    // 14) ตั้งค่าพื้นหลัง
    fresh();
    let st = saveSettings({ bgOn: false, bgColor: '#f5f5f0', blur: 99, imageId: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view' }, ...A);
    ok(st.bgOn === false && st.blur === 30 && st.imageId === '1AbCdEfGhIjKlMnOpQrStUvWxYz012345' && isLight_(st.bgColor), 'บันทึกค่าพื้นหลัง ตัดเบลอที่ 30 ดึงรหัสไฟล์จากลิงก์ได้');
    st = saveSettings({ bgOn: true, bgColor: 'red', blur: 5, imageId: '' }, ...A);
    ok(st.bgColor === DEFAULT_BG_COLOR && st.bgUrl === DEFAULT_BG, 'สีที่ไม่ถูกรูปแบบต้องกลับเป็นค่าเริ่มต้น');
    ok(saveSettings({ bgOn: true }, 'x', 'y').error, 'ผู้ที่ไม่ใช่ผู้ดูแลต้องแก้ตั้งค่าไม่ได้');

    // 15) SSO: ล็อกอินอัตโนมัติด้วยอีเมล Google (ได้สิทธิ์ผู้ใช้ทั่วไปเท่านั้น)
    fresh();
    const publicTitles = titles(getData());
    sessionEmail_ = () => 'hr1@example.com';
    g = getData();
    eq(titles(g), ['ทุกคน', 'เฉพาะ HR', 'ผู้ล็อกอิน', 'หมวด A ท้าย'], 'SSO: อีเมลตรงกับผู้ใช้กลุ่ม HR ต้องเห็นลิงก์ HR และลิงก์ผู้ล็อกอิน (ไม่ต้องใส่รหัส)');
    eq(g.me, { name: 'พนักงาน HR', sso: true }, 'SSO: ต้องส่งชื่อผู้ใช้กลับไปแสดงบนหน้าเว็บ');
    ok(!('access' in g.items[0]) && !('groups' in g), 'SSO: ผู้ใช้ทั่วไปต้องไม่ได้ฟิลด์ของผู้ดูแล');
    ok(saveData({ title: 'x', link: 'https://x.example' }, '', '').error, 'SSO: ต้องไม่ได้สิทธิ์เขียนข้อมูลเด็ดขาด');
    ok(getStats('', '').views === 0 && !getAudit('', '').rows, 'SSO: ต้องเปิดดูสถิติหรือประวัติของผู้ดูแลไม่ได้');
    eq(titles(getData('hr1', 'wrong')), publicTitles, 'SSO: ส่งรหัสผิดมาต้องไม่ถูกแทนด้วยบัญชี Google (ใช้ตามที่ส่งมาเท่านั้น)');
    sessionEmail_ = () => 'off@example.com';
    eq(titles(getData()), publicTitles, 'SSO: ผู้ใช้ที่ถูกระงับต้องไม่ผ่าน');
    sessionEmail_ = () => 'stranger@example.com';
    eq(titles(getData()), publicTitles, 'SSO: อีเมลที่ไม่มีในชีต USERS เห็นเท่าผู้เข้าชมทั่วไป');
    sessionEmail_ = () => '';
    ok(!('me' in getData()), 'SSO: Google ไม่บอกอีเมล (เช่น Deploy แบบ Anyone) ต้องไม่มีผลใดๆ');
    sessionEmail_ = () => 'hr1@example.com';
    b = fresh(); sessionEmail_ = () => 'new1@example.com';
    r = saveUser({ user: 'new1', name: 'ใหม่', groups: 'HR', email: 'New1@Example.com' }, ...A);
    ok(!r.error && r.users.filter(x => x.user === 'new1')[0].email === 'new1@example.com', 'ผู้ใช้ที่ไม่ตั้งรหัสผ่านแต่มีอีเมลต้องบันทึกได้ (อีเมลเป็นตัวพิมพ์เล็ก)');
    ok(!login('new1', '').success && !login('new1', 'x').success, 'ผู้ใช้ที่ไม่มีรหัสผ่านต้องล็อกอินด้วยรหัสไม่ได้เลย');
    ok(titles(getData()).indexOf('เฉพาะ HR') > -1, 'ผู้ใช้ที่ไม่มีรหัสผ่านเข้าด้วย SSO ได้');
    ok(saveUser({ user: 'new2', name: 'x', email: 'new1@example.com' }, ...A).error, 'อีเมลซ้ำกับผู้ใช้อื่นต้องถูกปฏิเสธ');
    ok(saveUser({ user: 'new3', name: 'x', email: 'not-an-email' }, ...A).error, 'อีเมลที่รูปแบบผิดต้องถูกปฏิเสธ');
    ok(saveUser({ user: 'new4', name: 'x' }, ...A).error, 'ไม่มีทั้งรหัสผ่านและอีเมลต้องถูกปฏิเสธ');
    ok(!saveUser({ orig: 'new1', user: 'new1', name: 'ใหม่', groups: 'HR', email: 'new1@example.com' }, ...A).error, 'แก้ไขผู้ใช้โดยคงอีเมลเดิมต้องไม่ชนกับตัวเอง');
    sessionEmail_ = realSess;

    // 16) ประวัติการแก้ไข (AUDIT)
    b = fresh();
    r = saveData({ title: 'ลิงก์ตรวจประวัติ', link: 'https://audit.example', category: 'A' }, ...A);
    const aid = r.items.filter(i => i.title === 'ลิงก์ตรวจประวัติ')[0].id;
    updateData(aid, { title: 'ลิงก์ตรวจประวัติ', link: 'https://audit2.example', category: 'A' }, ...A);
    setActive(aid, false, ...A);
    deleteData(aid, ...A);
    saveUser({ user: 'audited', password: 'pw-9876', name: 'x', groups: 'HR' }, ...A);
    let au = getAudit(...A).rows;
    eq(au.map(x => x.action).slice(0, 4), ['เพิ่มผู้ใช้', 'ลบลิงก์', 'ซ่อนลิงก์', 'แก้ไขลิงก์'], 'ประวัติเรียงใหม่ไปเก่า และบันทึกครบทุกการกระทำ');
    ok(au.every(x => x.actor === 'admin' || x.actor === ''), 'ประวัติต้องระบุผู้ดูแลที่ทำรายการ');
    ok(au[1].detail.indexOf('https://audit2.example') > -1, 'ประวัติการลบต้องเก็บลิงก์ไว้เผื่อกู้คืน');
    ok(au[3].detail.indexOf('ลิงก์') > -1 && au[3].detail.indexOf('https://audit.example') > -1, 'ประวัติการแก้ไขต้องบอกว่าเปลี่ยนอะไรและค่าลิงก์เดิม');
    ok(JSON.stringify(b.sheets.AUDIT.d).indexOf('pw-9876') < 0 && JSON.stringify(b.sheets.AUDIT.d).indexOf('sha256') < 0, 'ประวัติต้องไม่มีรหัสผ่านหรือแฮช');
    ok(getAudit('hr1', '1234').error && getAudit('', '').error, 'ผู้ที่ไม่ใช่ผู้ดูแลต้องอ่านประวัติไม่ได้');
    login('admin', 'secret');
    ok(getAudit(...A).rows[0].action === 'เข้าสู่ระบบผู้ดูแล', 'การเข้าสู่ระบบของผู้ดูแลต้องมีในประวัติ');
    b = fresh(); for (let i = 0; i < MAX_FAILS; i++) login('admin', 'bad' + i);
    ok(b.sheets.AUDIT && JSON.stringify(b.sheets.AUDIT.d).indexOf('ล็อกบัญชีผู้ดูแล') > -1, 'การถูกล็อกเพราะรหัสผิดซ้ำต้องมีในประวัติ');
    fresh(); for (let i = 0; i < MAX_FAILS; i++) login('คนแปลกหน้า', 'bad' + i);
    ok(!sh_('AUDIT') || sh_('AUDIT').getLastRow() < 2, 'ชื่อที่ไม่มีอยู่จริงที่ถูกลองซ้ำต้องไม่ทำให้ประวัติบวม');
    b = fresh({ AUDIT: [['time', 'admin', 'action', 'target', 'detail'], [new Date('2020-01-01'), 'a', 'x', '', ''], [new Date(), 'a', 'y', '', '']] });
    cleanupOldRows();
    ok(b.sheets.AUDIT.getLastRow() === 2, 'ล้างประวัติที่เก่ากว่า 365 วัน เก็บแถวใหม่ไว้');

    // 17) ลากวาง (moveTo)
    b = fresh();
    const orderA = () => getData(...A).items.filter(i => i.category === 'A').map(i => i.id);
    eq(orderA(), ['1', '2', '5'], 'ลำดับตั้งต้น');
    moveTo('5', '1', false, ...A); eq(orderA(), ['5', '1', '2'], 'ลากไปวางก่อนรายการแรก');
    moveTo('5', '2', true, ...A); eq(orderA(), ['1', '2', '5'], 'ลากไปวางหลังรายการท้าย (ไปข้างหลัง)');
    moveTo('1', '5', true, ...A); eq(orderA(), ['2', '5', '1'], 'ลากรายการแรกไปท้ายสุด');
    moveTo('1', '5', false, ...A); eq(orderA(), ['2', '1', '5'], 'ลากไปวางก่อนรายการกลาง');
    moveTo('2', '2', false, ...A); moveTo('2', '1', false, ...A); eq(orderA(), ['2', '1', '5'], 'วางที่เดิมต้องไม่เปลี่ยนลำดับ');
    ok(moveTo('1', '3', false, ...A).error, 'ลากข้ามหมวดหมู่ต้องถูกปฏิเสธ');
    ok(moveTo('1', 'nope', false, ...A).error && moveTo('nope', '1', false, ...A).error, 'รหัสที่ไม่มีอยู่ต้องแจ้งข้อผิดพลาด');
    ok(moveTo('1', '2', false, 'hr1', '1234').error, 'ผู้ใช้ทั่วไปต้องลากเรียงไม่ได้');
    const fullIds = getData(...A).items.map(i => i.id).sort().join(',');
    eq(fullIds, '1,2,3,4,5', 'หลังย้ายหลายครั้งต้องไม่มีแถวหายหรือซ้ำ');
    const it2 = getData(...A).items.filter(i => i.id === '2')[0];
    ok(it2.title === 'เฉพาะ HR' && it2.access === 'HR' && it2.link === 'https://b.example', 'ข้อมูลทั้งแถวต้องย้ายไปพร้อมกัน');
    ok(getAudit(...A).rows[0].action === 'จัดลำดับลิงก์' || getAudit(...A).rows.some(x => x.action === 'จัดลำดับลิงก์'), 'การจัดลำดับต้องมีในประวัติ');

    // 18) ตรวจลิงก์เสีย
    b = fresh();
    eq(['ok', 'ok', 'login', 'login', 'broken', 'broken', 'broken', 'warn', 'warn'].join(), [200, 302, 401, 403, 404, 410, 503, 429, 400].map(classify_).join(), 'จัดกลุ่มรหัส HTTP ถูกต้อง');
    const calls = [], codes = { 'https://a.example': 200, 'https://b.example': 404, 'https://c.example': 403, 'https://e.example': 'THROW' };
    fetchCode_ = url => { calls.push(url); const c = codes[url]; if (c === 'THROW') throw new Error('Exception: DNS error'); return c; };
    r = checkLinks(...A);
    eq([r.checkResult.total, r.checkResult.checked, r.checkResult.broken, r.checkResult.warn], [4, 4, 2, 0], 'ตรวจลิงก์ที่เปิดอยู่ 4 รายการ (ข้ามที่ซ่อนอยู่) เสีย 2');
    ok(calls.indexOf('https://d.example') < 0, 'ลิงก์ที่ซ่อนอยู่ต้องไม่ถูกตรวจ');
    const chk = {}; r.items.forEach(i => { chk[i.id] = i.chk; });
    eq(chk, { '1': 'ok', '2': 'broken', '3': 'login', '4': undefined, '5': 'broken' }, 'ผู้ดูแลเห็นผลตรวจที่ลิงก์แต่ละรายการ');
    ok(r.items.filter(i => i.id === '2')[0].chkCode === 404 && r.items.filter(i => i.id === '5')[0].chkNote.indexOf('DNS') > -1, 'เก็บรหัส HTTP และสาเหตุเมื่อติดต่อไม่ได้');
    eq([r.check.broken, r.check.warn], [2, 0], 'สรุปจำนวนลิงก์เสียสำหรับแถบแจ้งเตือน');
    g = getData();
    ok(g.items.every(i => !('chk' in i)) && !('check' in g) && !('notifyEmail' in g), 'ผู้เข้าชมทั่วไปต้องไม่เห็นผลตรวจลิงก์');
    ok(checkLinks('hr1', '1234').error && checkLinks('', '').error, 'ผู้ที่ไม่ใช่ผู้ดูแลสั่งตรวจลิงก์ไม่ได้');
    const n0 = calls.length;
    r = runLinkCheck_(-1);
    ok(r.partial === true && r.checked === 0 && calls.length === n0 && r.broken === 2, 'หมดเวลา: ไม่ตรวจเพิ่ม และคงผลครั้งก่อนไว้');
    setActive('2', false, ...A);
    ok(getData(...A).check.broken === 1, 'ลิงก์ที่ถูกซ่อนไม่นับเป็นลิงก์เสีย');
    setActive('2', true, ...A);
    const mails = []; mail_ = (to, sub, body) => mails.push([to, sub, body]);
    b.sheets.custom.d[1][8] = 'Boss@Example.com';
    checkLinksScheduled();
    ok(mails.length === 0, 'ลิงก์ที่เสียอยู่แล้วต้องไม่ส่งอีเมลซ้ำ');
    codes['https://a.example'] = 500;
    checkLinksScheduled();
    ok(mails.length === 1 && mails[0][0] === 'boss@example.com' && mails[0][2].indexOf('ทุกคน') > -1 && mails[0][2].indexOf('เฉพาะ HR') < 0, 'ส่งอีเมลแจ้งเฉพาะลิงก์ที่เพิ่งเสีย');
    checkLinksScheduled();
    ok(mails.length === 1, 'รันซ้ำโดยไม่มีลิงก์เสียใหม่ต้องไม่ส่งอีเมลอีก');
    b.sheets.custom.d[1][8] = ''; codes['https://c.example'] = 404;
    checkLinksScheduled();
    ok(mails.length === 1, 'ไม่ตั้งอีเมลแจ้งเตือนต้องไม่ส่ง');
    b = fresh(); fetchCode_ = () => 200; checkLinks(...A);
    b.sheets.DATA.d[1][3] = 'ftp://x.example';
    ok(runLinkCheck_(1000).total === 3, 'ลิงก์ที่ไม่ใช่ http(s) ต้องไม่ถูกส่งไปตรวจ');

    // 19) ตั้งค่า: ลิงก์เว็บสำหรับ QR และอีเมลแจ้งเตือน
    fresh();
    st = saveSettings({ bgOn: true, bgColor: '#0b1215', blur: 5, imageId: '', portalUrl: 'https://portal.example/exec', notifyEmail: 'Boss@Example.com' }, ...A);
    ok(st.portalUrl === 'https://portal.example/exec' && st.notifyEmail === 'boss@example.com', 'บันทึกลิงก์เว็บและอีเมลแจ้งเตือนได้');
    ok(settings_().portalUrl === 'https://portal.example/exec' && !('notifyEmail' in settings_()), 'ค่าที่ฝังในหน้าเว็บสาธารณะต้องไม่มีอีเมลแจ้งเตือน');
    st = saveSettings({ bgOn: true, bgColor: '#0b1215', blur: 5, imageId: '' }, ...A);
    ok(st.portalUrl === 'https://portal.example/exec' && st.notifyEmail === 'boss@example.com', 'ไม่ส่งฟิลด์มาต้องไม่ลบค่าเดิม');
    ok(saveSettings({ bgOn: true, portalUrl: 'javascript:alert(1)' }, ...A).error, 'ลิงก์เว็บที่ไม่ใช่ http(s) ต้องถูกปฏิเสธ');
    ok(saveSettings({ bgOn: true, notifyEmail: 'bad' }, ...A).error, 'อีเมลแจ้งเตือนผิดรูปแบบต้องถูกปฏิเสธ');
    st = saveSettings({ bgOn: true, bgColor: '#0b1215', blur: 5, imageId: '', portalUrl: '', notifyEmail: '' }, ...A);
    ok(st.portalUrl === '' && st.notifyEmail === '', 'ส่งค่าว่างมาเพื่อลบได้');

    // 20) สิทธิ์รายคน (คอลัมน์ links ในชีต USERS) และชีต USERS ที่ F เป็น links ไม่ใช่ email
    fresh({
      USERS: [['user', 'password', 'groups', 'name', 'active', 'links'],
        ['staff', '1234', 'USER', 'USER1', 'TRUE', '2, 4'],
        ['plain', '1234', 'USER', 'USER2', 'TRUE', '']],
      DATA: [header,
        ['1', 'ทุกคน', 'd', 'https://a.example', 'A', '', '', 'TRUE', '', '', ''],
        ['2', 'ส่วนตัว 2', 'd', 'https://b.example', 'A', '', '', 'TRUE', '', '', 'private'],
        ['3', 'ส่วนตัว 3', 'd', 'https://c.example', 'A', '', '', 'TRUE', '', '', 'private'],
        ['4', 'ส่วนตัว 4', 'd', 'https://d.example', 'B', '', '', 'TRUE', '', '', 'private']]
    });
    eq(titles(getData()), ['ทุกคน'], 'ผู้เข้าชมทั่วไปไม่เห็นลิงก์ private');
    eq(titles(getData('plain', '1234')), ['ทุกคน'], 'ผู้ใช้ที่ไม่ได้รับสิทธิ์รายคนไม่เห็นลิงก์ private');
    eq(titles(getData('staff', '1234')), ['ทุกคน', 'ส่วนตัว 2', 'ส่วนตัว 4'], 'ผู้ใช้เห็นเฉพาะลิงก์ private ที่อยู่ในคอลัมน์ links ของตน');
    eq(titles(getData('admin', 'secret')), ['ทุกคน', 'ส่วนตัว 2', 'ส่วนตัว 3', 'ส่วนตัว 4'], 'ผู้ดูแลเห็นทุกลิงก์');
    sessionEmail_ = () => 'x@example.com';
    ok(!('me' in getData()), 'ชีตที่ไม่มีคอลัมน์ email ต้องไม่ทำให้ SSO พัง');
    sessionEmail_ = realSess;
    // บันทึก/แก้ไขผู้ใช้ต้องไม่ทับคอลัมน์ links และต้องสร้างคอลัมน์ email ต่อท้าย
    b = ss_();
    r = saveUser({ orig: 'staff', user: 'staff', name: 'USER1', groups: 'USER', email: 'Staff@Example.com' }, ...A);
    ok(!r.error, 'แก้ไขผู้ใช้ในชีตที่ F เป็น links ต้องไม่ error');
    ok(String(b.sheets.USERS.d[1][5]) === '2, 4', 'แก้ไขผู้ใช้ต้องไม่ทับคอลัมน์ links');
    ok(String(b.sheets.USERS.d[0][6]) === 'email' && String(b.sheets.USERS.d[1][6]) === 'staff@example.com', 'อีเมลต้องไปอยู่คอลัมน์ email ที่เพิ่มต่อท้าย');
    ok(r.users.filter(x => x.user === 'staff')[0].links === '2,4', 'listUsers ส่งค่า links กลับมาให้ผู้ดูแล');
    r = saveUser({ user: 'newbie', name: 'N', password: 'abcd', groups: 'USER', email: 'n@example.com' }, ...A);
    ok(!r.error && String(b.sheets.USERS.d[3][5] || '') === '' && String(b.sheets.USERS.d[3][6]) === 'n@example.com', 'ผู้ใช้ใหม่ต้องไม่เขียนอีเมลลงคอลัมน์ links');
    sessionEmail_ = () => 'staff@example.com';
    eq(titles(getData()), ['ทุกคน', 'ส่วนตัว 2', 'ส่วนตัว 4'], 'SSO ต้องได้สิทธิ์รายคนด้วย');
    sessionEmail_ = realSess;
  } catch (e) {
    failures.push('ชุดทดสอบหยุดกลางคันด้วยข้อผิดพลาด: ' + e + (e && e.stack ? '\n' + e.stack : ''));
  } finally {
    ss_ = realSs; CACHE_NS = realNs; sessionEmail_ = realSess; fetchCode_ = realFetch; mail_ = realMail;
  }

  const msg = failures.length
    ? 'ไม่ผ่าน ' + failures.length + ' ข้อ (ผ่าน ' + passed + ')\n\n' + failures.join('\n')
    : 'ผ่านทั้งหมด ' + passed + ' ข้อ';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert('ผลการทดสอบ', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return msg;
}
