# MotionTrack — 即時姿態分析訓練系統

即時多功能姿態追蹤系統，使用 MediaPipe 偵測關節座標，支援射擊姿勢訓練、基礎體能訓練與長照／銀髮訓練，並提供預設骨架比對、動作引導計次、計時器與活動紀錄功能。

原始 Figma 設計稿：https://www.figma.com/design/ogJBchiaoAO4GKZuhipJo8/MediaPipe-integration

---

## 功能

### 🎯 射擊姿勢訓練
- 五種模式：**立射側面、立射正面、跪射側面、跪射正面、臥射**
- 即時關節角度監測（肩、肘、髖、膝、踝），超出範圍紅色警示
- **預設姿態骨架**：半透明藍色參考骨架即時疊加，協助對齊標準姿態

### 💪 基礎體能訓練
- 九種動作模式，支援自動次數計算與計時
  - 側平舉、肩推、深蹲、二頭彎舉、伏地挺身、壺鈴平舉（角度感測自動計次）
  - 平板撐高、握力訓練、仰臥彎腹（計時模式）
- **動作引導 Overlay**：畫面底部即時顯示動作相位（起始 ↓ / 完成 ✓ / 動作中 ↕）與提示文字

### 🏥 長照／銀髮訓練
- 八種適合銀髮族的動作，攝影機即時辨識
  - 坐站訓練、手臂上舉、手臂側平舉、原地踏步（自動計次）
  - 椅前微蹲、前彎伸展、踝關節活動、平衡站立（計時）
- 與體能訓練共用動作引導介面

### 📊 共通功能
- **單人姿態追蹤**：MediaPipe Pose Landmarker（GPU 加速，EMA 平滑濾波）
- **關節角度顯示**：後端 Express API 計算，顯示於畫面左右兩側
- **活動紀錄**：儲存每次訓練的人員、類型、模式、次數、時長，可查詢歷史記錄
- **人員管理**：卡號輸入（支援條碼掃描器），顯示姓名、編號、教官資訊
- **個人化設定**：骨架顏色、EMA 平滑度、角度警示範圍、自動鎖定等
- **資料同步**：本機 MySQL + SSH Tunnel 自動雙向同步至遠端資料庫（每 60 秒）
- **隱私保護**：影像處理完全在本機進行，不上傳至任何伺服器

---

## 安裝

### 1. 安裝依賴

```bash
npm install
```

### 2. 建立 MySQL 資料庫

後端使用 **MySQL 8.0+**。啟動前請確認資料庫服務已執行，並建立資料庫：

```sql
CREATE DATABASE motiontrack CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

資料表由後端啟動時**自動建立**，不需手動建立。

### 3. 設定環境變數

在專案根目錄建立 `.env`（參考以下範本）：

```env
# 本機 MySQL
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=your_password
DB_NAME=motiontrack

# 遠端 SSH（選填，不填則跳過遠端同步）
SSH_HOST=
SSH_PORT=22
SSH_USER=
SSH_PASS=

# 遠端 MySQL（透過 SSH Tunnel，選填）
REMOTE_DB_USER=
REMOTE_DB_PASS=
REMOTE_DB_NAME=motiontrack
```

> `.env` 已加入 `.gitignore`，不會被提交至 Git。

---

## 啟動

### 方式 A：一鍵啟動（建議）

雙擊專案根目錄的 `start.bat`，自動同時啟動後端與前端，並開啟瀏覽器。

### 方式 B：手動啟動

需要開啟**兩個終端**分別執行：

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

## 環境需求

| 項目 | 最低版本 |
|------|---------|
| Node.js | 18+ |
| MySQL | 8.0+ |
| Chrome | 110+（MediaPipe GPU 加速） |

---

## 專案結構

```
figma/
├── server/
│   └── index.js                   # Express 後端
│                                  #   POST /api/angles       — 計算關節角度
│                                  #   GET  /api/users        — 查詢人員
│                                  #   POST /api/users        — 新增人員
│                                  #   PUT  /api/users/:no    — 更新人員
│                                  #   DELETE /api/users/:no  — 刪除人員
│                                  #   GET  /api/groups       — 查詢群組
│                                  #   POST /api/groups       — 新增群組
│                                  #   POST /api/sessions     — 儲存訓練紀錄
│                                  #   GET  /api/sessions     — 查詢訓練紀錄
│                                  #   GET  /api/sync-status  — 遠端同步狀態
├── src/
│   ├── app/
│   │   ├── App.tsx                # 主應用：頁面路由、訓練狀態、活動紀錄
│   │   ├── data/
│   │   │   └── ghostSkeletons.ts  # 五種射擊模式預設骨架座標
│   │   └── components/
│   │       └── PoseEstimation.tsx # MediaPipe 姿態偵測、骨架渲染（含 ghost）
│   └── styles/
├── public/
│   ├── MotionTrack-使用者設定.html
│   └── MotionTrack-使用者資料創建.html
├── guidelines/
│   └── Guidelines.md
├── vite.config.ts                 # Vite 設定（含 /api proxy 至後端）
├── start.bat                      # 一鍵啟動腳本
├── .env                           # 環境變數（不提交至 Git）
└── package.json
```

---

## API

### `POST /api/angles`

接收 MediaPipe 33 個關節座標，回傳左右兩側關節角度。

**Request Body**
```json
{
  "landmarks": [{ "x": 0.5, "y": 0.3, "z": -0.1 }, "..."]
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

### `GET /api/users`

查詢所有人員資料（含群組名稱）。

### `POST /api/users`

新增人員。必填：`user_no`、`card_no`（10 碼數字）、`name`、`gender`、`birthday`、`height_cm`、`weight_kg`。

### `PUT /api/users/:user_no` / `DELETE /api/users/:user_no`

更新 ／ 刪除指定人員。

---

### `GET /api/groups` / `POST /api/groups` / `DELETE /api/groups/:id`

群組 CRUD。

---

### `POST /api/sessions`

儲存一筆訓練紀錄。

**Request Body**
```json
{
  "user_no": "A001",
  "training_type": "fitness",
  "mode": "深蹲",
  "session_type": "練習",
  "rep_count": 15,
  "duration_sec": 120
}
```

`training_type` 可為 `"fitness"` / `"shooting"` / `"elderly"`

### `GET /api/sessions?limit=200&user_no=A001`

查詢訓練紀錄（含人員姓名，依時間倒序）。

### `GET /api/sync-status`

查詢遠端資料庫同步狀態：`"connected"` / `"connecting"` / `"disconnected"` / `"error"`

---

## 資料庫 Schema

| 資料表 | 說明 |
|--------|------|
| `users` | 人員資料（編號、卡號、姓名、性別、生日、身高、體重、BMI、群組） |
| `groups` | 群組名稱 |
| `sessions` | 訓練紀錄（人員、訓練類型、模式、次數、時長、sync_id、時間戳記） |

> 雙向同步機制：本機每次儲存後立即同步，另每 60 秒全量同步一次。使用 `sync_id`（UUID）確保不重複。

---

## 指令一覽

| 指令 | 說明 |
|------|------|
| `npm install` | 安裝依賴 |
| `npm run dev` | 啟動前端開發伺服器 |
| `npm run server` | 啟動後端 API 伺服器 |
| `npm run build` | 建置正式版前端 |
