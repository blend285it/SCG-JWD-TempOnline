# Temperature Online — UI/UX and Application Design

เอกสารนี้อธิบายหน้าตา โครงสร้าง และพฤติกรรมที่มีอยู่จริงในโปรเจกต์ปัจจุบัน โดยอ้างอิงจาก React components, hooks, data modules และ Tailwind configuration ใน `src/` และ `tailwind.config.js` ไม่ใช่ static HTML mockup

## 1. ภาพรวม

Temperature Online เป็นเว็บ dashboard สำหรับติดตามอุณหภูมิห้องเย็นและข้อมูล cooling coil พัฒนาด้วย React 18, Vite 5 และ Tailwind CSS 3 มีหน้าเข้าสู่ระบบก่อนใช้งาน dashboard และอ่านข้อมูลจาก API โดยใช้ bearer token

หลักการออกแบบ:

- ใช้พื้นหลัง navy สำหรับกรอบแอปและส่วนควบคุม เพื่อให้สื่อถึงระบบ industrial/SCADA
- ใช้แผง monitoring สีขาวเป็นพื้นที่หลักของกราฟและข้อมูล sensor เพื่อให้อ่านค่าตัวเลขและสถานะได้ชัด
- แสดงข้อมูลตามห้องและสิทธิ์ของผู้ใช้ ไม่กำหนดว่าทุกบัญชีต้องเห็นห้องชุดเดียวกัน
- แสดง loading, ข้อผิดพลาด และสถานะการบันทึกในบริบทของการทำงาน แทนการแสดงข้อมูลสำเร็จเมื่อ API ล้มเหลว
- รองรับหน้าจอเล็กโดยจัด sidebar และแผง monitoring ซ้อนกัน และเปลี่ยนเป็น layout สองคอลัมน์บนจอขนาดใหญ่

## 2. โครงหน้าจอ

### หน้าเข้าสู่ระบบ

`LoginScreen` เป็นหน้าแรกเมื่อไม่มี token ที่ใช้งานได้ ประกอบด้วยโลโก้ SCG JWD, ชื่อระบบ, ช่อง username/password, ปุ่มแสดงหรือซ่อนรหัสผ่าน, ปุ่มเข้าสู่ระบบ และพื้นที่แจ้งข้อผิดพลาดหรือข้อความสถานะ

### Dashboard

เมื่อเข้าสู่ระบบแล้ว `App` จัดวางหน้าเป็น header, sidebar และ monitoring panel:

```text
+------------------------------------------------------------------------+
| Header: โลโก้ / ชื่อระบบ / นาฬิกา / Home / Users / เมนูผู้ดูแล / ...  |
+-----------------------------+------------------------------------------+
| Sidebar                     | Monitoring panel                         |
| - ผู้ใช้และห้องที่เข้าถึงได้ | - ชื่อห้องและสถานะข้อมูล                |
| - จัดกลุ่ม Cold rooms ตาม setpoint_group | - กราฟอุณหภูมิและ setpoint    |
| - ช่วงเวลาและตัวกรอง         | - สถิติอุณหภูมิและ setpoint             |
| - Refresh / Export            | - รายการ cooling coil                    |
+-----------------------------+------------------------------------------+
```

- **Header** — โลโก้และชื่อระบบ, นาฬิกา, ปุ่ม Home, Users และ Logout; Setpoint, Defrost settings และ System logs แสดงเฉพาะผู้ที่มี JWT claim `level: "Administrator"`
- **Sidebar** — ชื่อผู้ใช้, สถานะ Online, Cold rooms แยกเป็น card ตาม `setpoint_group` เรียง Group 1–10, preset ช่วงเวลา, วันเวลาเริ่ม/สิ้นสุด, ตัวเลือก Now, Refresh, Export และ Export all; บน desktop Cold rooms มีพื้นที่ scroll แยกจาก Selected data
- **Monitoring panel** — ห้องที่เลือก, จำนวน sensor, เวลาที่ sync, กราฟ, สถิติอุณหภูมิ, เมนูตัวเลือกกราฟ และ cooling coil cards; ค่าจาก Coil ที่ชื่อ setpoint/Set point แสดงร่วมใน card เมื่อมี series นั้น หากไม่มีจะไม่แสดง
- **Modal และ Toast** — ใช้สำหรับหน้าจัดการผู้ใช้, รูปภาพหน้า Home, setpoint, defrost settings, system logs, logout และการแจ้งผลการทำงาน

