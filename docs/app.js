let items = [], q = '', flt = '', isAdmin = false, T = '', stats = { views: 0, clicks: {} }, me = null, allGroups = [], selIdx = -1;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} } };
let cat = ls.get('cat', ''), cats = [];
const PAL = ['#9be3c0', '#8ec5ff', '#ffd479', '#ffa8b8', '#c9b6ff', '#ffb98a'];
const colorOf = c => cats.includes(c) ? PAL[cats.indexOf(c) % PAL.length] : 'var(--accent)';
let pins = ls.get('pins', []), recent = ls.get('recent', []);
const run = (fn, ...a) => new Promise((ok, no) => google.script.run.withSuccessHandler(ok).withFailureHandler(no)[fn](...a));
const modal = id => bootstrap.Modal.getOrCreateInstance($(id));
const STATUS = { ok: 'ใช้งานได้ปกติ', maintenance: 'กำลังปรับปรุง', down: 'ใช้งานไม่ได้' };
const safeHref = l => /^https?:\/\//i.test(String(l || '')) ? l : '#';

const ANIM_OK = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
// --- ค่าตั้งค่าหน้าเว็บ (จากชีต custom) ---
const BOOT = window.__BOOT__;
const ADMIN_PAGE = false; // หน้าผู้ดูแล (?page=admin) เท่านั้นที่มีโค้ดส่วนผู้ดูแล
const rootStyle = document.documentElement.style;
let cfg = BOOT;
// รับ: รหัสไฟล์ Drive | ลิงก์แชร์ Drive | https://... → คืน URL ภาพ หรือ '' (ตรงกับ bgSource_ ฝั่งเซิร์ฟเวอร์)
function bgSrc(raw) {
  const v = String(raw || '').trim(); if (!v) return '';
  const m = v.match(/\/d\/([\w-]{10,})/) || v.match(/[?&]id=([\w-]{10,})/);
  if (m) return 'https://lh3.googleusercontent.com/u/0/d/' + m[1];
  if (/^https:\/\//i.test(v)) return /^[^\s"'()<>\\]+$/.test(v) ? v : '';
  return /^[\w-]{10,}$/.test(v) ? 'https://lh3.googleusercontent.com/u/0/d/' + v : '';
}
const bgCssOf = raw => { const s = bgSrc(raw); return s ? `url("${s}")` : BOOT.defBg; };
// แยกเป็นตัวอักษรโดยไม่ตัดสระ/วรรณยุกต์ภาษาไทยออกจากพยัญชนะ
function buildTitle(t) {
  const ch = String(t || '').match(/\P{M}\p{M}*/gu) || [], h = $('ttl');
  h.setAttribute('aria-label', t);
  h.style.setProperty('--n', ch.length || 1);
  h.innerHTML = ch.map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
  h.classList.add('ready');
  return 900 + Math.max(0, ch.length - 1) * 70; // เวลาที่ตัวอักษรตัวสุดท้ายเล่นเสร็จ (ตรงกับ CSS .title span)
}

// ซ่อนส่วนอื่นไว้ก่อน แล้วไล่แสดง (ค้นหา → แท็บ → รายการ → แถบผู้ดูแล → ปุ่มออกจากระบบ) หลังชื่อเล่นเอฟเฟกต์เสร็จ
let stageT = 0;
function stageAfterTitle(ms) {
  const m = document.querySelector('main'); clearTimeout(stageT);
  m.classList.remove('staged'); m.classList.add('pre');
  [...m.children].filter(c => !c.classList.contains('title')).forEach((c, i) => c.style.setProperty('--s', i));
  stageT = setTimeout(() => {
    m.classList.remove('pre'); m.classList.add('staged');
    const g = $('grid'); g.querySelectorAll('.item').forEach((el, i) => el.style.setProperty('--k', Math.min(i, 14)));
    g.classList.add('rowin'); setTimeout(() => g.classList.remove('rowin'), 2200);
    if (isAdmin) {
      const a = $('admin'); a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop'); setTimeout(() => a.classList.remove('pop'), 1600);
    }
    if (me) $('loginBtn').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 900, fill: 'backwards' }); // ปุ่มออกจากระบบ (ฟุตเตอร์) ค่อยๆ ปรากฏ
    setTimeout(() => m.classList.remove('staged'), 2600);
  }, ANIM_OK ? Math.max(0, ms) : 0);
}
function showBanner(b) {
  const el = $('banner');
  if (!b || !b.text) { el.hidden = true; return; }
  el.className = 'banner ' + (b.level === 'warn' || b.level === 'danger' ? b.level : 'info');
  $('banTxt').textContent = b.text; el.hidden = false;
}
const cardBgOf = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''), n = m ? parseInt(m[1], 16) : 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${(a / 100).toFixed(2)})`; };
function applyCfg(c) {
  rootStyle.setProperty('--dynamic-bg-url', c.bgCss);
  rootStyle.setProperty('--blur-val', c.blur);
  rootStyle.setProperty('--ov', c.overlay / 100);
  rootStyle.setProperty('--card-blur', c.cardBlur);
  rootStyle.setProperty('--card-bg', c.cardBg);
  buildTitle(c.title); showBanner(c.banner);
  $('sub').textContent = c.sub;
  $('foot').textContent = c.footer; $('foot').dataset.t = c.footer;
}
stageAfterTitle(buildTitle(BOOT.title) - 200); showBanner(BOOT.banner);
$('banX').onclick = () => { $('banner').hidden = true; };

// --- ข้อมูล / เซสชัน ---
function setData(r) {
  if (r.error) throw new Error(r.error);
  if (me && r.session === false) { forceLogout(); return; }
  items = r.items;
  cats = [...new Set(items.map(i => i.category || 'ทั่วไป'))];
  if (r.groups) allGroups = r.groups;
  if (r.footer != null) { $('foot').textContent = r.footer; $('foot').dataset.t = r.footer; }
  render();
  if (r.note) setTimeout(() => alert(r.note), 50);
}
async function act(fn, ...a) {
  $('busy').style.display = 'flex'; let ok = false;
  try { setData(await run(fn, ...a, T)); ok = true; }
  catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  $('busy').style.display = 'none';
  return ok;
}
// ปุ่มเข้า/ออกจากระบบ (อยู่ข้างคำอธิบายใต้หัวเรื่อง) — r = ผลล็อกอิน หรือ null เมื่อยังไม่ล็อกอิน
function setLoginBtn(r) {
  const b = $('loginBtn'); if (!b) return; // หน้าปกติของผู้ใช้ทั่วไปไม่มีปุ่มล็อกอิน (มีเฉพาะหน้าผู้ดูแล)
  b.innerHTML = r ? '<i class="fas fa-right-from-bracket" aria-hidden="true"></i><span class="lb">ออกจากระบบ<span class="lo-n"> · ' + esc(r.name) + '</span></span>'
                  : '<i class="fas fa-user" aria-hidden="true"></i><span class="lb">เข้าสู่ระบบ</span>';
  b.title = r ? 'ออกจากระบบ · ' + r.name : ''; b.classList.toggle('on', !!r); b.style.display = '';
}
// จำการล็อกอินไว้ในแท็บนี้ (sessionStorage: หายเมื่อปิดแท็บ และโทเคนหมดอายุที่เซิร์ฟเวอร์ใน 6 ชม.) โหลดหน้าใหม่แล้วไม่ต้องกรอกรหัสซ้ำ
const ss = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del(k) { try { sessionStorage.removeItem(k); } catch (e) {} } };
// ใช้ผลล็อกอินกับหน้าจอ (ใช้ทั้งตอนกดล็อกอินและตอนกู้เซสชันหลังโหลดหน้าใหม่)
function enterSession(r, st, d) {
  T = r.token; isAdmin = !!r.admin; me = r;
  document.body.classList.toggle('adm', isAdmin);
  if ($('admin')) $('admin').style.display = isAdmin ? 'flex' : 'none';
  setLoginBtn(r);
  if (st && !st.error) { stats = st; if ($('sv')) $('sv').textContent = st.views; }
  setData(d);
  ss.set('sess', { token: r.token, admin: !!r.admin, name: r.name });
}
function localLogout() {
  isAdmin = false; me = null; T = '';
  document.body.classList.remove('adm'); if ($('admin')) $('admin').style.display = 'none';
  const dr = $('adminDrawer') && bootstrap.Offcanvas.getInstance($('adminDrawer')); if (dr) dr.hide();
  setLoginBtn(null); ss.del('sess');
}
async function forceLogout() {
  alert('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  localLogout();
  document.querySelectorAll('.modal.show').forEach(m => bootstrap.Modal.getInstance(m) && bootstrap.Modal.getInstance(m).hide());
  try { setData(await run('getData', '')); } catch (e) {}
}

// --- แสดงรายการ ---
const terms = () => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function hl(text) { // ไฮไลต์คำที่ค้นหา
  const t = terms(), s = String(text == null ? '' : text);
  if (!t.length) return esc(s);
  return s.split(new RegExp('(' + t.map(reEsc).join('|') + ')', 'gi')).map((p, i) => i % 2 ? `<mark>${esc(p)}</mark>` : esc(p)).join('');
}
const isIssue = i => i.status === 'maintenance' || i.status === 'down' || i.health === 'down';
const isFresh = i => i.tag === 'new' || i.tag === 'updated';

function row(i, adm, canUp, canDown) {
  const off = String(i.active).toUpperCase() === 'FALSE', pin = pins.includes(i.id);
  const tag = (i.tag === 'new' ? '<b class="tag">ใหม่</b>' : i.tag === 'updated' ? '<b class="tag">อัปเดต</b>' : '')
    + (adm && i.tagLeft ? `<small class="text-white-50">เหลือ ${esc(i.tagLeft)} วัน</small>` : '')
    + (adm && i.tagExpired ? '<small class="text-white-50">ป้ายหมดอายุ</small>' : '');
  const st = i.status || (i.health === 'down' ? 'down' : '');
  const tip = i.status ? STATUS[i.status] : 'ตรวจพบว่าเปิดลิงก์ไม่ได้ (ตรวจอัตโนมัติ)';
  const dot = STATUS[st] ? `<i class="dot ${esc(st)}" title="${esc(tip)}"></i>` : '';
  const ico = i.icon ? `<span class="ico">${esc(i.icon)}</span>` : '';
  const drag = adm && !q.trim() && !flt, own = isHex(i.color);
  return `<div class="item ${adm ? 'adm' : ''} ${own ? 'cc' : ''} ${off ? 'off' : ''}" data-id="${esc(i.id)}" ${drag ? 'draggable="true"' : ''} style="--c:${own ? i.color : colorOf(i.category || 'ทั่วไป')}">
    <a class="main" href="${esc(safeHref(i.link))}" target="_blank" rel="noopener">
      <span class="t">${ico}<span>${hl(i.title)}</span>${dot}${tag}${off ? '<small class="text-white-50">ซ่อนอยู่</small>' : ''}${adm && i.access ? `<small class="text-white-50"><i class="fas fa-lock"></i> ${esc(i.access)}</small>` : ''}</span>
      <span class="d">${hl(i.description || i.desc || '')}</span>
    </a>
    <div class="act">
      ${adm ? `<small class="text-white-50 me-1" title="จำนวนคลิก">${stats.clicks[i.id] || 0}</small>
        <button class="ic ${i.hasNote ? 'on' : ''}" data-a="note" title="${i.hasNote ? 'โน้ตลับ (มีบันทึกอยู่)' : 'โน้ตลับ (เข้ารหัส เฉพาะผู้ดูแล)'}"><i class="fas fa-key"></i></button>
        <button class="ic" data-a="edit" title="แก้ไข"><i class="fas fa-pen"></i></button>
        <button class="ic" data-a="dup" title="ทำสำเนา"><i class="fas fa-clone"></i></button>
        <button class="ic" data-a="toggle" title="${off ? 'เปิดใช้งาน' : 'ซ่อนชั่วคราว'}"><i class="fas fa-eye${off ? '-slash' : ''}"></i></button>
        <button class="ic" data-a="up" title="ขึ้น" ${canUp ? '' : 'disabled'}><i class="fas fa-arrow-up"></i></button>
        <button class="ic" data-a="down" title="ลง" ${canDown ? '' : 'disabled'}><i class="fas fa-arrow-down"></i></button>
        <button class="ic" data-a="del" title="ลบ (ย้ายไปถังขยะ)"><i class="fas fa-trash-can"></i></button>` : ''}
      <button class="ic ${pin ? 'on' : ''}" data-a="pin" title="ปักหมุด"><i class="${pin ? 'fas' : 'far'} fa-star"></i></button>
      <i class="fas fa-arrow-right go"></i>
    </div></div>`;
}

// แท็บหมวด: เลื่อนให้แท็บที่เลือกอยู่ในจอ (ตอนวาดแท็บใหม่ตำแหน่งเลื่อนถูกรีเซ็ต) และแสดงเงาจางที่ขอบด้านที่ยังเลื่อนต่อได้
function edgeFade(t, center, sel) {
  if (!t || !t.firstElementChild) return;
  if (center) {
    const on = t.querySelector(sel);
    if (on && (on.offsetLeft < t.scrollLeft || on.offsetLeft + on.offsetWidth > t.scrollLeft + t.clientWidth)) t.scrollLeft = on.offsetLeft - (t.clientWidth - on.offsetWidth) / 2;
  }
  t.classList.toggle('fl', t.scrollLeft > 4);
  t.classList.toggle('fr', t.scrollLeft + t.clientWidth < t.scrollWidth - 4);
}
const tabsFade = center => edgeFade($('tabs'), center, '.tab.on');
$('tabs').addEventListener('scroll', () => tabsFade(), { passive: true });
addEventListener('resize', () => { tabsFade(); edgeFade($('qa')); });
// เมาส์: ลูกกลิ้งแนวตั้งเลื่อนแถบที่ล้นจอ (หน้าต่างแคบ < 900px) ไปทางข้างได้ ไม่ต้องกด Shift
document.addEventListener('wheel', e => {
  const s = e.target.closest && e.target.closest('.tabs,.qa');
  if (!s || s.scrollWidth <= s.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  const max = s.scrollWidth - s.clientWidth;
  if ((e.deltaY < 0 && s.scrollLeft <= 0) || (e.deltaY > 0 && s.scrollLeft >= max - 1)) return; // สุดทางแล้ว ปล่อยให้หน้าเลื่อนต่อ
  s.scrollLeft += e.deltaY; e.preventDefault();
}, { passive: false });
function render() {
  const ts = terms(), k = ts.length > 0, byId = id => items.find(i => i.id === id);
  const sec = (name, list, adm) => `<section class="sec" data-cat="${esc(name)}" style="--c:${colorOf(name)}"><h2><span class="hn">${esc(name)}</span><span>${list.length}</span></h2>${list.map((i, n) => row(i, adm, n > 0, n < list.length - 1)).join('')}</section>`;
  if (cat && !cats.includes(cat)) cat = '';
  const nNew = items.filter(isFresh).length, nIss = items.filter(isIssue).length;
  if ((flt === 'new' && !nNew) || (flt === 'issue' && !nIss)) flt = '';
  $('flt').innerHTML = (nNew || nIss) ? [['', 'ทั้งหมด', null], ['new', 'ใหม่/อัปเดต', nNew], ['issue', 'มีปัญหา', nIss]]
    .filter(([v, , n]) => v === '' || n)
    .map(([v, l, n]) => `<button class="fchip ${flt === v ? 'on' : ''}" data-f="${v}">${l}${n != null ? `<small>${n}</small>` : ''}</button>`).join('') : '';
  const cnt = c => items.filter(i => (i.category || 'ทั่วไป') === c).length;
  $('tabs').innerHTML = cats.length > 1 && !k ? [['', 'ทั้งหมด', items.length], ...cats.map(c => [c, c, cnt(c)])]
    .map(([v, l, n]) => `<button class="tab ${cat === v ? 'on' : ''}" data-c="${esc(v)}">${esc(l)}<small>${n}</small></button>`).join('') : '';
  tabsFade(true);
  let h = '';
  if (!k && !cat && !flt) {
    const p = pins.map(byId).filter(Boolean), pinSet = new Set(p.map(i => i.id)), r = recent.map(byId).filter(i => i && !pinSet.has(i.id));
    const chip = i => `<a class="qchip" href="${esc(safeHref(i.link))}" target="_blank" rel="noopener" data-id="${esc(i.id)}" title="${esc(i.title)}" style="--c:${isHex(i.color) ? i.color : colorOf(i.category || 'ทั่วไป')}">${i.icon ? `<span class="ico">${esc(i.icon)}</span>` : ''}<span class="qt">${esc(i.title)}</span></a>`;
    if (p.length || r.length) h += `<div class="qa" id="qa" role="group" aria-label="ทางลัด: ปักหมุดและใช้ล่าสุด">${p.length ? '<span class="ql"><i class="fas fa-star" aria-hidden="true"></i>ปักหมุด</span>' + p.map(chip).join('') : ''}${r.length ? '<span class="ql"><i class="fas fa-clock-rotate-left" aria-hidden="true"></i>ใช้ล่าสุด</span>' + r.map(chip).join('') : ''}</div>`;
  }
  const passF = i => !flt || (flt === 'new' ? isFresh(i) : isIssue(i));
  const hay = i => `${i.title} ${i.description || i.desc || ''} ${i.category || 'ทั่วไป'}`.toLowerCase();
  const g = {};
  items.filter(i => passF(i) && (k ? ts.every(t => hay(i).includes(t)) : (!cat || (i.category || 'ทั่วไป') === cat)))
       .forEach(i => (g[i.category || 'ทั่วไป'] = g[i.category || 'ทั่วไป'] || []).push(i));
  Object.keys(g).forEach(c => h += sec(c, g[c], isAdmin));
  $('grid').innerHTML = h || `<div class="empty">${k ? `ไม่พบ “${esc(q)}” ลองคำอื่น หรือกดปุ่ม ✕ เพื่อล้างการค้นหา` : flt ? 'ไม่มีรายการในตัวกรองนี้' : isAdmin ? 'ยังไม่มีลิงก์ กด “เพิ่มลิงก์” เพื่อเริ่มต้น' : me ? 'ยังไม่มีลิงก์ที่คุณเข้าถึงได้' : 'เข้าสู่ระบบเพื่อดูลิงก์ตามสิทธิ์ของคุณ'}</div>`;
  edgeFade($('qa'));
  selIdx = -1;
}

// เปิดลิงก์ (จากแถวหรือชิปทางลัด): จำเป็น “ใช้ล่าสุด” และนับสถิติ
function usedLink(id, it) {
  recent = [id, ...recent.filter(x => x !== id)].slice(0, 5); savePrefs();
  if (!isAdmin) run('logClick', id, it && it.title, T).catch(() => {});
}
$('grid').addEventListener('scroll', e => { if (e.target.id === 'qa') edgeFade(e.target); }, true); // scroll ไม่ bubble จึงดักตอน capture
$('grid').addEventListener('click', e => {
  const qc = e.target.closest('.qchip');
  if (qc) { usedLink(qc.dataset.id, items.find(i => i.id === qc.dataset.id)); return; }
  const r = e.target.closest('.item'); if (!r) return;
  const id = r.dataset.id, b = e.target.closest('[data-a]'), it = items.find(i => i.id === id);
  if (b) {
    const a = b.dataset.a;
    if (a === 'pin') { pins = pins.includes(id) ? pins.filter(x => x !== id) : [id, ...pins]; savePrefs(); render(); }
    else if (a === 'note') openNote(it);
    else if (a === 'edit') openForm(it);
    else if (a === 'dup') openForm({ ...it, id: '', title: it.title + ' (สำเนา)' });
    else if (a === 'toggle') act('setActive', id, String(it.active).toUpperCase() === 'FALSE');
    else if (a === 'up' || a === 'down') act('moveData', id, a);
    else if (a === 'del' && confirm('ลบรายการนี้? (ย้ายไปถังขยะ กู้คืนได้ภายใน 30 วัน)')) act('deleteData', id);
  } else if (e.target.closest('.main')) usedLink(id, it);
});

// ลากวางเพื่อจัดเรียง (ผู้ดูแล, ภายในหมวดเดียวกัน; บนมือถือใช้ปุ่มลูกศร)
let dragId = null;
const clearDrop = () => document.querySelectorAll('.dropb,.dropa').forEach(x => x.classList.remove('dropb', 'dropa'));
$('grid').addEventListener('dragstart', e => {
  const r = e.target.closest('.item[draggable="true"]'); if (!r || !isAdmin) return;
  dragId = r.dataset.id; r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move';
  try { e.dataTransfer.setData('text/plain', dragId); } catch (x) {}
});
$('grid').addEventListener('dragend', () => { dragId = null; clearDrop(); document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); });
$('grid').addEventListener('dragover', e => {
  if (!dragId) return;
  const r = e.target.closest('.item[draggable="true"]'); if (!r || r.dataset.id === dragId) return;
  const src = document.querySelector(`.item[draggable="true"][data-id="${dragId}"]`);
  if (!src || src.closest('.sec') !== r.closest('.sec')) return;
  e.preventDefault();
  const b = r.getBoundingClientRect();
  clearDrop(); r.classList.add(e.clientY > b.top + b.height / 2 ? 'dropa' : 'dropb');
});
$('grid').addEventListener('drop', e => {
  if (!dragId) return;
  const r = e.target.closest('.item[draggable="true"]'); if (!r || r.dataset.id === dragId) return;
  e.preventDefault();
  const id = dragId, after = r.classList.contains('dropa'); clearDrop();
  act('reorderData', id, r.dataset.id, after);
});

$('tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (!b) return;
  cat = b.dataset.c; savePrefs(); render();
});
$('flt').addEventListener('click', e => {
  const b = e.target.closest('.fchip'); if (!b) return;
  flt = b.dataset.f; render();
});

// --- ช่องค้นหา + ปุ่ม X + เลือกผลลัพธ์ด้วยลูกศร ---
function setQ(v) { q = v; $('q').value = v; $('qx').classList.toggle('show', !!v); render(); }
let qTimer = 0; // หน่วง 120 มิลลิวินาทีหลังพิมพ์ตัวสุดท้ายก่อนวาดรายการใหม่ (พิมพ์เร็วไม่สร้างรายการซ้ำทุกตัวอักษร)
$('q').addEventListener('input', e => { q = e.target.value; $('qx').classList.toggle('show', !!q); clearTimeout(qTimer); qTimer = setTimeout(render, 120); });
$('qx').addEventListener('click', () => { setQ(''); $('q').focus(); });
const mains = () => [...document.querySelectorAll('#grid .main')];
function setSel(n) {
  document.querySelectorAll('.item.sel').forEach(x => x.classList.remove('sel'));
  const m = mains(); if (!m.length) { selIdx = -1; return; }
  selIdx = (n + m.length) % m.length;
  const it = m[selIdx].closest('.item'); it.classList.add('sel'); it.scrollIntoView({ block: 'nearest' });
}
addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName), s = $('q');
  if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); s.focus(); s.select(); }
  else if (document.activeElement !== s) return;
  else if (e.key === 'Escape') { setQ(''); s.blur(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(selIdx + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(selIdx < 0 ? -1 : selIdx - 1); }
  else if (e.key === 'Enter') { const a = mains()[selIdx >= 0 ? selIdx : 0]; if (a) a.click(); }
});

const isHex = c => /^#[0-9a-f]{6}$/i.test(String(c || ''));
// --- เข้าสู่ระบบ ---
// ===== Genie effect =====
// หั่นภาพหน้าจอเป็นแถบแนวนอน แล้วคำนวณตำแหน่ง/ความกว้างของ "เส้นขอบ" แต่ละเส้นตามเวลา:
// เส้นที่อยู่ใกล้จุดดูด (กรอบยืนยันตัวตน) ถูกดูดก่อน ส่วนที่ไกลตามมาทีหลัง จึงเกิดรูปทรงกรวยบิดเบี้ยวแบบ Genie
const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = p => p * p * (3 - 2 * p);
const GENIE_LAG = 0.55; // ยิ่งมาก ส่วนที่ไกลจุดดูดยิ่งตามช้า (กรวยยาวขึ้น)
function genieEdge(y, t, P) { // P = { tx, ty, W, H }
  const maxD = Math.max(P.ty, P.H - P.ty, 1), d = Math.abs(y - P.ty), sgn = y < P.ty ? -1 : 1;
  const p = clamp01((t - GENIE_LAG * (d / maxD)) / (1 - GENIE_LAG)), e = smooth(p);
  return {
    y: P.ty + sgn * d * (1 - e),                                   // เลื่อนเข้าหาจุดดูด (ลำดับเส้นคงเดิม ไม่ตีกลับ)
    s: 1 - 0.985 * Math.pow(e, 0.7),                                // บีบความกว้าง
    x: P.W / 2 + (P.tx - P.W / 2) * e + sgn * 0.05 * P.W * Math.sin(Math.PI * e), // เอนเป็นรูปตัว S
    p: p
  };
}
let genie = null, suck = null;
function buildGenie(tx, ty) {
  const W = innerWidth, H = innerHeight, P = { tx, ty, W, H };
  const main = document.querySelector('main'), foot = document.querySelector('footer');
  const mr = main.getBoundingClientRect(), fr = foot.getBoundingClientRect();
  const baseMain = main.cloneNode(true);
  const oEls = [...main.querySelectorAll('.sec, .item')], cEls = [...baseMain.querySelectorAll('.sec, .item')];
  oEls.forEach((el, i) => { if (el.getBoundingClientRect().top > H + 40) cEls[i].remove(); }); // ตัดส่วนที่อยู่ล่างจอออก ลดภาระ
  Object.assign(baseMain.style, { position: 'absolute', left: mr.left + 'px', top: mr.top + 'px', width: mr.width + 'px', margin: '0' });
  const baseFoot = foot.cloneNode(true);
  Object.assign(baseFoot.style, { position: 'absolute', left: fr.left + 'px', top: fr.top + 'px', width: fr.width + 'px', right: 'auto', bottom: 'auto' });
  const N = Math.min(48, Math.max(24, Math.round(H / 16))), h = H / N, ov = document.createElement('div'), slices = [];
  ov.id = 'genie';
  for (let i = 0; i < N; i++) {
    const sl = document.createElement('div'), inner = document.createElement('div');
    sl.className = 'gs'; sl.style.cssText = `top:${i * h}px;height:${h}px;width:${W}px`;
    inner.className = 'gi'; inner.style.cssText = `top:${-i * h}px;width:${W}px;height:${H}px`;
    inner.append(baseMain.cloneNode(true), baseFoot.cloneNode(true));
    sl.append(inner); ov.append(sl); slices.push(sl);
  }
  document.body.append(ov);
  main.style.visibility = 'hidden'; foot.style.visibility = 'hidden';
  genie = { ov, slices, N, h, P, main, foot };
}
function runGenie(dur) {
  return new Promise(done => {
    const { slices, N, h, P } = genie, W = P.W, t0 = performance.now();
    const frame = now => {
      const u = clamp01((now - t0) / dur), t = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; // ช้า→เร็ว→ช้า
      let prev = genieEdge(0, t, P);
      for (let i = 0; i < N; i++) {
        const nxt = genieEdge((i + 1) * h, t, P);
        const sx = Math.max((prev.s + nxt.s) / 2, 0.001), cx = (prev.x + nxt.x) / 2;
        const sy = Math.max((nxt.y - prev.y) / h, 0.0001), pm = (prev.p + nxt.p) / 2, el = slices[i];
        el.style.transform = `translate(${(cx - sx * W / 2).toFixed(2)}px,${(prev.y - i * h).toFixed(2)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
        el.style.opacity = (1 - smooth(clamp01((pm - 0.82) / 0.18))).toFixed(3);
        prev = nxt;
      }
      if (u < 1) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
}
async function playSuck() {
  const mc = document.querySelector('#loginModal .modal-content'), cr = mc.getBoundingClientRect();
  suck = { mc };
  let ok = true;
  try { buildGenie(cr.left + cr.width / 2, cr.top + cr.height / 2); } catch (e) { ok = false; removeGenie(); }
  mc.animate([ // กรอบเรืองแสงเมื่อดูดหน้าเว็บเข้ามา
    { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(155,227,192,0)' },
    { transform: 'scale(1.05)', boxShadow: '0 0 70px 14px rgba(155,227,192,.6)', offset: .6 },
    { transform: 'scale(1)', boxShadow: '0 0 30px 6px rgba(155,227,192,.35)' }
  ], { duration: 900, delay: 600, easing: 'ease-in-out', fill: 'both' });
  if (ok) await runGenie(1300);
  await mc.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.2)', opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
}
function removeGenie() { // เอาชั้น Genie ออก แล้วคืนหน้าจริง
  if (genie) { genie.ov.remove(); genie.main.style.visibility = ''; genie.foot.style.visibility = ''; genie = null; }
}
function endSuck(restoreModal) {
  removeGenie();
  if (restoreModal && suck) suck.mc.getAnimations().forEach(a => a.cancel());
  suck = null;
}
// หน้าใหม่ค่อยปรากฏ: เนื้อหาเลื่อนขึ้น → แถบผู้ดูแลเรืองแสง → รายการไล่เข้าทีละแถว
function revealPage() {
  endSuck(false);
  document.querySelector('footer').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 300, fill: 'backwards' });
  stageAfterTitle(buildTitle(cfg.title) - 200); // ชื่อเด้งขึ้น → แล้วเนื้อหา/แถบผู้ดูแล/ปุ่มออกจากระบบค่อยแสดง
}
$('loginModal').addEventListener('hidden.bs.modal', () => document.querySelector('#loginModal .modal-content').getAnimations().forEach(a => a.cancel()));

