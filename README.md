# Resource Portal

ศูนย์รวมลิงก์ของแผนก ใช้ Google Sheet เป็นฐานข้อมูล และ Google Apps Script เป็นฝั่งเซิร์ฟเวอร์

หน้าเว็บเปิดใช้ได้ 2 แบบ (ใช้โค้ดชุดเดียวกัน):
1. **Apps Script เสิร์ฟเอง** — ลิงก์ `…/exec` ของ Web App
2. **GitHub Pages** — `https://<ชื่อผู้ใช้>.github.io/<repo>/` (โฟลเดอร์ `docs/`) เรียก Apps Script เป็น JSON API

```
GitHub Pages (docs/)  ──fetch POST/GET──▶  Apps Script Web App (Code.gs)  ──▶  Google Sheet
```

| ไฟล์ | หน้าที่ |
|---|---|
| `Code.gs` | ฝั่งเซิร์ฟเวอร์: ล็อกอิน ข้อมูลลิงก์ ผู้ใช้/สิทธิ์ สถิติ โน้ตลับ (เข้ารหัส) + JSON API (`doPost`, `doGet?boot=1`) |
| `Setup.gs` | เมนู Portal ในชีต: สร้างชีตเริ่มต้น ติดตั้ง trigger เข้ารหัสรหัสผ่าน |
| `Index.html` | หน้าเว็บต้นฉบับ (ไฟล์เดียว ใช้ทั้ง 2 แบบ) |
| `build-pages.js` | สร้าง `docs/` จาก `Index.html` (ได้ `index.html` + `app.js` สำหรับผู้ใช้ทั่วไป และ `admin.html` + `app.admin.js` สำหรับผู้ดูแล) |
| `tests/core.test.js` | ชุดทดสอบตรรกะหลักของ `Code.gs` ด้วยชีตจำลอง รันด้วย `node tests/core.test.js` (ไม่ต้องติดตั้งอะไร และไม่ถูกส่งขึ้น Apps Script) |
| `docs/` | หน้าเว็บสำหรับ GitHub Pages (สร้างอัตโนมัติ ยกเว้น `config.js` ที่ต้องแก้เอง) |
| `appsscript.json` | manifest ของ Apps Script (Web App: Execute as Me / Anyone) |

## หน้าผู้ดูแล (v3.7)

หน้าปกติสำหรับพนักงาน **ไม่มีโค้ดส่วนผู้ดูแลเลย** (ฟอร์มแก้ไข ตั้งค่า โน้ตลับ จัดการผู้ใช้ ฯลฯ) ผู้ดูแลเข้าที่:

- Apps Script: ต่อท้ายลิงก์ `/exec` ด้วย `?page=admin` (เช่น `…/exec?page=admin`)
- GitHub Pages: `…/portal/admin.html` (เปิด `…/portal/?page=admin` จะถูกพาไปที่ `admin.html` ให้เอง)

ถ้าบัญชีผู้ดูแลล็อกอินที่หน้าปกติ ระบบจะปฏิเสธและบอกให้ไปที่หน้าผู้ดูแล ผู้ใช้ทั่วไปล็อกอินได้ทั้งสองหน้า
การแยกหน้าเป็นการลดโค้ดที่เปิดเผยเท่านั้น สิทธิ์จริงยังถูกตรวจที่เซิร์ฟเวอร์ทุกคำสั่งเหมือนเดิม
ใน `Index.html` ส่วนของผู้ดูแลถูกครอบด้วย `<!--@admin-->…<!--@/admin-->` (HTML) และ `/*@admin*/…/*@/admin*/` (สคริปต์) เมื่อเพิ่มโค้ดส่วนผู้ดูแลใหม่ให้ใส่ไว้ในบล็อกเหล่านี้

## ตั้งค่าครั้งแรก

