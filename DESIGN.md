# Temperature Online — UI/UX and Application Design

เอกสารนี้อธิบายระบบปัจจุบันจากโค้ดใน `src/`, `tailwind.config.js` และ `vite.config.js`

## 1. ภาพรวม

แอปเป็น React 18 dashboard สำหรับเชื่อม telemetry/room configuration จาก REST API ใช้ Vite 5 และ Tailwind CSS 3 และแยก shell เป็น:

- หน้า Login
- Header/navigation
- Sidebar สำหรับห้องและช่วงเวลา
- Monitoring panel สำหรับกราฟ/stats/coils
- Modals สำหรับผู้ใช้, ห้อง, setpoint, defrost, logs และรูปภาพ

## 2. Layout

Desktop breakpoint `xl` ใช้ sidebar ด้านซ้ายและ monitoring panel ด้านขวา; จอเล็กจะวางเป็นคอลัมน์ซ้อนกัน

```text
+-------------------------------------------------------------+
| Header                                                      |
+----------------------+--------------------------------------+
| Sidebar              | MonitoringPanel                      |
| - user/status        | - room name/status                   |
| - cold rooms/groups  | - temperature chart                  |
| - time range         | - stats                              |
| - refresh/export     | - coil cards                         |
+----------------------+--------------------------------------+
```

Header และ sidebar ใช้ชุด `scada-*` เป็นหลัก ส่วน monitoring content ใช้พื้นขาว/สไตล์ SCADA

## 3. สีและ Design Tokens

หลักจาก `tailwind.config.js`:

| Token | ค่า | ใช้กับ |
| --- | --- | --- |
| `scada.bg` | `#041c32` | พื้นหลังหลัก |
| `scada.sidebar` | `#06284a` | header/sidebar/control |
| `scada.card` | `#093663` | cards/buttons |
| `scada.border` | `#114a82` | border/divider |
| `scada.accent` | `#0078d4` | accent |
| `temp.active` | `#00F5D4` | active |
| `temp.alert` | `#EF4444` | alert |

กราฟใช้สี series หลักและ fallback สำหรับ coil ที่นอกชุด static

## 4. Authentication และสิทธิ์

- `App.jsx` โหลด users ด้วย profile key ที่ขึ้นกับ token, username และ reload key
- ตรวจสิทธิ์ห้องด้วย `room_permission`
- ห้องในหน้า Dashboard มาจาก `userAvailableRooms.available_rooms`, normalized room ID และ permission
- ถ้า `available_rooms` ว่าง โค้ดมี telemetry fallback สำหรับกรณีที่ยังไม่มีรายการห้องจาก users API
- JWT claim `level: "Administrator"` ควบคุมแสดงฟีเจอร์บริหารใน UI
- Backend ต้องเป็นผู้บังคับสิทธิ์จริงทุก endpoint

## 5. Room และข้อมูล Telemetry

รายการ Cold rooms ถูกจัดกลุ่มจาก `setpointGroup`, เรียงตามเลข group และกลุ่มที่ไม่มีค่าใช้ `Unassigned`

ข้อมูล telemetry:

1. `/api/data` รับ `{ mac, key }`
2. `key` ใช้ `24hr`, `3days`, `1week`, `2week` หรือ `custom`
3. parser รองรับ `room` เป็น array และ object แบบเก่า
4. room ID แบบ `room5`, `room 5`, `Room-5` จะ normalize เป็น `room5`
5. coil ถูก normalize และรับ coil ทุก `coil_no` ที่ส่งมา (ไม่จำกัด 1–3)
6. duplicate coil และค่าไม่ใช่ตัวเลขถูกตัด
7. `buildRoomTelemetry()` กรองตามช่วงวันที่และ MAC แล้วสร้าง series

กราฟแสดงได้เฉพาะ coil และช่วง timestamp ที่มีข้อมูลพอสำหรับสร้าง complete samples ห้องที่ไม่มี telemetry แสดง empty state แต่ยังอยู่ในตัวเลือกห้อง

## 6. กราฟและ Coil

`TemperatureChart` เป็น SVG chart:

- สร้าง series จาก coil ล่าสุดที่ backend ส่งมา
- ใช้ชื่อและหน่วยจาก coil; setpoint series ถูกระบุจากชื่อที่มีคำว่า set point
- ใช้ point metadata สำหรับ chart edit
- รองรับ legend/grid/defrost/refresh/export/fullscreen ตาม component
- coil cards สร้างตามข้อมูล coil จริง

หาก room มี coil 4 หรือมากกว่า ระบบจะสร้าง series/coil card ตามข้อมูลที่ backend ส่งมา ขึ้นกับ complete samples และข้อมูลแต่ละ timestamp

## 7. Sidebar และช่วงเวลา

Sidebar มี:

- ห้องแยกตาม setpoint group
- preset 24 ชั่วโมง, 3 วัน, 1 สัปดาห์, 2 สัปดาห์
- datetime-local From/To
- Now toggle
- Refresh
- Export ห้องที่เลือกและ Export all

ช่วงต้องมี “From < To” และไม่เกิน 31 วัน; Now ใช้เวลาปัจจุบันเป็น end time

## 8. API

API client อยู่ใน `src/lib/` และเรียก same-origin endpoint ซึ่ง Vite proxy ส่งไป backend:

- users/auth/users
- all_configuration
- data
- data/update
- room_setpoints/save
- defrost-settings/save
- systemlogs/editTempLogs

Vite dev server:

- port `4000`
- proxy `/api` ไป `VITE_API_PROXY_TARGET` ค่าเริ่มต้นใน `.env` คือ `http://192.168.202.93:1880`
- ไม่ watch `backend/**`, `node_modules/**`, `.git/**`, `*.crdownload`, `*.tmp`, `*.download`

## 9. โครงสร้างโค้ด

```text
src/
├── App.jsx
├── main.jsx
├── index.css
├── components/
│   ├── Header.jsx
│   ├── Sidebar.jsx
│   ├── MonitoringPanel.jsx
│   ├── TemperatureChart.jsx
│   ├── CoilCard.jsx
│   └── modals/
├── data/monitoring.js
├── hooks/
└── lib/
```

`App.jsx` ประสาน auth, users, permission, configuration, telemetry และ room selection ส่วน components รับผิดชอบการแสดงผลและ callback
