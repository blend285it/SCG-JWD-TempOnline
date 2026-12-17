# SCG JWD Cold Chain Monitoring Dashboard

เว็บแอปสำหรับติดตามอุณหภูมิห้องเย็นและจัดการข้อมูลที่เกี่ยวข้อง พัฒนาด้วย React 18, Vite และ Tailwind CSS โดยเชื่อมต่อ REST API ของ backend

## ความสามารถหลัก

- เข้าสู่ระบบด้วยบัญชีจาก backend และเก็บ token ใน browser เพื่อให้ session คงอยู่เมื่อปิดแล้วเปิดแท็บใหม่
- แสดง Host และห้องที่บัญชีมีสิทธิ์เข้าถึง พร้อมข้อมูลอุณหภูมิและกราฟจาก telemetry จริง
- เลือกช่วงข้อมูล 24 ชั่วโมง, 3 วัน, 1 สัปดาห์, 2 สัปดาห์ หรือระบุ From–To เอง โดยจำกัดช่วงที่เลือกไม่เกิน 31 วัน
- Refresh telemetry และส่งออกข้อมูลห้องที่เลือกเป็น CSV หรือทุกห้องที่มีข้อมูลเป็น Excel แยก Worksheet
- เมนู Setpoint และ Defrost settings สำหรับ Administrator เท่านั้น
- จัดการ Setpoint เป็นชุดต่อห้องด้วย Group 1–10 และบันทึก Min/Max ทั้งห้องผ่าน Save room
- แก้ไขจุดข้อมูลกราฟสำหรับ Administrator ที่มีสิทธิ์ห้องนั้น พร้อม preview, Undo/Cancel และบันทึกไปยัง backend
- ดู System Logs และ Edit TempLogs สำหรับ Administrator; Edit TempLogs รองรับ pagination จาก backend
- รองรับหน้าจอ Desktop, Tablet และ Mobile

> ข้อมูล telemetry บน Dashboard มาจาก API ไม่ได้สร้างค่าจำลองขึ้นมาแสดง อย่างไรก็ตาม หน้าตั้งค่า Defrost จะแสดง sample values เมื่อไม่มีข้อมูลที่บันทึกไว้หรือโหลด API ไม่สำเร็จ และการสั่ง Defrost ด้วยตนเองเป็นการจำลองสถานะในหน้าเว็บเป็นเวลา 12 วินาที

## ความต้องการของระบบ

- Node.js 18 ขึ้นไป
- npm
- Backend ที่ให้บริการ API ตามสัญญาด้านล่าง (ค่าเริ่มต้นสำหรับ Vite proxy คือ `http://localhost:1880`)

## ติดตั้งและรัน

```bash
npm install
npm run dev
```

เปิดเว็บที่ `http://localhost:5173`

คำสั่งที่ใช้ได้:

```bash
npm run build    # สร้าง production build ใน dist/
npm run preview  # ทดสอบ production build ผ่าน Vite preview
```

## การตั้งค่า API

สร้างหรือแก้ไขไฟล์ `.env.local` ที่ root ของโปรเจกต์ โดยตั้งค่าให้ตรงกับ backend ของคุณ:

```env
VITE_API_PROXY_TARGET=http://localhost:1880
VITE_API_PROXY_CONTEXT=/api

VITE_API_USERS_AUTH_ENDPOINT=/api/users/auth
VITE_API_USERS_ENDPOINT=/api/users
VITE_API_ALL_CONFIGURATION_ENDPOINT=/api/all_configuration
VITE_API_DATA_ENDPOINT=/api/data
VITE_API_DATA_UPDATE_ENDPOINT=/api/data/update
VITE_API_ROOM_SETPOINTS_ENDPOINT=/api/room_setpoints
VITE_API_SAVE_ROOM_SETPOINTS_ENDPOINT=/api/save/room_setpoints
VITE_API_SAVE_ROOMS_ENDPOINT=/api/save-rooms
VITE_API_DEFROST_SETTINGS_ENDPOINT=/api/defrost-settings
VITE_API_SAVE_DEFROST_SETTINGS_ENDPOINT=/api/save-defrost-settings
VITE_API_SYSTEM_LOGS_ENDPOINT=/api/systemlogs
VITE_API_EDITTEMP_LOGS_ENDPOINT=/api/editTempLogs
```

ทุก endpoint มีค่าเริ่มต้นตามตัวอย่างนี้อยู่แล้ว หาก backend อยู่ที่ `localhost:1880` สามารถตั้งเฉพาะ proxy target หรือใช้ค่าเริ่มต้นได้ การแก้ environment variables ต้อง restart dev server

