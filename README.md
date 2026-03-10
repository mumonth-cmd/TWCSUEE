# MotionTrack — 即時單人姿態估測

即時單人姿態追蹤系統，使用 MediaPipe 偵測關節座標，透過後端 API 計算關節角度，並顯示於畫面兩側。

原始 Figma 設計稿：https://www.figma.com/design/ogJBchiaoAO4GKZuhipJo8/MediaPipe-integration

---

## 功能

- **單人姿態追蹤**：MediaPipe Pose Landmarker（GPU 加速）
- **人員資訊顯示**：畫面頂部顯示從資料庫檢索的姓名與編號
- **射擊模式選擇**：五種模式按鈕，點選時高亮 — 立射側面、立射頭部、跪射側面、跪射頭部、臥射
- **關節角度計算**：後端 Express API 計算五個關節角度（肩、肘、髖、膝、踝），顯示於畫面左右兩側
- **隱私保護**：影像處理完全在本機進行，不上傳至任何伺服器

---

## 安裝

```bash
npm install
```

---

## 啟動

需要開啟**兩個終端**分別執行前端與後端：

**終端 1 — 後端 API 伺服器（port 3001）**
```bash
npm run server
```

**終端 2 — 前端開發伺服器（port 5173）**
```bash
npm run dev
```

啟動後開啟瀏覽器前往 [http://localhost:5173](http://localhost:5173)

---

## 專案結構

```
figma/
├── server/
│   └── index.js          # Express 後端，提供 POST /api/angles
├── src/
│   ├── app/
│   │   ├── App.tsx        # 主畫面：人員資訊、射擊模式按鈕、角度面板
│   │   └── components/
│   │       └── PoseEstimation.tsx  # MediaPipe 姿態偵測與渲染
│   └── styles/
├── vite.config.ts         # Vite 設定（含 /api proxy 至後端）
└── package.json
```

---

## API

### `POST /api/angles`

接收 MediaPipe 33 個關節座標，回傳左右兩側關節角度。

**Request Body**
```json
{
  "landmarks": [
    { "x": 0.5, "y": 0.3, "z": -0.1 },
    ...
  ]
}
```

**Response**
```json
{
  "left":  { "shoulder": 45, "elbow": 120, "hip": 170, "knee": 160, "ankle": 90 },
  "right": { "shoulder": 48, "elbow": 118, "hip": 168, "knee": 158, "ankle": 88 }
}
```

---

## 指令一覽

| 指令 | 說明 |
|------|------|
| `npm install` | 安裝依賴 |
| `npm run dev` | 啟動前端開發伺服器 |
| `npm run server` | 啟動後端 API 伺服器 |
| `npm run build` | 建置正式版前端 |
