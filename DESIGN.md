# Temperature Online — Architecture and UI/UX Design

เอกสารนี้อธิบายระบบตามโค้ดปัจจุบันใน `src/`, `tailwind.config.js` และ `vite.config.js`

## 1. ภาพรวม

Temperature Online เป็น React dashboard สำหรับ monitoring ห้องเย็น/ห้องเก็บของเชิงอุตสาหกรรม โดยข้อมูล configuration และ Telemetry มาจาก REST API หลาย Host

หน้าที่หลัก:

- Login และ session
- Header/navigation และผู้ใช้ปัจจุบัน
- Sidebar เลือกห้องและช่วงเวลา
- Monitoring panel แสดง chart, stats และ coils
- Modals สำหรับ users, rooms, setpoints, defrost, logs, chart edit และ gallery

## 2. Layout

Desktop breakpoint `xl` จัด sidebar ซ้ายและ monitoring panel ขวา; จอเล็กจะวางเป็นคอลัมน์ซ้อนกัน

```text
+---------------------------------------------------------------+
| Header                                                        |
+----------------------+----------------------------------------+
| Sidebar              | MonitoringPanel                        |
| - user/status        | - room name/status                     |
| - room groups        | - temperature chart                    |
| - time range         | - stats/coils                           |
| - refresh/export     | - chart controls                        |
+----------------------+----------------------------------------+
```

Header/sidebar ใช้ industrial dark SCADA palette ส่วน content หลักเป็น monitoring panel พื้นขาว

## 3. Design Tokens

กำหนดใน `tailwind.config.js`

| Token           | ค่า       | การใช้                 |
| --------------- | --------- | ---------------------- |
| `scada.bg`      | `#041c32` | พื้นหลังหลัก           |
| `scada.sidebar` | `#06284a` | sidebar/header/control |
| `scada.card`    | `#093663` | card/control           |
| `scada.border`  | `#114a82` | border/divider         |
| `scada.accent`  | `#0078d4` | accent                 |
| `temp.active`   | `#00F5D4` | active status          |
| `temp.defrost`  | `#38BDF8` | defrost                |
| `temp.alert`    | `#EF4444` | alert                  |

Chart มี palette หลักของ coil และ fallback สำหรับ coil ที่เกินชุด static

## 4. State และ orchestration

[src/App.jsx](src/App.jsx) เป็น top-level orchestration layer รับผิดชอบ:

- Authentication/session/JWT claims
- Users และ room permission
- Host configuration
- Room setpoints และ defrost settings
- Telemetry records หลาย MAC
- เลือก room และช่วงเวลา
- Refresh/export/chart edit
- เปิดและปิด modal
- Toast/runtime error

Components ส่วนใหญ่เป็น presentation/container ที่รับข้อมูลและ callbacks จาก `App.jsx`

## 5. Authentication และ authorization

1. Login ผ่าน `/api/users/auth`
2. เก็บ token และ username ใน `localStorage`
3. โหลด users และ `available_rooms` ผ่าน `/api/users`
4. หา current user จาก username
5. parse `room_permission`
6. กรอง rooms ด้วย MAC และ room ID

JWT claim `level: "Administrator"` ใช้แสดงฟีเจอร์ที่ UI ควรอนุญาต เช่น user/setpoint/defrost/log/chart edit

ถ้า `available_rooms` ไม่มีรายการที่สร้างได้ ระบบจะมี telemetry fallback เฉพาะกรณีที่ไม่มี room จาก users API; รายชื่อสุดท้ายยังคงต้องผ่าน permission ก่อนแสดง

สิทธิ์ฝั่ง UI ไม่ใช่ security boundary Backend ต้องตรวจ token และ authorization ทุก endpoint และสิทธิ์ห้องต่อ request

## 6. Room model

รายการ dashboard รวมข้อมูล:

- MAC/Host
- normalized room ID
- room label/full name
- setpoint group
- configuration metadata

Room ID normalize เช่น `room 5`, `Room-5`, `room5` ให้รูปแบบที่ใช้เปรียบเทียบเป็น `room...`
ห้องถูกกรองและแยกตาม setpoint group ใน sidebar; ถ้าไม่มี group ใช้ `Unassigned`

Static [src/data/monitoring.js](src/data/monitoring.js) ใช้เป็น labels/presets/fallback ไม่ใช่แหล่งรายชื่อห้องหลัก

## 7. Telemetry และช่วงเวลา

1. โหลด configuration เพื่อรับ MAC/Host
2. โหลด `/api/data` ด้วย `{ mac, key }` สำหรับแต่ละ Host ที่ผู้ใช้เข้าถึงได้
3. Normalize record/room/coil
4. กรอง record ตาม room/MAC และช่วงที่เลือกใน frontend
5. `buildRoomTelemetry()` สร้าง complete samples และ series

Preset key:

- `24hr`
- `3days`
- `1week`
- `2week`