Vite จะ proxy path ที่ตรงกับ `VITE_API_PROXY_CONTEXT` ทั้งใน dev server และ `npm run preview` ไปยัง `VITE_API_PROXY_TARGET` สำหรับการ deploy แบบ static production ต้องตั้ง reverse proxy ของ web server ให้ส่ง `/api` ไปยัง backend ด้วย

ค่าที่ขึ้นต้นด้วย `VITE_` จะถูกนำไปใช้ใน frontend และไม่ใช่ที่เก็บ secret ห้ามใส่รหัสผ่าน, private key หรือ credential ลับไว้ใน environment variables กลุ่มนี้

## Session และการเข้าสู่ระบบ

- หลัง Login แอปบันทึก token และ username ใน `localStorage` จึงปิดแท็บแล้วเปิดเว็บอีกครั้งได้โดยยังอยู่ใน session เดิม
- Session สิ้นสุดเมื่อผู้ใช้กด Logout หรือตัว token หมดอายุ หาก JWT มี `exp` แอปจะตรวจวันหมดอายุและนำกลับไปหน้า Login โดยอัตโนมัติ
- เมื่อเปลี่ยนจากเวอร์ชันที่เก็บ session ใน `sessionStorage` ค่าเดิมจะถูกย้ายไป `localStorage` เมื่อเปิดแอป หากมีอยู่ใน browser
- `localStorage` คงข้อมูลไว้บนอุปกรณ์จนกว่าจะลบหรือ Logout ดังนั้นควร Logout บนอุปกรณ์สาธารณะ/อุปกรณ์ที่ใช้ร่วมกัน และ backend ยังคงต้องตรวจ token และสิทธิ์ทุกคำขอ

## API ที่ frontend ใช้

คำขอที่ต้องยืนยันตัวตนจะส่ง `Authorization: Bearer <token>` ยกเว้น Login ส่วนการตรวจสิทธิ์จริงต้องทำที่ backend ด้วยเสมอ

| Method | Endpoint | จุดประสงค์ |
| --- | --- | --- |
| `POST` | `/api/users/auth` | Login ด้วย `{ username, password }`; response ต้องมี `token` |
| `GET` | `/api/users` | โหลดผู้ใช้และห้องที่เลือกกำหนดสิทธิ์ได้; response ต้องมี `available_rooms` และ `data` |
| `POST` / `PUT` / `DELETE` | `/api/users` | สร้าง, แก้ไข และลบผู้ใช้; DELETE ใช้ query `username` |
| `POST` | `/api/users/password` | เปลี่ยนรหัสผ่านของบัญชีปัจจุบันด้วย `{ currentPassword, newPassword }` |
| `GET` | `/api/all_configuration` | โหลดรายการ Host; frontend คาดหวัง `{ status: "ok", data: [{ mac, host }] }` |
| `POST` | `/api/data` | โหลด telemetry ด้วย `{ mac, key }` |
| `GET` | `/api/room_setpoints` | โหลด Setpoint และข้อมูล Coil ของแต่ละห้อง |
| `POST` | `/api/save/room_setpoints` | บันทึก Setpoint ทั้งห้องหรือ Coil รายการ |
| `POST` | `/api/save-rooms` | บันทึกการเปลี่ยน Room ID |
| `GET` | `/api/defrost-settings` | โหลดตาราง Defrost และ limits |
| `POST` | `/api/save-defrost-settings` | บันทึก Defrost settings ตาม MAC, room และ coils |
| `POST` | `/api/data/update` | บันทึกการแก้ไขจุดข้อมูลบนกราฟ |
| `GET` | `/api/systemlogs` | โหลด System Logs |
| `GET` | `/api/editTempLogs` | โหลด Edit TempLogs พร้อม pagination |

### รูปแบบข้อมูลที่สำคัญ

