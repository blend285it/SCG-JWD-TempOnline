# SCG JWD Temperature Online

Frontend dashboard สำหรับติดตามอุณหภูมิห้องเย็น/ห้องเก็บของ เชื่อมข้อมูล Telemetry และ configuration จาก REST API พัฒนาด้วย React 18, Vite 5 และ Tailwind CSS 3

## ความสามารถหลัก

- Login ด้วย JWT และเก็บ token/username ใน browser storage
- แสดงห้องตาม `available_rooms` และกรองด้วย `room_permission` ต่อ MAC/Host
- โหลด Telemetry หลาย Host และแสดงกราฟ, statistics และ coil cards
- เลือกช่วง `24hr`, `3days`, `1week`, `2week` หรือช่วงกำหนดเอง
- Refresh และ export ข้อมูลเป็น CSV/Excel
- จัดการ users, room configuration, room setpoints, defrost settings และ system logs ตามสิทธิ์ UI
- รองรับแก้จุดข้อมูลกราฟสำหรับผู้ที่มีสิทธิ์
- Gallery ของรูปภาพเก็บใน IndexedDB ของ browser

## เทคโนโลยี

- React 18
- Vite 5
- Tailwind CSS 3
- Lucide React
- ExcelJS

## ความต้องการ

- Node.js 18 หรือใหม่กว่า
- npm
- Backend/API ที่รองรับ endpoints ในเอกสารนี้

## ติดตั้งและรัน

```bash
npm install
npm run dev
```

Development server เปิดที่ `http://localhost:4000`

```bash
npm run build
npm run preview
```

ไฟล์ production build อยู่ใน `dist/`

## การตั้งค่า Environment