ที่ breakpoint `xl` sidebar จะอยู่ด้านซ้ายและ monitoring panel อยู่ด้านขวาในความสูงหน้าจอ ส่วนจอเล็กจะเรียง sidebar ไว้เหนือ monitoring panel ปุ่ม navigation ซ่อนข้อความบางส่วนบนจอแคบและยังคงมี accessible label

## 3. รูปแบบภาพและสี

สีและ animation ใช้ค่าจาก `tailwind.config.js`; คลาส `scada-*` ใช้กับ shell และส่วนควบคุม ส่วนแผงข้อมูลหลักใช้พื้นขาวและสี slate:

| Token | ค่า | ใช้กับ |
| --- | --- | --- |
| `scada.bg` | `#041c32` | พื้นหลังแอป |
| `scada.sidebar` | `#06284a` | Header, sidebar และส่วนควบคุม |
| `scada.card` | `#093663` | พื้นหลังปุ่มและ control cards |
| `scada.border` | `#114a82` | เส้นแบ่งและขอบส่วนควบคุม |
| `scada.accent` | `#0078d4` | สี accent หลัก |
| `temp.line1` | `#2563EB` | เส้นข้อมูลชุดที่ 1 |
| `temp.line2` | `#1E293B` | เส้นข้อมูลชุดที่ 2 |
| `temp.line3` | `#10B981` | เส้นข้อมูลชุดที่ 3 |
| `temp.active` | `#00F5D4` | สถานะ active |
| `temp.defrost` | `#38BDF8` | สถานะ defrost |
| `temp.alert` | `#EF4444` | สีแจ้งเตือน |

ใช้ฟอนต์ Inter ตามด้วย system sans-serif, ตัวเลขอุณหภูมิใช้รูปแบบ monospace/tabular เพื่อช่วยเทียบค่า มี focus-visible outline สำหรับปุ่มและลิงก์ และปิด/ลด animation ตาม `prefers-reduced-motion`

## 4. กราฟและการแสดงข้อมูล

`TemperatureChart` วาดกราฟแบบ SVG ตามชุดข้อมูลที่ได้รับ ไม่ได้ใช้กราฟตัวอย่างแบบ hard-coded ในเอกสาร ชุดข้อมูลและจำนวนเส้นขึ้นกับ telemetry ของห้องที่เลือก:

- แสดง series ของ sensor และ setpoint (ถ้ามี) พร้อม legend ที่ใช้เปิด/ปิดแต่ละเส้น
- แสดงเวลาและช่วงข้อมูลที่เลือก รวมถึงค่าเฉลี่ย ต่ำสุด และสูงสุด พร้อมขอบเขต setpoint
- เมนูกราฟควบคุมการแสดง grid, defrost shading, fullscreen, refresh และ export CSV
- ตรวจจับค่า sensor ที่อยู่นอกช่วง setpoint และแสดงสถานะเตือนใน panel/card
- มีโหมดแก้ไข/จำลองกราฟสำหรับ Administrator ที่มีสิทธิ์ในห้องนั้น: ปรับจุดหรือช่วงข้อมูลและสุ่ม/จำลองค่า; ตัวเลือก Defrost Low/High, jitter และข้อมูล schedule แสดงเฉพาะเมื่อเลือก `Use Defrost Schedule`
- ค่าเริ่มต้นของ `Use Defrost Schedule` ไม่ถูกเลือก
- การแก้ไขกราฟต้องมี id ของจุดข้อมูลและ device id จากข้อมูลจุดหรือ configuration จึงอาจไม่สามารถแก้ไขได้ทุกจุด

การ์ดด้านล่างกราฟสร้างจาก Coil ที่ไม่ใช่ setpoint ที่มีจริงในข้อมูล Coil setpoint จะไม่สร้าง card แยก; หากมี Coil ชื่อ setpoint ค่า latest ของมันจะถูกนำไปแสดงในตำแหน่ง setpoint ของ card อื่นตามที่มีอยู่ หากไม่มีจะซ่อนจุดแสดงนั้น

## 5. การเลือกห้อง ช่วงเวลา และสิทธิ์

