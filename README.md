# Resource Portal

ศูนย์รวมลิงก์ของแผนก ทำงานบน Google Apps Script (Web App) โดยใช้ Google Sheet เป็นฐานข้อมูล

| ไฟล์ | หน้าที่ |
|---|---|
| `Code.gs` | ฝั่งเซิร์ฟเวอร์: ล็อกอิน, ข้อมูลลิงก์, ผู้ใช้/สิทธิ์, สถิติ, โน้ตลับ (เข้ารหัส) |
| `Setup.gs` | เมนู Portal ในชีต: สร้างชีตเริ่มต้น, ติดตั้ง trigger, เข้ารหัสรหัสผ่าน |
| `Index.html` | หน้าเว็บ (ใช้ `google.script.run` เรียก `Code.gs`) |
| `appsscript.json` | ค่า manifest ของ Apps Script (Web App: Execute as Me / Anyone) |

## ข้อควรระวังก่อนเผยแพร่

- **ห้ามใส่ข้อมูลลับใน repo**: รหัสผ่านผู้ดูแลถูกสร้างตอนรัน `setup()` และเก็บเป็นแฮชในชีต `custom`; `NOTE_KEY` เก็บใน Script Properties; ทั้งสองไม่อยู่ในโค้ด
- `LINKS` ใน `Setup.gs` เป็นลิงก์ตัวอย่าง (`example.com`) เท่านั้น เพราะ repo นี้เป็น **public** ลิงก์จริงขององค์กรให้ใส่ในชีต `DATA` หรือผ่านหน้าเว็บ อย่าใส่กลับเข้า repo
- Apps Script เสิร์ฟหน้าเว็บจาก `script.google.com` เท่านั้น โค้ดนี้ **ไม่สามารถโฮสต์บน GitHub Pages ได้โดยตรง** (ดูหัวข้อด้านล่าง)

## ติดตั้งและซิงก์กับ Apps Script ด้วย clasp

```bash
npm install -g @google/clasp
clasp login
clasp clone <SCRIPT_ID>      # SCRIPT_ID ดูได้ที่ Apps Script → Project Settings
# หรือสร้างใหม่ผูกกับชีตเดิม:  clasp create --parentId <SHEET_ID> --type sheets --title "Resource Portal"

clasp push                   # ส่งโค้ดในเครื่องขึ้น Apps Script
clasp pull                   # ดึงโค้ดจาก Apps Script ลงเครื่อง
```

จากนั้นใน Apps Script: Deploy → Manage deployments → New version (ทุกครั้งที่ push โค้ดใหม่)

ขั้นตอนครั้งแรกในชีต: เมนู **Portal → ตั้งค่าชีตเริ่มต้น**, **อนุญาตสิทธิ์**, **ติดตั้งงานอัตโนมัติ**

## ถ้าต้องการให้หน้าเว็บอยู่บน GitHub Pages

ต้องแยกเป็น 2 ส่วน: `Index.html` (static) บน GitHub Pages และ `Code.gs` เป็น JSON API (`doGet`/`doPost`) แล้วเปลี่ยนทุกจุดที่เรียก `google.script.run` เป็น `fetch()` พร้อมแก้การส่งค่า `<?= ?>` เป็นการโหลดค่าตั้งค่าผ่าน API