สร้าง `.env` หรือ `.env.local` ที่ root ได้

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
VITE_API_NEWS_FEED_ENDPOINT=/api/news-feed/images
```

ค่า endpoint เหล่านี้มี default ตามตารางด้านบนอยู่แล้ว
Vite proxy จะส่ง context ที่กำหนดไปยัง `VITE_API_PROXY_TARGET`

### Vite watcher

Dev server ไม่ watch `backend/**`, `node_modules/**`, `.git/**` และไฟล์ชั่วคราว เช่น `*.crdownload`, `*.tmp`, `*.download`

## Session และสิทธิ์

- หลัง Login จะเก็บ token และ username ใน `localStorage`
- มี migration สำหรับ session เก่าใน `sessionStorage`
- ถ้า JWT มี `exp` ระบบจะถือว่า session หมดอายุเมื่อเวลาผ่านไป
- JWT claim `level: "Administrator"` ใช้ควบคุมฟีเจอร์บริหารใน UI
- `room_permission` ของผู้ใช้ใช้กรองห้องที่แสดง
- การซ่อนฟีเจอร์ใน frontend ไม่ใช่การควบคุมสิทธิ์จริง Backend ต้องตรวจ Authorization และสิทธิ์ห้องทุก endpoint

## API ที่ frontend ใช้

คำขอที่ต้องยืนยันตัวตนจะส่ง `Authorization: Bearer <token>`

| Method | Endpoint | จุดประสงค์ |
| --- | --- | --- |
| POST | `/api/users/auth` | Login |
| GET | `/api/users` | Users และ `available_rooms` |
| POST/PUT/DELETE | `/api/users` | จัดการผู้ใช้ |
| POST | `/api/users/password` | เปลี่ยนรหัสผ่านตัวเอง |
| GET | `/api/all_configuration` | รายการ MAC/Host |
| POST | `/api/data` | โหลด telemetry ด้วย `{ mac, key }` |
| POST | `/api/data/update` | บันทึกการแก้ไขจุดกราฟ |
| GET | `/api/room_setpoints` | โหลด room setpoints/groups |
| POST | `/api/save/room_setpoints` | บันทึก setpoint ของห้อง |
| POST | `/api/save-rooms` | บันทึก room configuration |
| GET | `/api/defrost-settings` | โหลด defrost settings |
| POST | `/api/save-defrost-settings` | บันทึก defrost settings |
| GET | `/api/systemlogs` | โหลด system logs |
| GET | `/api/editTempLogs` | โหลด/แก้ไข edit-temperature logs |

Endpoint ที่ส่งรายการ room/user อาจมีรูปแบบ payload เพิ่มเติม ต้องอิงตาม response contract ของ backend ที่เชื่อมใช้งาน

## รูปแบบ Telemetry

`POST /api/data` ใช้ payload:

```json
{
  "mac": "host-mac-address",
  "key": "24hr"
}
```

Response ต้องมี success/status ที่ frontend ยอมรับและ `data` array
แต่ละ record ควรมี `timestamp` และ `room`

`room` รองรับทั้ง array และ object แบบเก่า

```json
{
  "success": true,
  "data": [
    {
      "_id": "record-id",
      "timestamp": "2026-12-17T09:53:15.763Z",
      "room": [
        {
          "room": "room5",
          "fullName": "Healthy Drinks",
          "coils": [
            {
              "coil_no": 1,
              "name": "Cabinet Temp",
              "value": 4.4,
              "unit": "°C",
              "deviceId": "10"
            }
          ]
        }
      ]
    }
  ]
}
```

### การ normalize ข้อมูล

- Room ID เช่น `room 5`, `Room-5`, `room5` จะถูก normalize เป็นรูปที่เริ่มด้วย `room`
- `coil_no` ต้องเป็น integer
- Coil ซ้ำหรือค่า value ที่แปลงเป็น number ไม่สำเร็จจะถูกตัด
- รองรับ coil มากกว่า 3 ตัว
- Series ที่สร้างจากกราฟใช้ coil ล่าสุดจาก record ล่าสุดเป็นชุด coil และจะสร้างเฉพาะ complete samples ที่มี coil ครบชุด
- Setpoint series จะถูกระบุจากชื่อ coil ที่มีคำว่า set point
- ช่วงจาก From/To ถูกกรองใน frontend และช่วงต้องเป็น From < To ไม่เกิน 31 วัน

## Setpoint Groups และการแก้ไข

Setpoint modal จัดกลุ่มได้ `Group 1` ถึง `Group 10`
ข้อมูล API จะถูก merge เข้ากับค่า fallback ของ frontend ตาม room/MAC

หาก group ที่เลือกไม่มีข้อมูลครบทุก coil ระบบจะ normalize ให้ room มี range สำหรับ coil ที่แสดง และเติม fallback หรือค่าที่มีอยู่
Room setpoints API ต้อง ideal ส่งค่าของ coil ครบในแต่ละ group เพื่อหลีกเลี่ยงการอาศัย fallback และให้ค่าที่ save ตรงกับ configuration จริง

## การแสดงผล

- [src/components/Sidebar.jsx](src/components/Sidebar.jsx): เลือกห้อง, preset, From/To, refresh/export
- [src/components/MonitoringPanel.jsx](src/components/MonitoringPanel.jsx): header สถานะ, stats, coil cards และตัวควบคุมกราฟ
- [src/components/TemperatureChart.jsx](src/components/TemperatureChart.jsx): SVG chart, legend, grid และ chart edit
- [src/components/modals/](src/components/modals/): ผู้ใช้, ห้อง, setpoint, defrost, logs และรูปภาพ

## ข้อมูลฝั่ง browser

- Auth session: `localStorage`
- Gallery: IndexedDB ผ่าน [src/lib/imageGallery.js](src/lib/imageGallery.js)
- Draft/pending chart edits และ runtime state ของหน้า: React state ใน session/page

## โครงสร้างโค้ด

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
    ├── auth.js
    ├── configuration.js
    ├── telemetry.js
    ├── chartData.js
    ├── roomSetpoints.js
    ├── defrostSettings.js
    ├── systemLogs.js
    ├── temperatureSimulation.js
    ├── exportCsv.js
    ├── format.js
    └── imageGallery.js
```

ดู [DESIGN.md](DESIGN.md) สำหรับสถาปัตยกรรมและพฤติกรรม UI