async function doLogin() {
  const u = $('userInput').value.trim(), p = $('passInput').value, btn = $('loginGo');
  if (btn.classList.contains('btn-loading')) return; // กันกดซ้ำระหว่างแอนิเมชัน
  btn.classList.add('btn-loading');
  try {
    const r = await run('login', u, p, device);
    if (!r.success) throw new Error(r.message);
    if (r.admin && !ADMIN_PAGE) { run('logout', r.token).catch(() => {}); throw new Error('บัญชีผู้ดูแลต้องเข้าสู่ระบบที่หน้าผู้ดูแล (ต่อท้ายลิงก์ด้วย ?page=admin)'); }
    // โหลดข้อมูลหลังล็อกอินไปพร้อมกับแอนิเมชัน
    const dataP = Promise.all([r.admin ? run('getStats', r.token) : null, run('getData', r.token)]);
    dataP.catch(() => {});
    if (ANIM_OK) await playSuck();
    const [st, d] = await dataP;
    enterSession(r, st, d);
    $('passInput').value = '';
    modal('loginModal').hide();
    if (ANIM_OK) revealPage();
  } catch (e) { endSuck(true); alert(e.message); }
  btn.classList.remove('btn-loading');
}
async function doLogout() {
  run('logout', T).catch(() => {});
  if (!ANIM_OK) { localLogout(); setData(await run('getData', '')); return; }
  const m = document.querySelector('main'), lb = $('loginBtn');
  const fade = (el, d) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: d, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
  const undo = () => [m, lb].forEach(el => el.getAnimations().forEach(a => a.cancel()));
  await Promise.all([fade(lb, 300), fade(m, 450)]); // ปุ่มออกจากระบบ (ฟุตเตอร์) จางหาย แล้วเนื้อหาจางตาม
  localLogout();
  let d;
  try { d = await run('getData', ''); } catch (e) { undo(); alert(e.message); return; }
  try { setData(d); } catch (e) { undo(); alert(e.message); return; }
  stageAfterTitle(buildTitle(cfg.title) - 200); // กลับหน้าสาธารณะ: ชื่อเด้งขึ้นใหม่ แล้วเนื้อหาค่อยแสดง
  undo();
  lb.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 500, fill: 'backwards' }); // ปุ่ม “เข้าสู่ระบบ” ค่อยๆ ปรากฏ
}
// ปุ่ม Back ของ Android (และท่าปัดกลับ): ปิดหน้าต่าง/เมนูที่เปิดอยู่ก่อน แทนที่จะออกจากหน้าเว็บ
(function () {
  let depth = 0, skip = 0, byBack = false;
  const overlays = () => [...document.querySelectorAll('.modal.show,.offcanvas.show')];
  const push = () => { if (skip > 0) return void setTimeout(push, 30); depth++; try { history.pushState({ ov: depth }, ''); } catch (e) {} };
  const pop = () => { if (depth <= 0) return; depth--; if (byBack) { byBack = false; return; } skip++; try { history.back(); } catch (e) { skip--; } };
  document.addEventListener('shown.bs.modal', push); document.addEventListener('shown.bs.offcanvas', push);
  document.addEventListener('hidden.bs.modal', pop); document.addEventListener('hidden.bs.offcanvas', pop);
  addEventListener('popstate', () => {
    if (skip > 0) { skip--; return; }
    const top = overlays().pop(); if (!top) return;
    byBack = true;
    const C = top.classList.contains('modal') ? bootstrap.Modal : bootstrap.Offcanvas, inst = C.getInstance(top);
    if (inst) inst.hide(); else byBack = false;
  });
})();
function loginClick() { if (me) doLogout(); else modal('loginModal').show(); }
$('passInput').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
$('foot').onclick = () => { if (isAdmin) openSettings('sFoot'); };

