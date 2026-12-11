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
const ADMIN_PAGE = true; // หน้าผู้ดูแล (?page=admin) เท่านั้นที่มีโค้ดส่วนผู้ดูแล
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
// --- ฟอร์มเพิ่ม/แก้ไขลิงก์ ---
const PRESET_CATS = ['ช่องทางติดต่อหลัก', 'ระบบงาน HR', 'บัญชีและการเงิน', 'คู่มือปฏิบัติงาน (SOP)', 'แจ้งซ่อม (IT / อาคารสถานที่)'];
const EMOJIS = ['📄', '📊', '📈', '🔧', '💧', '🚗', '🚖', '🛢️', '🎨', '📥', '🎫', '🔋', '⚠️', '📞', '👥', '💰', '🏢', '🧯'];
$('icoPick').innerHTML = EMOJIS.map(e => `<button type="button" class="ib" data-e="${e}">${e}</button>`).join('');
$('icoPick').addEventListener('click', e => { const b = e.target.closest('.ib'); if (b) $('fIcon').value = b.dataset.e; });
// สีกรอบของปุ่มลิงก์ (ว่าง = ใช้สีตามหมวดหมู่)
const COLORS = ['#9be3c0', '#8ec5ff', '#ffd479', '#ffa8b8', '#c9b6ff', '#ffb98a', '#f87171', '#4ade80', '#ffffff'];
function paintColor(v) {
  v = isHex(v) ? v.toLowerCase() : '';
  $('f').color.value = v;
  const custom = v && !COLORS.includes(v);
  $('colPick').innerHTML = `<button type="button" class="cp ${v ? '' : 'on'}" data-v="">ตามหมวดหมู่</button>`
    + COLORS.map(c => `<button type="button" class="sw ${v === c ? 'on' : ''}" data-v="${c}" style="background:${c}" title="${c}" aria-label="${c}"></button>`).join('')
    + `<label class="sw sw-pick ${custom ? 'on' : ''}" title="เลือกสีเอง" style="background:${custom ? v : 'conic-gradient(#f87171,#ffd479,#4ade80,#8ec5ff,#c9b6ff,#f87171)'}"><input type="color" value="${v || '#9be3c0'}" data-pick></label>`;
}
$('colPick').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) paintColor(b.dataset.v); });
$('colPick').addEventListener('change', e => { if (e.target.matches('[data-pick]')) paintColor(e.target.value); });