ช่วงกำหนดเองจะใช้ key `custom` ตามพฤติกรรมปัจจุบันและ backend ต้องรองรับ contract นี้ จากนั้น frontend จะกรอง timestamp ตาม From/To ที่ระบุ
ต้องมี From < To และช่วงไม่เกิน 31 วัน
Now ใช้เวลาปัจจุบันเป็น To

### Room/coil normalization

- `room` รองรับ array และ object
- Room ID ถูก normalize
- Duplicate coil และค่าไม่ใช่ตัวเลขถูกตัด
- รองรับ coil มากกว่า 3
- Coil setpoint ตรวจจากชื่อที่มีคำว่า set point
- ห้องที่ไม่มี complete telemetry state ถูกแสดงเป็น empty state แต่ยังอยู่ในตัวเลือกห้องเมื่อ room ถูก permission

## 8. Chart และ Coil

[src/components/TemperatureChart.jsx](src/components/TemperatureChart.jsx) เป็น SVG chart ที่รับ series จาก telemetry

- ใช้ชื่อและ unit จาก coil
- สร้าง point metadata สำหรับ chart edit
- รองรับ legend, grid, defrost annotation และ fullscreen ตาม component
- สร้าง coil cards จากข้อมูล coil จริง

`buildRoomTelemetry()` ใช้ coil ของ record ล่าสุดเป็นชุด coil; complete samples ต้องมี coil ในชุดนั้นครบจึงนำ timestamp ไปสร้างกราฟ

Chart edit:

- `pendingChartEdits` เก็บ draft
- save ส่ง `/api/data/update`
- permissions และ administrator claim ต้องผ่าน UI guard
- Backend ยังต้อง validate ownership/room/record/coil

## 9. Setpoints

[src/components/modals/SetpointModal.jsx](src/components/modals/SetpointModal.jsx):

- แสดงห้องที่ได้รับ permission จาก room setpoints API
- รองรับ `Group 1`–`Group 10`
- เลือก group เปลี่ยน draft โดยไม่เขียนทับ group อื่น
- แสดง coil ตาม `room.coils`
- บันทึก payload ต่อ room/MAC/group/coils

ข้อมูลจาก `/api/room_setpoints` ถูก merge กับ fallback state ใน `App.jsx`
ถ้า group API ไม่มี coil ครบ modal จะ normalize และเติมค่า fallback/ค่าเดิมให้ render ได้ โดยเฉพาะเพื่อป้องกัน `range[field]`/`range.min` ถูกอ่านจาก `undefined`

แนวทางข้อมูลที่แนะนำคือ backend ต้องส่งค่าทุก coil ของแต่ละ group เพื่อให้ค่าที่แสดงและบันทึกตรงกับ configuration โดยไม่พึ่ง fallback

## 10. Defrost

[src/components/modals/DefrostSettingsModal.jsx](src/components/modals/DefrostSettingsModal.jsx) โหลด/บันทึก settings ผ่าน defrost APIs

[src/components/modals/DefrostModal.jsx](src/components/modals/DefrostModal.jsx) และ state ใน `App.jsx` มี manual defrost UI ที่เป็น simulated local timer 12 วินาที
ข้อความใน modal ระบุว่า manual cycle เป็น simulation และ automatic/physical control ไม่ควรถูกสรุปว่าเป็นคำสั่งอุปกรณ์จริงจนกว่าจะมี backend/device integration ที่ยืนยัน

## 11. Sidebar และ Monitoring

Sidebar:

- ห้องจัดกลุ่มตาม setpoint group
- presets 24 ชั่วโมง, 3 วัน, 1 สัปดาห์, 2 สัปดาห์
- datetime-local From/To
- Now toggle
- Refresh
- Export selected/all

Monitoring panel:

- room/host/status
- temperature chart
- avg/min/max
- coil cards
- refresh/export/fullscreen/grid/legend และ chart edit controls ตามสิทธิ์

## 12. API Integration

API clients อยู่ใน `src/lib/` และเรียก same-origin endpoint
Vite proxy ส่งไป backend:

- dev server: port `4000`
- proxy context ค่าเริ่มต้น `/api`
- proxy target ค่าเริ่มต้น `http://localhost:1880`
- preview มี proxy configuration เดียวกัน

Modules หลัก:

- `auth.js`: login/users
- `configuration.js`: host configuration
- `telemetry.js`: normalize/build telemetry
- `chartData.js`: chart edit API/ranges
- `roomSetpoints.js`: room/setpoint API
- `defrostSettings.js`: defrost settings API
- `systemLogs.js`: logs API
- `exportCsv.js`: CSV/Excel export
- `imageGallery.js`: IndexedDB gallery
- `format.js`: format/local datetime
- `temperatureSimulation.js`: simulation helpers

## 13. Storage

- Auth token/username: `localStorage`
- Legacy session fallback: `sessionStorage` ระหว่าง migration
- Gallery: IndexedDB
- Draft/pending runtime: React state

## 14. โครงสร้างโค้ด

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
├── data/
│   └── monitoring.js
├── hooks/
└── lib/
```