### 1) ฝั่ง Apps Script
1. เปิด Google Sheet → Extensions → Apps Script แล้วนำ `Code.gs`, `Setup.gs`, `Index.html` ไปวาง (หรือใช้ `clasp` ตามหัวข้อด้านล่าง)
2. เมนู **Portal → ตั้งค่าชีตเริ่มต้น** (จะสร้างผู้ดูแล `admin` พร้อมรหัสผ่านสุ่ม แสดงครั้งเดียว) → **อนุญาตสิทธิ์** → **ติดตั้งงานอัตโนมัติ**
3. Deploy → New deployment → Web app → Execute as: **Me** · Who has access: **Anyone** แล้วคัดลอก URL ที่ลงท้ายด้วย `/exec`
4. ทุกครั้งที่แก้ `Code.gs`: Deploy → Manage deployments → New version

### 2) ฝั่ง GitHub Pages
1. แก้ `docs/config.js` ใส่ URL `/exec` จากขั้นตอนข้างบน
2. GitHub → Settings → Pages → Source: **Deploy from a branch** · Branch: `main` · Folder: `/docs`
3. รอ 1–2 นาที แล้วเปิด `https://<ชื่อผู้ใช้>.github.io/<repo>/`

ถ้าแก้ `Index.html` ให้รัน `node build-pages.js` แล้ว commit โฟลเดอร์ `docs/` ใหม่ (ไม่เขียนทับ `config.js`)

## ลิงก์จริงขององค์กร (อย่า commit)

repo นี้เป็น public ลิงก์ระบบภายในจึงไม่อยู่ใน `Setup.gs` (มีเฉพาะ `EXAMPLE_LINKS`)
ถ้าต้องการให้ปุ่ม "ล้างและนำเข้าลิงก์ใหม่" ใช้ลิงก์จริง ให้เพิ่มไฟล์ `PrivateLinks.gs` (ประกาศ `const PRIVATE_LINKS = [...]` รูปแบบเดียวกับ `EXAMPLE_LINKS`) เข้าโปรเจกต์ Apps Script
ไฟล์นี้อยู่ใน `.gitignore` จึงไม่ถูกส่งขึ้น GitHub (แต่ `clasp push` ยังส่งขึ้น Apps Script ให้)
ลิงก์ที่ใช้งานอยู่จริงอยู่ในชีต `DATA` อยู่แล้ว ไม่ได้ขึ้นกับไฟล์นี้

## ความปลอดภัย

- รหัสผ่านผู้ดูแลและผู้ใช้เก็บเป็นแฮช (SHA-256 + salt) ในชีต · `NOTE_KEY` (กุญแจเข้ารหัสโน้ตลับ) อยู่ใน Script Properties ไม่อยู่ในโค้ด **ห้ามลบและควรสำรองไว้**
- `doPost` เรียกได้เฉพาะฟังก์ชันใน `apiMap_()` และแต่ละฟังก์ชันตรวจโทเคนล็อกอินเหมือนเดิม ฟังก์ชันตั้งค่าอย่าง `setup` / `installTriggers` เรียกผ่าน API ไม่ได้
- Web App ตั้งเป็น "Anyone" เพราะผู้ใช้ล็อกอินกับระบบของพอร์ทัลเอง ไม่ได้ล็อกอินด้วยบัญชี Google
- อย่าใส่รหัสผ่านหรือโทเคนลงในไฟล์ใน repo

## ซิงก์โค้ดกับ Apps Script ด้วย clasp (ไม่บังคับ)

```bash
npm install -g @google/clasp
clasp login
clasp clone <SCRIPT_ID>      # SCRIPT_ID ดูได้ที่ Apps Script → Project Settings
clasp push                   # ส่งโค้ดในเครื่องขึ้น Apps Script (ส่งเฉพาะไฟล์ที่ระบุใน .claspignore)
clasp pull                   # ดึงโค้ดจาก Apps Script ลงเครื่อง
```

## ข้อจำกัดของแบบ GitHub Pages

- Apps Script ตอบช้าตอนเริ่มเย็น (ประมาณ 1–3 วินาที) และมีโควตารายวัน เหมาะกับงานขนาดเล็กถึงกลาง
- ค่าที่ "จำแยกเครื่อง" (ดาว/ใช้ล่าสุด) ผูกกับรหัสเครื่องใน `localStorage` ของโดเมนที่เปิด ถ้าเปลี่ยนจากลิงก์ Apps Script ไปใช้ลิงก์ GitHub Pages ค่าเหล่านี้จะเริ่มใหม่