// --- จำดาว/ใช้ล่าสุด/หมวด แยกตามเครื่อง ---
// Apps Script แสดงหน้าเว็บใน iframe ซึ่งหลายเบราว์เซอร์ (Safari, LINE, โหมดส่วนตัว) บล็อกหรือล้าง localStorage
// จึงเก็บข้อมูลไว้ที่เซิร์ฟเวอร์ (ชีต DEVICES) ตามรหัสเครื่อง โดยเก็บรหัสเครื่องไว้ใน localStorage
// และสำรองไว้ที่ท้าย URL (#d=...) เผื่อ localStorage ใช้ไม่ได้
let device = '', saveT;
const newId = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); };
const urlHash = () => new Promise(ok => {
  const t = setTimeout(() => ok(''), 1500);
  try { google.script.url.getLocation(l => { clearTimeout(t); ok((l && l.hash) || ''); }); } catch (e) { clearTimeout(t); ok(''); }
});
async function initDevice() {
  let id = ls.get('device', '');
  if (!/^[a-f0-9]{24}$/.test(id)) {
    const m = /(?:^|&)d=([a-f0-9]{24})/.exec(await urlHash());
    id = m ? m[1] : newId();
  }
  device = id; ls.set('device', id);
  try { google.script.history.replace(null, null, 'd=' + id); } catch (e) {}
}
function savePrefs() {
  ls.set('pins', pins); ls.set('recent', recent); ls.set('cat', cat); // สำเนาในเครื่องไว้แสดงผลเร็ว
  clearTimeout(saveT);
  saveT = setTimeout(() => run('savePrefs', device, { pins, recent, cat }).catch(() => {}), 700);
}
function applyPrefs(p) {
  if (p && Array.isArray(p.pins)) { pins = p.pins; recent = p.recent || []; cat = p.cat || ''; }
}