- `/api/data` รับ `key` ของช่วง preset คือ `24hr`, `3days`, `1week` หรือ `2week`; กรณีเลือกช่วงเอง frontend ส่ง `custom` และกรองจุดข้อมูลตาม From–To ที่เลือก
- Telemetry response ต้องมี `data` เป็น array ของ records ที่มี `timestamp` และ `room`; แต่ละห้องมี `coils` ซึ่งประกอบด้วย `coil_no`, `value` และอาจมี `_id`, `dev_id`, `name`, `unit`
- การแก้ไขกราฟต้องมี record/coil ID และ `dev_id` ที่ใช้งานได้ หากไม่มี metadata เหล่านี้ UI จะไม่อนุญาตให้ stage การแก้ไข
- `/api/data/update` รับ `{ mac, room, reason, edits }`; แต่ละ edit มี `_id`, `timestamp`, `dev_id`, `coil_no`, `old_value`, `new_value` และอาจมี `bucket_from`/`bucket_to` เมื่อมี `export_interval` ที่รองรับใน JWT การบันทึกแบ่งเป็น batches ละไม่เกิน 500 edits
- Setpoint payload ของหน้าจัดการระบุ `mac`, `room`, `setpoint_group` และ `coils` เป็น array โดยแต่ละ Coil มี `coil_no`, `min_temp`, `max_temp`; รองรับ payload รูปแบบ coil เดียวที่ API เดิมใช้
- Defrost payload ใช้ `{ mac, room, coils }`; แต่ละ Coil มี `coil_no`, `defrost_times`, `duration`, `min_temp`, `max_temp` และ `enabled`
- `/api/editTempLogs` รับ `page` และ `limit` พร้อมตัวกรองที่ UI ใช้ เช่น `username`, `from`, `to`; response แบบ paginated มี metadata เช่น `total`, `totalPages`, `from`, `to`, `hasNextPage`, `hasPrevPage` และ `data` แถบ pagination จะแสดงเมื่อมีมากกว่าหนึ่งหน้า
- Setpoint groups ใน UI มี `Group 1`–`Group 10` และรายการ Cold rooms ถูกจัดเป็น card ตาม `setpoint_group` เรียง 1–10; กลุ่มที่ไม่มีค่าแสดงเป็น `Unassigned`
- ห้องที่มี Coil ชื่อ Setpoint จะใช้ค่า Coil/named series นั้นแสดงใน Coil card; หากไม่มีจะไม่แสดงค่าดังกล่าว

## สิทธิ์และข้อมูล

- ห้องที่แสดงใน Dashboard และหน้าตั้งค่าจะถูกกรองตาม `room_permission` ของผู้ใช้และ MAC ของ Host
- UI ใช้ claim `level: "Administrator"` ใน JWT เพื่อแสดงเมนู Setpoint, Defrost settings และ System logs รวมถึงความสามารถ Chart Edit/Logs; backend ต้องตรวจสิทธิ์ซ้ำทุก request
- User ทั่วไปจัดการได้เฉพาะข้อมูลและห้องที่ได้รับอนุญาตตาม backend
- Gallery รูปภาพที่ผู้ใช้อัปโหลดเก็บใน IndexedDB ของ browser เครื่องนั้น ไม่ได้ส่งไป backend
- Room IDs และค่าเริ่มต้นบางรายการใน `src/data/monitoring.js` เป็น metadata/fallback ของ UI ไม่ใช่ telemetry ที่อ่านจาก sensor

## โครงสร้างโปรเจกต์

```text
src/
├── App.jsx                     # App state, auth, permissions และเชื่อม feature หลัก
├── main.jsx                    # React entry point
├── index.css                   # Global styles และ Tailwind layers
├── components/
│   ├── Header.jsx              # Navigation และ live clock
│   ├── Sidebar.jsx             # Room selector, time range, refresh และ export
│   ├── MonitoringPanel.jsx     # สถิติ, chart และ coil cards
│   ├── TemperatureChart.jsx    # กราฟและเครื่องมือแก้ไขข้อมูล
│   ├── CoilCard.jsx            # การ์ดแสดงข้อมูล Coil
│   └── modals/                 # Login-related dialogs และหน้าจัดการ feature
├── data/monitoring.js          # Presets, room metadata และ UI defaults
├── hooks/                      # React hooks ที่ใช้ร่วมกัน
└── lib/
    ├── auth.js                 # Login และ User API
    ├── configuration.js        # Host configuration API
    ├── telemetry.js            # โหลดและแปลง telemetry
    ├── chartData.js            # บันทึก chart edits
    ├── roomSetpoints.js        # Setpoint และ Room API
    ├── defrostSettings.js      # Defrost settings API
    ├── systemLogs.js           # System Logs และ Edit TempLogs/pagination
    ├── exportCsv.js            # CSV และ Excel export
    ├── temperatureSimulation.js # สร้าง preview ค่าอุณหภูมิใน Edit Mode
    └── imageGallery.js         # จัดเก็บรูปใน IndexedDB
```

ดูแนวทาง UI/UX และ design tokens ได้ที่ [DESIGN.md](./DESIGN.md) โดยให้ยึด implementation ใน `src/` เป็นพฤติกรรมจริงของแอป