- รายการห้องมาจาก telemetry ที่โหลดได้และถูกจำกัดด้วย `room_permission` ของผู้ใช้ รวมถึง MAC/host ที่ผูกกับห้องนั้น
- Cold rooms จัดเป็นกลุ่มตาม `setpoint_group` เรียงจาก Group 1–10 และเพิ่มพื้นที่ scroll/padding บน desktop เพื่อไม่ให้เบียดหรือบัง Selected data; ห้องที่ไม่มี group ใช้ `Unassigned`
- ชื่อห้องและกลุ่มเริ่มต้นอ้างอิงจาก `src/data/monitoring.js`; รายการห้องที่แสดงจริงขึ้นกับข้อมูลและสิทธิ์จาก API
- มีช่วงเวลาสำเร็จรูป 24 ชั่วโมง, 3 วัน, 1 สัปดาห์ และ 2 สัปดาห์ พร้อมช่วงกำหนดเองจาก datetime-local
- ตรวจสอบวันที่ไม่ถูกต้อง, เวลาเริ่มต้องก่อนเวลาสิ้นสุด และช่วงที่เลือกต้องไม่เกิน 31 วัน
- โหมด Now ใช้เวลาปัจจุบันเป็นเวลาสิ้นสุด; ปุ่ม Refresh ขอ telemetry ใหม่ ส่วน Export และ Export all สร้างไฟล์ตามข้อมูลที่มี
- เมื่อโหลด telemetry จากหลาย host บาง host ล้มเหลว ระบบยังแสดงข้อมูลจาก host ที่สำเร็จและรายงานข้อผิดพลาดของ host ที่มีปัญหา

## 6. โครงสร้างโค้ด

```text
src/
├── App.jsx                    # auth, state, permissions, data flow และ layout หลัก
├── main.jsx                   # React entry point
├── data/monitoring.js         # room labels, presets, series และ default setpoints
├── hooks/                     # hooks สำหรับเวลาและ click-outside
├── lib/                       # API clients, normalization, formatting และ export
└── components/
    ├── Header.jsx
    ├── Sidebar.jsx
    ├── MonitoringPanel.jsx
    ├── TemperatureChart.jsx
    ├── CoilCard.jsx
    ├── LoginScreen.jsx
    ├── Modal.jsx
    ├── Toast.jsx
    └── modals/                # users, setpoint, defrost, logs, home gallery, logout
```

`App.jsx` ประสานการเข้าสู่ระบบ, token expiration, สิทธิ์ห้อง, การดึงข้อมูลและการเลือกห้อง จากนั้นส่งข้อมูลและ callback ไปยัง components เพื่อให้แต่ละส่วนรับผิดชอบการแสดงผลของตนเอง

## 7. การเชื่อมต่อ API

API clients อยู่ใน `src/lib/` และเรียก endpoint แบบ same-origin ซึ่งปรับได้ผ่าน environment variables ชื่อ `VITE_API_*` การเรียกที่ต้องยืนยันตัวตนส่ง `Authorization: Bearer <token>` ส่วน Vite dev/preview proxy ส่ง `/api` ไปยัง `http://localhost:1880` โดยค่าเริ่มต้น (ปรับได้ด้วย `VITE_API_PROXY_TARGET` และ `VITE_API_PROXY_CONTEXT`)

บริการหลักที่ใช้ในแอป:

- Authentication และ users: `/api/users/auth`, `/api/users`
- Host configuration และ telemetry: `/api/all_configuration`, `/api/data`
- Room setpoints และข้อมูลห้อง: `/api/room_setpoints`, `/api/save/room_setpoints`, `/api/save-rooms`
- Defrost settings: `/api/defrost-settings`, `/api/save-defrost-settings`
- การแก้ไขจุด telemetry: `/api/data/update`
- System Logs และ Edit TempLogs: `/api/systemlogs`, `/api/editTempLogs`

token และ username ถูกเก็บใน browser `localStorage`; ระบบรองรับย้ายค่าเก่าจาก `sessionStorage` และตรวจสอบวันหมดอายุของ token การตรวจสิทธิ์ใน UI ใช้ข้อมูลบัญชี/claims เพื่อจำกัดการแสดงผลและ action

> **ขอบเขต Defrost:** ปุ่มหลักใน Header เปิดหน้าตั้งค่า Defrost ส่วน `DefrostModal` มี control สำหรับเริ่ม/เริ่มทุก coil แบบจำลองตามโค้ดปัจจุบัน และไม่ควรตีความว่าเป็นคำสั่งควบคุมฮาร์ดแวร์จริง

## 8. แหล่งอ้างอิงและคำสั่ง

- Theme และ Tailwind: `tailwind.config.js`, `src/index.css`
- ข้อมูลห้อง, presets และ series: `src/data/monitoring.js`
- API clients: `src/lib/`
- เริ่ม development server: `npm run dev`
- ตรวจ production build: `npm run build`