function drawCatPick(sel) {
  const opts = [...new Set([...cats.filter(c => c !== 'ทั่วไป'), ...PRESET_CATS])];
  const custom = !!sel && !opts.includes(sel);
  $('catPick').innerHTML = opts.map(c => `<button type="button" class="cp ${c === sel ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')
    + `<button type="button" class="cp ${custom ? 'on' : ''}" data-c="__other">+ อื่นๆ (ระบุเอง)</button>`;
  $('catOther').style.display = custom ? '' : 'none';
  $('catOther').value = custom ? sel : '';
  $('f').category.value = sel || '';
}
$('catPick').addEventListener('click', e => {
  const b = e.target.closest('.cp'); if (!b) return;
  const other = b.dataset.c === '__other';
  document.querySelectorAll('#catPick .cp').forEach(x => x.classList.toggle('on', x === b));
  $('catOther').style.display = other ? '' : 'none';
  if (other) $('catOther').focus();
  $('f').category.value = other ? $('catOther').value.trim() : b.dataset.c;
});
$('catOther').addEventListener('input', e => { $('f').category.value = e.target.value.trim(); });

// สิทธิ์การมองเห็น: ว่าง = ทุกคน | login = ผู้ล็อกอินทุกคน | private = เฉพาะผู้ที่ถูกกำหนดสิทธิ์รายคน | ชื่อกลุ่ม (เลือกได้หลายกลุ่ม)
let accSel = [];
const hasAcc = g => accSel.some(x => x.toLowerCase() === g.toLowerCase());
function drawAccPick(val) { accSel = String(val || '').split(',').map(x => x.trim()).filter(Boolean); paintAcc(); }
function paintAcc() {
  const used = items.flatMap(i => String(i.access || '').split(',').map(x => x.trim())).filter(g => g && !['login', 'private'].includes(g.toLowerCase()));
  const opts = [...new Set([...allGroups, ...used])];
  const b = (g, label, on) => `<button type="button" class="cp ${on ? 'on' : ''}" data-g="${esc(g)}">${esc(label)}</button>`;
  $('accPick').innerHTML = b('', 'ทุกคน (ไม่ต้องล็อกอิน)', !accSel.length) + b('login', 'ผู้ล็อกอินทุกคน', hasAcc('login')) + b('private', 'เฉพาะผู้ได้รับสิทธิ์รายคน', hasAcc('private')) + opts.map(g => b(g, g, hasAcc(g))).join('');
  $('f').access.value = accSel.join(',');
}
$('accPick').addEventListener('click', e => {
  const b = e.target.closest('.cp'); if (!b) return;
  const g = b.dataset.g;
  if (!g) accSel = [];
  else if (g === 'login' || g === 'private') accSel = hasAcc(g) ? [] : [g];
  else { const on = hasAcc(g); accSel = accSel.filter(x => !['login', 'private'].includes(x.toLowerCase()) && x.toLowerCase() !== g.toLowerCase()); if (!on) accSel.push(g); }
  paintAcc();
});

function openForm(it) {
  const f = $('f'); f.reset(); f.id.value = it && it.id ? it.id : '';
  if (it) ['title', 'link', 'category', 'status', 'tag', 'start', 'end', 'icon'].forEach(n => f[n].value = it[n] || '');
  if (it) f.desc.value = it.description || it.desc || '';
  drawCatPick(it ? (it.category || '') : '');
  drawAccPick(it ? it.access : '');
  paintColor(it ? it.color : '');
  $('formTitle').textContent = it ? (it.id ? 'แก้ไขลิงก์' : 'ทำสำเนาลิงก์') : 'เพิ่มลิงก์';
  modal('formModal').show();
}
$('f').onsubmit = async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target)), id = d.id; delete d.id;
  modal('formModal').hide();
  await act(id ? 'updateData' : 'saveData', ...(id ? [id, d] : [d]));
};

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
// เมนูผู้ดูแล (Drawer): ปิด Drawer ให้เสร็จก่อน แล้วค่อยเปิดหน้าต่าง/แผงที่เลือก (กัน modal ซ้อนกับ Drawer)
const ADM_GO = { form: () => openForm(), users: () => openTool('users'), cats: () => openTool('cats'), trash: () => openTool('trash'),
  stats: () => openTool('stats'), audit: () => openTool('audit'), look: () => openLook(), settings: () => openSettings() };
$('adminDrawer').addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (!b || !ADM_GO[b.dataset.go]) return;
  const el = $('adminDrawer'), go = ADM_GO[b.dataset.go];
  el.addEventListener('hidden.bs.offcanvas', () => go(), { once: true });
  bootstrap.Offcanvas.getOrCreateInstance(el).hide();
});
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

// --- ตั้งค่าข้อความ / ประกาศ / ป้ายใหม่ ---
let qrObj = null;
async function openSettings(focusId) {
  $('busy').style.display = 'flex';
  try {
    const r = await run('getSettings', T);
    if (r.error) throw new Error(r.error);
    cfg = r.pub; const s = r.raw;
    $('sBan').value = s.banner; $('sBanLv').value = s.bannerLevel; $('sBanTo').value = s.bannerUntil;
    $('sTitle').value = s.title; $('sSub').value = s.sub; $('sFoot').value = s.footer; $('sNew').value = s.newDays;
    $('sPw1').value = $('sPw2').value = '';
    const url = r.appUrl || ''; $('qrUrl').textContent = url || 'ไม่พบลิงก์ของเว็บแอป (ต้อง Deploy เป็น Web App ก่อน)';
    $('qr').innerHTML = ''; qrObj = null;
    if (url && typeof QRCode !== 'undefined') qrObj = new QRCode($('qr'), { text: url, width: 160, height: 160, correctLevel: QRCode.CorrectLevel.M });
    $('qr').style.display = qrObj ? '' : 'none';
    modal('setModal').show();
    if (focusId) setTimeout(() => $(focusId).focus(), 350);
  } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  $('busy').style.display = 'none';
}
$('qrCopy').onclick = async () => {
  const u = $('qrUrl').textContent; if (!/^https?:/.test(u)) return;
  try { await navigator.clipboard.writeText(u); $('qrCopy').textContent = 'คัดลอกแล้ว ✓'; }
  catch (e) { prompt('คัดลอกลิงก์นี้', u); }
  setTimeout(() => { $('qrCopy').textContent = 'คัดลอกลิงก์'; }, 1500);
};
$('qrDl').onclick = () => {
  const cv = $('qr').querySelector('canvas'); if (!cv) return alert('ยังไม่มี QR Code');
  const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = 'portal-qr.png'; a.click();
  alert('ถ้าไฟล์ไม่ถูกดาวน์โหลด ให้กดค้างที่ภาพ QR แล้วเลือกบันทึกรูปภาพ');
};
$('sSave').onclick = async () => {
  const b = $('sSave'); b.classList.add('btn-loading');
  try {
    const r = await run('saveSettings', { title: $('sTitle').value, sub: $('sSub').value, footer: $('sFoot').value, newDays: $('sNew').value,
      banner: $('sBan').value, bannerLevel: $('sBanLv').value, bannerUntil: $('sBanTo').value }, T);
    if (r.error) throw new Error(r.error);
    cfg = r.settings; applyCfg(cfg); modal('setModal').hide();
    setData(await run('getData', T)); // ใช้จำนวนวันของป้ายใหม่กับรายการทันที
  } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  b.classList.remove('btn-loading');
};
$('sPwGo').onclick = async () => {
  const a = $('sPw1').value, c = $('sPw2').value, b = $('sPwGo');
  if (a.length < 6) return alert('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
  if (a !== c) return alert('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
  b.disabled = true;
  try {
    const r = await run('changePassword', a, T);
    if (r.error) throw new Error(r.error);
    $('sPw1').value = $('sPw2').value = ''; alert('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
  } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  b.disabled = false;
};

// --- ปรับแต่งหน้าตา: แผงไม่มีฉากหลังมืด หน้าเว็บจริงด้านหลังเปลี่ยนตามทันที ---
const LOOK_DEF = { blur: 12, overlay: 50, cardBlur: 6, cardColor: '#000000', cardAlpha: 20 };
const CARD_COLORS = ['#000000', '#0b1f17', '#1e293b', '#ffffff', '#9be3c0', '#8ec5ff', '#ffd479', '#ffa8b8', '#c9b6ff'];
let lkColor = LOOK_DEF.cardColor;
const lkPanel = () => bootstrap.Offcanvas.getOrCreateInstance($('lookPanel'));
function paintLkColor(v) {
  lkColor = isHex(v) ? v.toLowerCase() : LOOK_DEF.cardColor;
  const custom = !CARD_COLORS.includes(lkColor);
  $('lkColors').innerHTML = CARD_COLORS.map(c => `<button type="button" class="sw ${lkColor === c ? 'on' : ''}" data-v="${c}" style="background:${c}" title="${c}" aria-label="${c}"></button>`).join('')
    + `<label class="sw sw-pick ${custom ? 'on' : ''}" title="เลือกสีเอง" style="background:${custom ? lkColor : 'conic-gradient(#f87171,#ffd479,#4ade80,#8ec5ff,#c9b6ff,#f87171)'}"><input type="color" value="${lkColor}" data-pick></label>`;
}
function lkPreview() { // ใช้ค่าในแผงกับหน้าเว็บจริงทันที
  const v = id => $(id).value;
  $('lkBlurV').textContent = v('lkBlur'); $('lkOvV').textContent = v('lkOv'); $('lkCBlurV').textContent = v('lkCBlur'); $('lkCAlphaV').textContent = v('lkCAlpha');
  rootStyle.setProperty('--blur-val', v('lkBlur') + 'px');
  rootStyle.setProperty('--ov', v('lkOv') / 100);
  rootStyle.setProperty('--card-blur', v('lkCBlur') + 'px');
  rootStyle.setProperty('--card-bg', cardBgOf(lkColor, v('lkCAlpha')));
  rootStyle.setProperty('--dynamic-bg-url', bgCssOf(v('lkImg')));
}
['lkBlur', 'lkOv', 'lkCBlur', 'lkCAlpha'].forEach(id => $(id).addEventListener('input', lkPreview));
$('lkImg').addEventListener('change', lkPreview);
$('lkColors').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { paintLkColor(b.dataset.v); lkPreview(); } });
$('lkColors').addEventListener('change', e => { if (e.target.matches('[data-pick]')) { paintLkColor(e.target.value); lkPreview(); } });
$('lookPanel').addEventListener('hidden.bs.offcanvas', () => applyCfg(cfg)); // ปิดโดยไม่บันทึก = ย้อนกลับ
$('lkClr').onclick = () => { $('lkImg').value = ''; $('lkImgMsg').textContent = 'ใช้พื้นหลังไล่สี (กด “บันทึก” เพื่อยืนยัน)'; lkPreview(); };
$('lkReset').onclick = () => {
  $('lkBlur').value = LOOK_DEF.blur; $('lkOv').value = LOOK_DEF.overlay; $('lkCBlur').value = LOOK_DEF.cardBlur; $('lkCAlpha').value = LOOK_DEF.cardAlpha;
  paintLkColor(LOOK_DEF.cardColor); lkPreview();
};
async function openLook() {
  const m = bootstrap.Modal.getInstance($('setModal')); if (m) m.hide();
  $('busy').style.display = 'flex';
  try {
    const r = await run('getSettings', T);
    if (r.error) throw new Error(r.error);
    cfg = r.pub; const s = r.raw;
    $('lkImg').value = s.image; $('lkBlur').value = s.blur; $('lkOv').value = s.overlay;
    $('lkCBlur').value = s.cardBlur; $('lkCAlpha').value = s.cardAlpha; $('lkImgMsg').textContent = '';
    paintLkColor(s.cardColor); lkPreview();
    lkPanel().show();
  } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  $('busy').style.display = 'none';
}
$('lkSave').onclick = async () => {
  const b = $('lkSave'); b.classList.add('btn-loading');
  try {
    const r = await run('saveSettings', { image: $('lkImg').value, blur: $('lkBlur').value, overlay: $('lkOv').value,
      cardBlur: $('lkCBlur').value, cardColor: lkColor, cardAlpha: $('lkCAlpha').value }, T);
    if (r.error) throw new Error(r.error);
    cfg = r.settings; applyCfg(cfg); lkPanel().hide();
  } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  b.classList.remove('btn-loading');
};

function shrink(file, max) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('อ่านไฟล์ภาพนี้ไม่ได้ (ลองใช้ JPG / PNG)')); };
    img.src = url;
  });
}
$('lkUp').onclick = () => $('lkFile').click();
$('lkFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const msg = $('lkImgMsg'), btn = $('lkUp');
  msg.textContent = 'กำลังย่อและอัปโหลดภาพ…'; btn.disabled = true;
  try {
    const r = await run('uploadBackground', await shrink(f, 1920), T);
    if (r.error) throw new Error(r.error);
    $('lkImg').value = r.id; lkPreview();
    msg.textContent = r.shared === 'anyone' ? 'อัปโหลดแล้ว กด “บันทึก” เพื่อใช้ภาพนี้'
      : r.shared === 'domain' ? 'อัปโหลดแล้ว (แชร์ได้เฉพาะบัญชีในองค์กร) กด “บันทึก” เพื่อใช้ภาพนี้'
      : 'อัปโหลดแล้ว แต่ตั้งการแชร์ไม่สำเร็จ ผู้ใช้อื่นอาจไม่เห็นภาพ ให้ตั้งไฟล์ใน Drive เป็น “ทุกคนที่มีลิงก์” ด้วยตนเอง';
  } catch (err) { msg.textContent = 'อัปโหลดไม่สำเร็จ: ' + err.message; }
  btn.disabled = false;
};

// --- โน้ตลับ: เข้ารหัสฝั่งเซิร์ฟเวอร์ ดึงมาแสดงเฉพาะตอนผู้ดูแลกดเปิด และล้างออกจากหน้าเมื่อปิด ---
let noteId = '', noteReady = false;
function noteMask(on) {
  $('noteText').classList.toggle('hid', on);
  $('noteShow').innerHTML = `<i class="fas fa-eye${on ? '' : '-slash'}"></i>`;
}
function noteCount() { $('noteN').textContent = Array.from($('noteText').value).length; }
async function openNote(it) {
  if (!it) return;
  $('busy').style.display = 'flex'; noteReady = false;
  try {
    const r = await run('getNote', it.id, T);
    if (r.error) throw new Error(r.error);
    noteId = it.id;
    $('noteFor').textContent = (it.icon ? it.icon + ' ' : '') + it.title;
    $('noteText').value = r.note || '';
    $('noteMeta').textContent = r.note ? 'แก้ไขล่าสุด ' + (r.updated || '-') : 'ยังไม่มีโน้ต';
    noteMask(!!r.note); noteCount(); noteReady = true;
    modal('noteModal').show();
  } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  $('busy').style.display = 'none';
}
$('noteText').addEventListener('input', noteCount);
$('noteText').addEventListener('focus', () => noteMask(false)); // แตะที่ช่อง = แสดงข้อความเพื่อแก้ไข
$('noteShow').onclick = () => noteMask(!$('noteText').classList.contains('hid'));
function noteFull(on) { // อ่านโน้ตแบบเต็มจอ / กลับเป็นหน้าต่างเล็ก
  $('noteDlg').classList.toggle('modal-fullscreen', on);
  $('noteFull').innerHTML = `<i class="fas fa-${on ? 'compress' : 'expand'}"></i>`;
  $('noteFull').title = on ? 'ย่อหน้าต่าง' : 'อ่านแบบเต็มจอ';
}
$('noteFull').onclick = () => noteFull(!$('noteDlg').classList.contains('modal-fullscreen'));
$('noteCopy').onclick = async () => {
  const v = $('noteText').value; if (!v) return;
  try { await navigator.clipboard.writeText(v); $('noteCopy').innerHTML = '<i class="fas fa-check"></i>'; }
  catch (e) { prompt('คัดลอกข้อความนี้', v); }
  setTimeout(() => { $('noteCopy').innerHTML = '<i class="fas fa-copy"></i>'; }, 1500);
};
$('noteSave').onclick = async () => {
  if (!noteReady) return;
  const b = $('noteSave'); b.classList.add('btn-loading');
  try {
    const r = await run('saveNote', noteId, $('noteText').value, T);
    if (r.error) throw new Error(r.error);
    const it = items.find(i => i.id === noteId); if (it) it.hasNote = r.has ? '1' : '';
    render(); modal('noteModal').hide();
  } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
  b.classList.remove('btn-loading');
};
$('noteModal').addEventListener('hidden.bs.modal', () => { // ไม่ทิ้งข้อความที่ถอดรหัสแล้วค้างในหน้าเว็บ
  $('noteText').value = ''; noteId = ''; noteReady = false; noteMask(false); noteCount(); noteFull(false);
});

// --- เครื่องมือผู้ดูแล: ผู้ใช้ / สถิติ / หมวดหมู่ / ถังขยะ / ประวัติ ---
const spin = '<div class="text-center py-4"><div class="spinner-border"></div></div>';
const genPw = () => { const cs = 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint8Array(10); crypto.getRandomValues(a); return [...a].map(x => cs[x % cs.length]).join(''); };
const userForm = `
  <div class="row g-2 mb-2">
    <div class="col-6"><input id="uUser" class="form-control" placeholder="ชื่อผู้ใช้ (a-z 0-9 . _ - @)" autocomplete="off"></div>
    <div class="col-6"><input id="uName" class="form-control" placeholder="ชื่อที่แสดง" autocomplete="off"></div>
  </div>
  <input id="uGroups" class="form-control mb-1" placeholder="กลุ่ม คั่นด้วย , เช่น HR,IT" autocomplete="off">
  <div id="uChips" class="d-flex flex-wrap gap-1 mb-2"></div>
  <div class="set-sec mt-2">สิทธิ์เปิดลิงก์รายคน <span class="fw-normal">— ผู้ใช้คนนี้จะเห็นลิงก์ที่ติ๊กไว้ แม้ลิงก์นั้นจำกัดสิทธิ์ให้กลุ่มอื่นหรือ “เฉพาะผู้ได้รับสิทธิ์รายคน”</span></div>
  <div class="d-flex gap-2 align-items-center mb-1">
    <input id="uLinkQ" class="form-control form-control-sm" placeholder="ค้นหาลิงก์…" autocomplete="off">
    <span class="small text-muted text-nowrap" id="uLinkN">0 ลิงก์</span>
  </div>
  <div class="d-flex flex-wrap gap-2 align-items-center small mb-1">
    <button type="button" class="btn btn-outline-secondary btn-sm py-0" data-a="ulall">เลือกที่แสดงทั้งหมด</button>
    <button type="button" class="btn btn-outline-secondary btn-sm py-0" data-a="ulnone">ล้างที่เลือก</button>
    <label class="m-0 ms-auto"><input type="checkbox" data-a="ulonly" class="me-1">เฉพาะลิงก์ที่จำกัดสิทธิ์</label>
  </div>
  <div id="uLinks" class="ulinks"></div>
  <div class="input-group mb-2"><input id="uPw" type="text" class="form-control" placeholder="รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)" autocomplete="off"><button class="btn btn-outline-secondary" type="button" data-a="gen">สุ่มรหัส</button></div>
  <div class="d-flex gap-2"><button type="button" id="uSave" class="btn btn-primary rounded-pill px-4" data-a="save">เพิ่มผู้ใช้</button><button type="button" id="uCancel" class="btn btn-outline-secondary rounded-pill px-3" data-a="cancel" style="display:none">ยกเลิก</button></div>
  <div id="uMsg" class="small mt-2"></div><div id="uList" class="mt-3"></div>`;
let uList = [], uEdit = '', uSel = new Set(), uLinkOnly = false;
function paintULinks() { // รายการลิงก์ให้ติ๊กสิทธิ์รายคน
  const box = $('uLinks'); if (!box) return;
  const k = ($('uLinkQ').value || '').trim().toLowerCase(), g = {};
  items.filter(i => (!uLinkOnly || i.access) && (!k || `${i.title} ${i.category || ''}`.toLowerCase().includes(k)))
    .forEach(i => (g[i.category || 'ทั่วไป'] = g[i.category || 'ทั่วไป'] || []).push(i));
  box.innerHTML = Object.keys(g).map(c => `<div class="ul-c">${esc(c)}</div>` + g[c].map(i =>
    `<label class="ulk"><input type="checkbox" data-a="ulink" data-id="${esc(i.id)}" ${uSel.has(String(i.id)) ? 'checked' : ''}><span>${i.icon ? esc(i.icon) + ' ' : ''}${esc(i.title)}</span>${i.access ? `<small class="text-muted ms-auto text-nowrap"><i class="fas fa-lock"></i> ${esc(i.access)}</small>` : ''}</label>`).join('')).join('')
    || '<div class="small text-muted p-2">ไม่พบลิงก์</div>';
  $('uLinkN').textContent = uSel.size + ' ลิงก์';
}
$('toolBody').addEventListener('input', e => { if (e.target.id === 'uLinkQ') paintULinks(); });
function resetUserForm() {
  uEdit = ''; uSel = new Set(); $('uLinkQ').value = ''; paintULinks(); $('uUser').value = $('uName').value = $('uGroups').value = $('uPw').value = ''; $('uUser').disabled = false;
  $('uPw').placeholder = 'รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)'; $('uSave').textContent = 'เพิ่มผู้ใช้'; $('uCancel').style.display = 'none';
}
function paintUsers(r) {
  uList = r.users || uList; if (r.groups) allGroups = r.groups;
  $('uChips').innerHTML = allGroups.map(g => `<button type="button" class="cp" data-a="chip" data-g="${esc(g)}">${esc(g)}</button>`).join('');
  $('uList').innerHTML = uList.length ? uList.map(u => `<div class="urow ${u.active ? '' : 'off'}">
      <div class="flex-grow-1 min-w-0"><b>${esc(u.user)}</b> <span class="text-muted">${esc(u.name)}</span>
        <div class="small text-muted">${u.groups.length ? u.groups.map(esc).join(' · ') : 'ไม่มีกลุ่ม (เห็นเฉพาะลิงก์ “ผู้ล็อกอินทุกคน”)'}${u.links && u.links.length ? ` · สิทธิ์รายคน ${u.links.length} ลิงก์` : ''}</div></div>
      <div class="form-check form-switch m-0" title="เปิด/ระงับการใช้งาน"><input class="form-check-input" type="checkbox" data-a="uact" data-u="${esc(u.user)}" ${u.active ? 'checked' : ''}></div>
      <button class="ic-d" data-a="uedit" data-u="${esc(u.user)}" title="แก้ไข / ตั้งรหัสใหม่"><i class="fas fa-pen"></i></button>
      <button class="ic-d" data-a="udel" data-u="${esc(u.user)}" title="ลบ"><i class="fas fa-trash-can"></i></button></div>`).join('')
    : '<div class="text-muted small py-3">ยังไม่มีผู้ใช้ — เพิ่มผู้ใช้คนแรกด้านบน</div>';
}
async function userCall(fn, ...a) {
  const r = await run(fn, ...a, T);
  if (r.error) throw new Error(r.error);
  paintUsers(r); return r;
}

let trashItems = [];
const TOOLS = {
  users: { title: 'ผู้ใช้งานและสิทธิ์การเข้าถึง',
    async open() {
      const r = await run('listUsers', T); if (r.error) throw new Error(r.error);
      $('toolBody').innerHTML = userForm; uEdit = ''; uSel = new Set(); uLinkOnly = false; paintUsers(r); paintULinks();
    },
    async click(b, e) {
      const a = b.dataset.a, msg = $('uMsg');
      try {
        if (a === 'gen') $('uPw').value = genPw();
        else if (a === 'chip') {
          const g = b.dataset.g, cur = $('uGroups').value.split(',').map(x => x.trim()).filter(Boolean);
          $('uGroups').value = (cur.some(x => x.toLowerCase() === g.toLowerCase()) ? cur.filter(x => x.toLowerCase() !== g.toLowerCase()) : [...cur, g]).join(',');
        }
        else if (a === 'ulink') { b.checked ? uSel.add(b.dataset.id) : uSel.delete(b.dataset.id); $('uLinkN').textContent = uSel.size + ' ลิงก์'; }
        else if (a === 'ulonly') { uLinkOnly = b.checked; paintULinks(); }
        else if (a === 'ulall') { document.querySelectorAll('#uLinks [data-a="ulink"]').forEach(c => uSel.add(c.dataset.id)); paintULinks(); }
        else if (a === 'ulnone') { uSel.clear(); paintULinks(); }
        else if (a === 'cancel') { resetUserForm(); msg.textContent = ''; }
        else if (a === 'save') {
          const pw = $('uPw').value, user = $('uUser').value.trim(), editing = uEdit;
          b.disabled = true;
          try {
            await userCall('saveUser', { orig: uEdit, user, name: $('uName').value, groups: $('uGroups').value, password: pw, links: [...uSel] });
          } finally { b.disabled = false; }
          const shown = pw ? ` รหัสผ่าน: <b>${esc(pw)}</b> (ระบบเก็บแบบเข้ารหัส ดูย้อนหลังไม่ได้ — จดส่งให้ผู้ใช้ตอนนี้)` : '';
          resetUserForm();
          msg.className = 'small mt-2 text-success';
          msg.innerHTML = (editing ? 'บันทึกการแก้ไขผู้ใช้ ' : 'เพิ่มผู้ใช้ ') + '<b>' + esc(user || editing) + '</b> แล้ว' + shown;
        }
        else if (a === 'uedit') {
          const u = uList.find(x => x.user === b.dataset.u); if (!u) return;
          uEdit = u.user; $('uUser').value = u.user; $('uUser').disabled = true; $('uName').value = u.name; $('uGroups').value = u.groups.join(',');
          $('uPw').value = ''; $('uPw').placeholder = 'รหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)'; $('uSave').textContent = 'บันทึกการแก้ไข'; $('uCancel').style.display = '';
          uSel = new Set((u.links || []).map(String)); paintULinks();
          msg.textContent = ''; $('uName').focus();
        }
        else if (a === 'uact') { await userCall('setUserActive', b.dataset.u, b.checked); }
        else if (a === 'udel' && confirm('ลบผู้ใช้ ' + b.dataset.u + ' ?')) { await userCall('deleteUser', b.dataset.u); }
      } catch (err) {
        if (/Unauthorized/.test(err.message)) return forceLogout();
        msg.className = 'small mt-2 text-danger'; msg.textContent = err.message;
        if (a === 'uact') TOOLS.users.open();
      }
    } },
  stats: { title: 'สถิติการใช้งาน',
    async open() {
      const r = await run('getStats', T); if (r.error) throw new Error(r.error);
      stats = r; $('sv').textContent = r.views;
      const max = Math.max(1, ...r.days.map(d => d.v));
      $('toolBody').innerHTML = `
        <div class="kpi"><div><b>${r.views}</b><small>เข้าชมทั้งหมด</small></div><div><b>${r.today}</b><small>วันนี้</small></div><div><b>${r.week}</b><small>7 วันล่าสุด</small></div></div>
        <div class="set-sec">ยอดเข้าชมรายวัน (14 วัน)</div>
        <div class="bars">${r.days.map(d => `<div class="bar" title="${d.d}: ${d.v} ครั้ง"><i style="height:${Math.round(d.v / max * 70)}%"></i><small>${d.d.slice(8)}</small></div>`).join('')}</div>
        <div class="set-sec">ลิงก์ที่ถูกใช้มากที่สุด (30 วัน)</div>
        ${r.top.length ? r.top.map((x, i) => `<div class="urow"><span class="text-muted">${i + 1}</span><span class="flex-grow-1">${esc(x.title)}</span><b>${x.n}</b></div>`).join('') : '<div class="small text-muted mb-2">ยังไม่มีข้อมูล</div>'}
        <div class="set-sec mt-3">ไม่มีใครเปิดเลยใน 30 วัน (${r.unused.length}) — พิจารณายุบหรือซ่อน</div>
        ${r.unused.length ? r.unused.map(x => `<div class="urow small"><span class="flex-grow-1">${esc(x.title)}</span></div>`).join('') : '<div class="small text-muted mb-2">ทุกลิงก์มีคนใช้</div>'}
        <div class="mt-3"><button class="btn btn-outline-dark btn-sm rounded-pill px-3" data-a="check"><i class="fas fa-heart-pulse me-1"></i>ตรวจสถานะลิงก์ตอนนี้</button>
        <div class="small text-muted mt-1">ระบบตรวจให้อัตโนมัติทุกชั่วโมงเมื่อติดตั้งงานอัตโนมัติ (เมนู Portal ในชีต) การเปิดลิงก์โดยผู้ดูแลไม่นับในสถิติ</div></div>`;
    },
    async click(b) {
      if (b.dataset.a === 'check') { b.disabled = true; try { setData(await run('checkLinksNow', T)); } catch (e) { alert(e.message); } b.disabled = false; }
    } },
  cats: { title: 'จัดการหมวดหมู่',
    async open() { this.paint(); },
    paint() {
      const cnt = c => items.filter(i => (i.category || 'ทั่วไป') === c).length;
      $('toolBody').innerHTML = (cats.length ? cats.map((c, n) => `<div class="urow"><div class="flex-grow-1">${esc(c)} <small class="text-muted">${cnt(c)} ลิงก์</small></div>
        <button class="ic-d" data-a="cren" data-c="${esc(c)}" title="เปลี่ยนชื่อ"><i class="fas fa-pen"></i></button>
        <button class="ic-d" data-a="cup" data-c="${esc(c)}" title="เลื่อนขึ้น" ${n ? '' : 'disabled'}><i class="fas fa-arrow-up"></i></button>
        <button class="ic-d" data-a="cdown" data-c="${esc(c)}" title="เลื่อนลง" ${n < cats.length - 1 ? '' : 'disabled'}><i class="fas fa-arrow-down"></i></button></div>`).join('') : '<div class="text-muted">ยังไม่มีหมวดหมู่</div>')
        + '<div class="small text-muted mt-3">ลำดับหมวดหมู่ตามลำดับแถวในชีต DATA · เปลี่ยนชื่อเป็นชื่อที่มีอยู่แล้วจะรวมสองหมวดเข้าด้วยกัน</div>';
    },
    async click(b) {
      const a = b.dataset.a, c = b.dataset.c;
      if (a === 'cren') {
        const n = (prompt('ชื่อหมวดหมู่ใหม่', c) || '').trim();
        if (!n || n === c) return;
        if (cat === c) { cat = n; savePrefs(); }
        if (await act('renameCategory', c, n)) this.paint();
      } else if (a === 'cup' || a === 'cdown') { if (await act('moveCategory', c, a === 'cup' ? 'up' : 'down')) this.paint(); }
    } },
  trash: { title: 'ถังขยะ (เก็บ 30 วัน)',
    async open() { const r = await run('listTrash', T); if (r.error) throw new Error(r.error); this.paint(r.items); },
    paint(list) {
      trashItems = list || [];
      $('toolBody').innerHTML = trashItems.length ? trashItems.map(x => `<div class="urow"><div class="flex-grow-1"><b>${esc(x.title)}</b> <small class="text-muted">${esc(x.category)}</small>
        <div class="small text-muted">ลบเมื่อ ${esc(x.at)} โดย ${esc(x.by)}</div></div>
        <button class="btn btn-outline-success btn-sm rounded-pill" data-a="trest" data-id="${esc(x.id)}">กู้คืน</button>
        <button class="ic-d" data-a="tdel" data-id="${esc(x.id)}" title="ลบถาวร"><i class="fas fa-xmark"></i></button></div>`).join('')
        + '<div class="mt-3"><button class="btn btn-outline-danger btn-sm rounded-pill px-3" data-a="tempty">ล้างถังขยะทั้งหมด</button></div>'
        : '<div class="text-muted py-3">ถังขยะว่างเปล่า</div>';
    },
    async click(b) {
      const a = b.dataset.a;
      try {
        if (a === 'trest') { const r = await run('restoreData', b.dataset.id, T); if (r.error) throw new Error(r.error); const t = r.trash; delete r.note; setData(r); this.paint(t); }
        else if (a === 'tdel' && confirm('ลบถาวร? กู้คืนไม่ได้')) { const r = await run('purgeData', b.dataset.id, T); if (r.error) throw new Error(r.error); this.paint(r.trash); }
        else if (a === 'tempty' && confirm('ล้างถังขยะทั้งหมด? กู้คืนไม่ได้')) { const r = await run('emptyTrash', T); if (r.error) throw new Error(r.error); this.paint(r.trash); }
      } catch (e) { if (/Unauthorized/.test(e.message)) forceLogout(); else alert(e.message); }
    } },
  audit: { title: 'ประวัติการแก้ไข (150 รายการล่าสุด)',
    async open() {
      const r = await run('listAudit', T); if (r.error) throw new Error(r.error);
      $('toolBody').innerHTML = r.rows.length ? `<div style="max-height:60vh;overflow:auto"><table class="table table-sm small align-middle mb-0"><thead><tr><th>เวลา</th><th>ผู้ใช้</th><th>การกระทำ</th><th>รายการ</th></tr></thead><tbody>`
        + r.rows.map(x => `<tr><td class="text-nowrap">${esc(x.t)}</td><td>${esc(x.u)}</td><td>${esc(x.a)}</td><td>${esc(x.x)}${x.d ? ` <span class="text-muted">${esc(x.d)}</span>` : ''}</td></tr>`).join('') + '</tbody></table></div>'
        : '<div class="text-muted py-3">ยังไม่มีประวัติ</div>';
    } }
};
let tool = '';
async function openTool(n) {
  tool = n; $('toolTitle').textContent = TOOLS[n].title; $('toolBody').innerHTML = spin; modal('toolModal').show();
  try { await TOOLS[n].open(); }
  catch (e) { if (/Unauthorized/.test(e.message)) return forceLogout(); $('toolBody').innerHTML = `<div class="text-danger">${esc(e.message)}</div>`; }
}
$('toolBody').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || !TOOLS[tool] || !TOOLS[tool].click) return;
  TOOLS[tool].click(b, e);
});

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
