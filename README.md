# SCG JWD Cold Chain Monitoring Dashboard

เว็บแดชบอร์ดสำหรับติดตามอุณหภูมิห้องเย็น พัฒนาโดย React 18, Vite 5 และ Tailwind CSS 3 และเชื่อมต่อ REST API ของ backend

## ความสามารถหลัก

- เข้าสู่ระบบด้วย `/api/users/auth` และเก็บ token กับ username ใน browser
- แสดงห้องจาก `available_rooms` ของ users API ตามสิทธิ์ `room_permission` และ MAC/Host
- รองรับห้องที่ไม่มีข้อมูล telemetry เป็นรายการในหน้าห้อง; เมื่อเลือกห้องจะแสดงสถานะ “No telemetry data available”
- โหลด telemetry ตาม MAC และช่วงเวลา และแปลง response `/api/data` แบบ room array หรือ room object ได้
- แสดง coil/series ทั้งหมดที่ backend ส่งมา ไม่จำกัดจำนวนจากรายการ static
- เลือกช่วง 24 ชั่วโมง, 3 วัน, 1 สัปดาห์, 2 สัปดาห์ หรือกำหนด From–To เอง โดยจำกัดช่วงไม่เกิน 31 วัน
- Refresh telemetry และ export ห้องที่เลือกเป็น CSV หรือห้องที่มีข้อมูลเป็น Excel
- จัดการผู้ใช้, ห้อง, setpoint, defrost settings, system logs และแก้จุดกราฟตามสิทธิ์ในระบบ

## ความต้องการ

- Node.js 18 หรือใหม่กว่า
- npm
- backend ที่ให้บริการ API ตามสัญญาที่ระบุด้านล่าง

## ติดตั้งและรัน

```bash
npm install
npm run dev
```

ค่าเริ่มต้นของ Vite dev server คือ `http://localhost:4000`

คำสั่งอื่น:

```bash
npm run build
npm run preview
```

## การตั้งค่า API

สามารถตั้งค่าใน `.env` หรือ `.env.local` ที่ root:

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

Endpoint ส่วนใหญ่มีค่าเริ่มต้นดังค่า `/api/...` ด้านบนอยู่แล้ว Vite proxy ค่าเริ่มต้นส่ง `/api` ไปยัง `VITE_API_PROXY_TARGET`

### Watcher และไฟล์ชั่วคราว

Vite dev server ตั้งค่าไม่ watch `backend/**`, `node_modules/**`, `.git/**` และไฟล์ชั่วคราว เช่น `*.crdownload`, `*.tmp`, `*.download` เพื่อป้องกัน Windows lock error ขณะมีไฟล์ download ชั่วคราวอยู่ใน workspace

## Session

- token และ username ถูกเก็บใน `localStorage`
- ถ้ามี `exp` ใน JWT แอปจะตรวจวันหมดอายุ
- Logout จะล้าง session และข้อมูล runtime ที่เกี่ยวข้อง
- การตรวจสิทธิ์ในหน้า UI ไม่แทนการตรวจสิทธิ์ที่ backend; backend ต้องตรวจ Authorization และสิทธิ์ห้องทุก request

## API ที่ frontend ใช้

คำขอที่ต้องยืนยันตัวตนส่ง `Authorization: Bearer <token>`

| Method | Endpoint | จุดประสงค์ |
| --- | --- | --- |
| POST | `/api/users/auth` | Login |
| GET | `/api/users` | Users และ `available_rooms` |
| POST/PUT/DELETE | `/api/users` | จัดการผู้ใช้ |
| POST | `/api/users/password` | เปลี่ยนรหัสผ่าน |
| GET | `/api/all_configuration` | รายการ MAC/Host |
| POST | `/api/data` | Telemetry ด้วย `{ mac, key }` |
| POST | `/api/data/update` | บันทึกการแก้ไขจุดกราฟ |
| GET | `/api/room_setpoints` | Setpoint/rooms |
| POST | `/api/save/room_setpoints` | บันทึก setpoint |
| POST | `/api/save-rooms` | บันทึก room configuration |
| GET | `/api/defrost-settings` | Defrost settings |
| POST | `/api/save-defrost-settings` | บันทึก defrost settings |
| GET | `/api/systemlogs` | System logs |
| GET | `/api/editTempLogs` | Edit TempLogs/pagination |

## รูปแบบ `/api/data`

Response ต้องเป็น success และมี `data` array แต่ละ record อย่างน้อยมี `timestamp` และ `room`

รูปแบบ room แบบใหม่:

```json
{
  "success": true,
  "data": [
    {
      "_id": "record-id",
      "timestamp": "2026-12-17T09:53:15.763Z",
      "room": [
        {
          "dev_id": "10",
          "room": "room5",
          "fullName": "Healthy Drinks",
          "group": "Zone A",
          "setpoint_group": "Group 1",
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

Parser รองรับทั้ง `room` เป็น array และ object แบบเก่า

- normalize room ID เช่น `room 5`, `Room-5`, `room5` ให้เป็น `room5`
- normalize coil `coil_no` เป็น integer และคัดทิ้ง coil ซ้ำ/ค่า value ที่ไม่ใช่ตัวเลข
- รองรับ coil มากกว่า 3 รายการและสร้าง series ตาม coil ที่ backend ส่งมา
- room และ coil ที่ไม่มีข้อมูลในช่วงเวลาที่เลือกจะไม่ถูกสร้างกราฟข้อมูล

### ฟิลด์ที่เกี่ยวข้อง

- coil: `coil_no`, `value`; ใช้ `name`, `unit`, `deviceId`/`dev_id`/`device_id` เมื่อมี
- room: `room`, `fullName`, `group`, `setpoint_group`, `coils`
- record: `timestamp`, `_id`/`id`

## สิทธิ์และข้อมูล

- รายการหน้า Dashboard มาจาก `available_rooms` แล้วกรองด้วย `room_permission`
- JWT claim `level: "Administrator"` ใช้เปิดฟีเจอร์ใน UI เช่น users/setpoint/defrost/log/chart edit
- Room metadata ใน `src/data/monitoring.js` เป็น fallback/label/preset ไม่ใช่แหล่งรายชื่อห้องหลัก
- Gallery เก็บใน IndexedDB ของ browser ไม่ได้ส่งไป backend
- ค่าจำลอง Defrost อาจใช้ในหน้าจัดการเมื่อไม่มีข้อมูล API ตามพฤติกรรม component; ต้องดูว่า action จริงส่งไป backend หรือเป็นจำลองในหน้าจอ

## โครงสร้าง

```text
src/
├── App.jsx
├── main.jsx
├── components/
├── data/monitoring.js
├── hooks/
└── lib/
    ├── auth.js
    ├── configuration.js
    ├── telemetry.js
    ├── chartData.js
    ├── roomSetpoints.js
    ├── defrostSettings.js
    ├── systemLogs.js
    ├── exportCsv.js
    └── imageGallery.js
```

ดู [DESIGN.md](./DESIGN.md) สำหรับสถาปัตยกรรม UI