(async () => {
  await initDevice();
  try {
    let sv = ss.get('sess'); if (sv && (!sv.token || !ADMIN_PAGE)) { ss.del('sess'); sv = null; } // หน้าปกติไม่มีปุ่มออกจากระบบ จึงไม่กู้เซสชันเก่า
    const tok = sv ? sv.token : '';
    let d, p, st = null, viewLogged = false;
    try { // คำขอเดียว: ข้อมูล + ค่าที่จำ + บันทึกการเข้าชม (ถ้าเซิร์ฟเวอร์ยังเป็นเวอร์ชันเก่าไม่มี startup จะถอยไปเรียกแบบเดิม 3 ครั้ง)
      const r = await run('startup', tok, device, !ADMIN_PAGE);
      if (!r || !r.data) throw new Error('startup');
      d = r.data; p = r.prefs || {}; viewLogged = true;
    } catch (e0) {
      [d, p] = await Promise.all([run('getData', tok), run('getPrefs', device).catch(() => ({}))]);
    }
    if (d && d.error) throw new Error(d.error);
    if (sv && sv.admin && d.session) st = await run('getStats', sv.token).catch(() => null);
    window.__viewLogged = viewLogged;
    applyPrefs(p);
    if (sv && d.session) enterSession(sv, st, d); // โทเคนยังใช้ได้: กลับเข้าสู่ระบบเดิมโดยไม่ต้องกรอกรหัสซ้ำ
    else { if (sv) ss.del('sess'); setData(d); }
  } catch (e) { $('grid').innerHTML = `<div class="empty">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</div>`; }
  $('loader').remove();
  if (ADMIN_PAGE) { document.title = 'Resource Portal · ผู้ดูแล'; setTimeout(() => { if (!me) modal('loginModal').show(); }, 900); } // หน้าผู้ดูแล: เปิดช่องล็อกอินให้เลย
  else if (!window.__viewLogged) run('logClick', '_view', '', '').catch(() => {});
})();
