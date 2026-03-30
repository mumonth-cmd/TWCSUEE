import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import { Client as SshClient } from 'ssh2';
import net from 'net';
import { v4 as uuidv4 } from 'uuid';
import 'dotenv/config';

const app  = express();
const PORT = 3001;
app.use(cors());
app.use(express.json());

// ── 本機 MySQL ────────────────────────────────────────────────
const pool = mysql.createPool({
  host:     process.env.DB_HOST || 'localhost',
  port:     process.env.DB_PORT || 3306,
  user:     process.env.DB_USER || 'root',
  password: process.env.DB_PASS || 'root',
  database: process.env.DB_NAME || 'motiontrack',
  waitForConnections: true,
  connectionLimit: 10,
});

// ── 遠端連線（透過 SSH tunnel 建立後填入）────────────────────
let remotePool    = null;
let syncStatus    = 'disconnected';
let tunnelServer  = null;
let reconnectTimer = null;

function scheduleReconnect(delaySec = 15) {
  if (reconnectTimer) return; // 已有排程，不重複
  remotePool   = null;
  syncStatus   = 'disconnected';
  tunnelServer?.close();
  tunnelServer = null;
  console.log(`[ssh] ${delaySec} 秒後重新連線…`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectSSH();
  }, delaySec * 1000);
}

// ── SSH Tunnel ────────────────────────────────────────────────
async function connectSSH() {
  syncStatus = 'connecting';
  return new Promise((resolve) => {
    const client = new SshClient();

    const server = net.createServer((socket) => {
      client.forwardOut('127.0.0.1', 0, '127.0.0.1', 3306, (err, stream) => {
        if (err) { socket.destroy(); return; }
        socket.pipe(stream).pipe(socket);
        // 處理 tunnel 內的 socket 錯誤（ECONNRESET 常發生在此）
        socket.on('error', () => socket.destroy());
        stream.on('error', () => socket.destroy());
      });
    });

    server.listen(0, '127.0.0.1', () => {
      const localPort = server.address().port;

      client.on('ready', async () => {
        console.log('[ssh] 連線成功');
        tunnelServer = server;

        // 先不指定 database，建立後再切換
        const initPool = mysql.createPool({
          host: '127.0.0.1', port: localPort,
          user: process.env.REMOTE_DB_USER || 'joemin',
          password: process.env.REMOTE_DB_PASS,
          waitForConnections: true, connectionLimit: 2, connectTimeout: 10000,
        });
        const dbName = process.env.REMOTE_DB_NAME || 'motiontrack';
        const ic = await initPool.getConnection();
        await ic.execute(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        ic.release();
        await initPool.end();

        remotePool = mysql.createPool({
          host:     '127.0.0.1',
          port:     localPort,
          user:     process.env.REMOTE_DB_USER || 'joemin',
          password: process.env.REMOTE_DB_PASS,
          database: dbName,
          waitForConnections: true,
          connectionLimit:    5,
          connectTimeout:     10000,
        });

        try {
          await initRemoteDB();
          syncStatus = 'connected';
          console.log('[sync] 遠端 DB 已就緒，開始同步…');
          await syncAll();
        } catch (e) {
          console.error('[sync] 初始化遠端 DB 失敗:', e.message);
          syncStatus = 'error';
          scheduleReconnect(15);
        }
        resolve();
      });

      // SSH 層級錯誤（含 ECONNRESET）
      client.on('error', (err) => {
        console.warn('[ssh] 連線失敗:', err.message);
        server.close();
        scheduleReconnect(err.code === 'ECONNRESET' ? 10 : 30);
        resolve(); // 不阻斷本機運作
      });

      // 對端正常關閉
      client.on('close', (hadError) => {
        if (syncStatus === 'connected' || syncStatus === 'connecting') {
          console.warn('[ssh] 連線關閉' + (hadError ? '（含錯誤）' : '') + '，自動重試');
          scheduleReconnect(15);
        }
      });

      client.connect({
        host:       process.env.SSH_HOST,
        port:       parseInt(process.env.SSH_PORT) || 22,
        username:   process.env.SSH_USER,
        password:   process.env.SSH_PASS,
        keepaliveInterval: 10000,   // 每 10 秒送 keepalive
        keepaliveCountMax: 3,       // 3 次無回應後斷線並觸發 close
      });
    });

    server.on('error', (err) => {
      console.warn('[ssh] tunnel server 錯誤:', err.message);
      scheduleReconnect(15);
      resolve();
    });
  });
}

// ── 建立本機資料表 ────────────────────────────────────────────
async function initDB() {
  const conn = await pool.getConnection();
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_no     VARCHAR(20)  NOT NULL UNIQUE,
      card_no     CHAR(10)     NOT NULL UNIQUE,
      name        VARCHAR(50)  NOT NULL,
      gender      CHAR(1)      NOT NULL,
      birthday    DATE         NOT NULL,
      height_cm   DECIMAL(5,1) NOT NULL,
      weight_kg   DECIMAL(5,1) NOT NULL,
      bmi         DECIMAL(4,1),
      note        TEXT,
      group_id    INT UNSIGNED NULL,
      updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS \`groups\` (
      id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name       VARCHAR(100) NOT NULL UNIQUE,
      updated_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      sync_id       CHAR(36)     NOT NULL UNIQUE,
      user_no       VARCHAR(20)  NOT NULL,
      training_type VARCHAR(10)  NOT NULL,
      mode          VARCHAR(50)  NOT NULL,
      session_type  VARCHAR(10)  NOT NULL,
      rep_count     SMALLINT UNSIGNED DEFAULT 0,
      duration_sec  SMALLINT UNSIGNED DEFAULT 0,
      recorded_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_user_no (user_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  // 欄位 migration（若舊表缺欄位）
  for (const sql of [
    'ALTER TABLE users ADD COLUMN group_id    INT UNSIGNED NULL',
    'ALTER TABLE users ADD COLUMN updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    'ALTER TABLE `groups` ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    'ALTER TABLE sessions ADD COLUMN sync_id  CHAR(36) NULL',
  ]) {
    try { await conn.execute(sql); } catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e; }
  }
  // 補填舊 sessions 的 sync_id
  await conn.execute(`UPDATE sessions SET sync_id = UUID() WHERE sync_id IS NULL`);
  conn.release();
  console.log('[db] 本機資料表就緒');
}

// ── 建立遠端資料表（相同結構）────────────────────────────────
async function initRemoteDB() {
  const conn = await remotePool.getConnection();
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_no     VARCHAR(20)  NOT NULL UNIQUE,
      card_no     CHAR(10)     NOT NULL UNIQUE,
      name        VARCHAR(50)  NOT NULL,
      gender      CHAR(1)      NOT NULL,
      birthday    DATE         NOT NULL,
      height_cm   DECIMAL(5,1) NOT NULL,
      weight_kg   DECIMAL(5,1) NOT NULL,
      bmi         DECIMAL(4,1),
      note        TEXT,
      group_id    INT UNSIGNED NULL,
      updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS \`groups\` (
      id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name       VARCHAR(100) NOT NULL UNIQUE,
      updated_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      sync_id       CHAR(36)     NOT NULL UNIQUE,
      user_no       VARCHAR(20)  NOT NULL,
      training_type VARCHAR(10)  NOT NULL,
      mode          VARCHAR(50)  NOT NULL,
      session_type  VARCHAR(10)  NOT NULL,
      rep_count     SMALLINT UNSIGNED DEFAULT 0,
      duration_sec  SMALLINT UNSIGNED DEFAULT 0,
      recorded_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_user_no (user_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  for (const sql of [
    'ALTER TABLE users ADD COLUMN group_id    INT UNSIGNED NULL',
    'ALTER TABLE users ADD COLUMN updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    'ALTER TABLE `groups` ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    'ALTER TABLE sessions ADD COLUMN sync_id  CHAR(36) NULL',
  ]) {
    try { await conn.execute(sql); } catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e; }
  }
  await conn.execute(`UPDATE sessions SET sync_id = UUID() WHERE sync_id IS NULL`);
  conn.release();
  console.log('[db] 遠端資料表就緒');
}

// ── 取得或建立群組 ID（依名稱）──────────────────────────────
async function getOrCreateGroupId(targetPool, groupName) {
  if (!groupName) return null;
  const [rows] = await targetPool.execute('SELECT id FROM `groups` WHERE name = ?', [groupName]);
  if (rows.length) return rows[0].id;
  const [result] = await targetPool.execute('INSERT IGNORE INTO `groups` (name) VALUES (?)', [groupName]);
  return result.insertId || null;
}

// ── 同步群組（雙向，依 name 合併）───────────────────────────
async function syncGroups() {
  const [local]  = await pool.execute('SELECT name, updated_at FROM `groups`');
  const [remote] = await remotePool.execute('SELECT name, updated_at FROM `groups`');

  const localMap  = new Map(local.map(g  => [g.name, g]));
  const remoteMap = new Map(remote.map(g => [g.name, g]));

  // Local → Remote
  for (const g of local) {
    if (!remoteMap.has(g.name)) {
      await remotePool.execute('INSERT IGNORE INTO `groups` (name) VALUES (?)', [g.name]);
    }
  }
  // Remote → Local
  for (const g of remote) {
    if (!localMap.has(g.name)) {
      await pool.execute('INSERT IGNORE INTO `groups` (name) VALUES (?)', [g.name]);
    }
  }
}

// ── 同步使用者（雙向，依 user_no 合併，updated_at 決勝）────
async function syncUsers() {
  const [local]  = await pool.execute(`
    SELECT u.*, g.name AS group_name FROM users u LEFT JOIN \`groups\` g ON g.id = u.group_id
  `);
  const [remote] = await remotePool.execute(`
    SELECT u.*, g.name AS group_name FROM users u LEFT JOIN \`groups\` g ON g.id = u.group_id
  `);

  const localMap  = new Map(local.map(u  => [u.user_no, u]));
  const remoteMap = new Map(remote.map(u => [u.user_no, u]));

  // Local → Remote
  for (const u of local) {
    const rv = remoteMap.get(u.user_no);
    const groupId = await getOrCreateGroupId(remotePool, u.group_name);
    if (!rv) {
      await remotePool.execute(
        `INSERT IGNORE INTO users (user_no,card_no,name,gender,birthday,height_cm,weight_kg,bmi,note,group_id,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [u.user_no,u.card_no,u.name,u.gender,u.birthday,u.height_cm,u.weight_kg,u.bmi,u.note,groupId,u.updated_at]
      );
    } else if (new Date(u.updated_at) > new Date(rv.updated_at)) {
      await remotePool.execute(
        `UPDATE users SET card_no=?,name=?,gender=?,birthday=?,height_cm=?,weight_kg=?,bmi=?,note=?,group_id=?,updated_at=?
         WHERE user_no=?`,
        [u.card_no,u.name,u.gender,u.birthday,u.height_cm,u.weight_kg,u.bmi,u.note,groupId,u.updated_at,u.user_no]
      );
    }
  }

  // Remote → Local
  for (const u of remote) {
    const lv = localMap.get(u.user_no);
    const groupId = await getOrCreateGroupId(pool, u.group_name);
    if (!lv) {
      await pool.execute(
        `INSERT IGNORE INTO users (user_no,card_no,name,gender,birthday,height_cm,weight_kg,bmi,note,group_id,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [u.user_no,u.card_no,u.name,u.gender,u.birthday,u.height_cm,u.weight_kg,u.bmi,u.note,groupId,u.updated_at]
      );
    } else if (new Date(u.updated_at) > new Date(lv.updated_at)) {
      await pool.execute(
        `UPDATE users SET card_no=?,name=?,gender=?,birthday=?,height_cm=?,weight_kg=?,bmi=?,note=?,group_id=?,updated_at=?
         WHERE user_no=?`,
        [u.card_no,u.name,u.gender,u.birthday,u.height_cm,u.weight_kg,u.bmi,u.note,groupId,u.updated_at,u.user_no]
      );
    }
  }
}

// ── 同步訓練紀錄（雙向 append，依 sync_id 去重）────────────
async function syncSessions() {
  const [localIds]  = await pool.execute('SELECT sync_id FROM sessions');
  const [remoteIds] = await remotePool.execute('SELECT sync_id FROM sessions');

  const localSet  = new Set(localIds.map(r  => r.sync_id));
  const remoteSet = new Set(remoteIds.map(r => r.sync_id));

  // Local → Remote（push missing）
  const toRemote = [...localSet].filter(id => !remoteSet.has(id));
  if (toRemote.length) {
    const placeholders = toRemote.map(() => '?').join(',');
    const [rows] = await pool.execute(
      `SELECT * FROM sessions WHERE sync_id IN (${placeholders})`, toRemote
    );
    for (const s of rows) {
      await remotePool.execute(
        `INSERT IGNORE INTO sessions (sync_id,user_no,training_type,mode,session_type,rep_count,duration_sec,recorded_at)
         VALUES (?,?,?,?,?,?,?,?)`,
        [s.sync_id,s.user_no,s.training_type,s.mode,s.session_type,s.rep_count,s.duration_sec,s.recorded_at]
      );
    }
  }

  // Remote → Local（pull missing）
  const toLocal = [...remoteSet].filter(id => !localSet.has(id));
  if (toLocal.length) {
    const placeholders = toLocal.map(() => '?').join(',');
    const [rows] = await remotePool.execute(
      `SELECT * FROM sessions WHERE sync_id IN (${placeholders})`, toLocal
    );
    for (const s of rows) {
      await pool.execute(
        `INSERT IGNORE INTO sessions (sync_id,user_no,training_type,mode,session_type,rep_count,duration_sec,recorded_at)
         VALUES (?,?,?,?,?,?,?,?)`,
        [s.sync_id,s.user_no,s.training_type,s.mode,s.session_type,s.rep_count,s.duration_sec,s.recorded_at]
      );
    }
  }
}

// ── 完整雙向同步 ─────────────────────────────────────────────
async function syncAll() {
  if (!remotePool) return;
  try {
    await syncGroups();
    await syncUsers();
    await syncSessions();
    console.log('[sync]', new Date().toLocaleTimeString(), '同步完成');
  } catch (e) {
    console.error('[sync] 同步失敗:', e.message);
  }
}

// 每 60 秒背景同步
setInterval(syncAll, 60_000);

// ── GET /api/sync-status  查詢同步狀態 ───────────────────────
app.get('/api/sync-status', (_req, res) => {
  res.json({ status: syncStatus });
});

// ── POST /api/users ──────────────────────────────────────────
app.post('/api/users', async (req, res) => {
  const { user_no, card_no, name, gender, birthday, height_cm, weight_kg, bmi, note } = req.body;
  if (!user_no || !card_no || !name || !gender || !birthday || !height_cm || !weight_kg)
    return res.status(400).json({ error: '缺少必填欄位' });
  if (!/^\d{10}$/.test(card_no))
    return res.status(400).json({ error: '卡號須為 10 碼數字' });
  try {
    const [result] = await pool.execute(
      `INSERT INTO users (user_no,card_no,name,gender,birthday,height_cm,weight_kg,bmi,note)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [user_no,card_no,name,gender,birthday,height_cm,weight_kg,bmi||null,note||null]
    );
    res.status(201).json({ id: result.insertId, card_no });
    syncAll();
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      const field = err.message.includes('card_no') ? '卡號' : '編號';
      return res.status(409).json({ error: `${field} 已存在` });
    }
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── GET /api/users ───────────────────────────────────────────
app.get('/api/users', async (_req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT u.id,u.user_no,u.card_no,u.name,u.gender,u.birthday,
              u.height_cm,u.weight_kg,u.bmi,u.note,u.group_id,
              g.name AS group_name,u.created_at,u.updated_at
       FROM users u LEFT JOIN \`groups\` g ON g.id = u.group_id
       ORDER BY u.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── PUT /api/users/:user_no ──────────────────────────────────
app.put('/api/users/:user_no', async (req, res) => {
  const { user_no } = req.params;
  const { card_no, name, gender, birthday, height_cm, weight_kg, bmi, note } = req.body;
  if (!card_no || !name || !gender || !birthday || !height_cm || !weight_kg)
    return res.status(400).json({ error: '缺少必填欄位' });
  if (!/^\d{10}$/.test(card_no))
    return res.status(400).json({ error: '卡號須為 10 碼數字' });
  try {
    const [result] = await pool.execute(
      `UPDATE users SET card_no=?,name=?,gender=?,birthday=?,height_cm=?,weight_kg=?,bmi=?,note=? WHERE user_no=?`,
      [card_no,name,gender,birthday,height_cm,weight_kg,bmi||null,note||null,user_no]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: '使用者不存在' });
    res.json({ ok: true });
    syncAll();
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: '卡號已存在' });
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── DELETE /api/users/:user_no ───────────────────────────────
app.delete('/api/users/:user_no', async (req, res) => {
  try {
    const [result] = await pool.execute('DELETE FROM users WHERE user_no = ?', [req.params.user_no]);
    if (result.affectedRows === 0) return res.status(404).json({ error: '使用者不存在' });
    res.json({ ok: true });
    syncAll();
  } catch (err) {
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── GET /api/groups ──────────────────────────────────────────
app.get('/api/groups', async (_req, res) => {
  try {
    const [rows] = await pool.execute('SELECT id, name FROM `groups` ORDER BY name');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── POST /api/groups ─────────────────────────────────────────
app.post('/api/groups', async (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: '請填寫群組名稱' });
  try {
    const [result] = await pool.execute('INSERT INTO `groups` (name) VALUES (?)', [name.trim()]);
    res.status(201).json({ id: result.insertId, name: name.trim() });
    syncAll();
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: '群組名稱已存在' });
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── DELETE /api/groups/:id ───────────────────────────────────
app.delete('/api/groups/:id', async (req, res) => {
  try {
    await pool.execute('UPDATE users SET group_id = NULL WHERE group_id = ?', [req.params.id]);
    const [result] = await pool.execute('DELETE FROM `groups` WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: '群組不存在' });
    res.json({ ok: true });
    syncAll();
  } catch (err) {
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── PATCH /api/users/:user_no/group ─────────────────────────
app.patch('/api/users/:user_no/group', async (req, res) => {
  const { group_id } = req.body;
  try {
    await pool.execute('UPDATE users SET group_id = ? WHERE user_no = ?',
      [group_id || null, req.params.user_no]);
    res.json({ ok: true });
    syncAll();
  } catch (err) {
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── POST /api/sessions ───────────────────────────────────────
app.post('/api/sessions', async (req, res) => {
  const { user_no, training_type, mode, session_type, rep_count, duration_sec } = req.body;
  if (!user_no || !training_type || !mode || !session_type)
    return res.status(400).json({ error: '缺少必填欄位' });
  const sync_id = uuidv4();
  try {
    const [result] = await pool.execute(
      `INSERT INTO sessions (sync_id,user_no,training_type,mode,session_type,rep_count,duration_sec)
       VALUES (?,?,?,?,?,?,?)`,
      [sync_id,user_no,training_type,mode,session_type,rep_count||0,duration_sec||0]
    );
    res.status(201).json({ id: result.insertId });
    syncAll();
  } catch (err) {
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── GET /api/sessions ────────────────────────────────────────
app.get('/api/sessions', async (req, res) => {
  const { user_no, limit = '200' } = req.query;
  try {
    let q = `SELECT s.id,s.user_no,u.name,s.training_type,s.mode,s.session_type,
                    s.rep_count,s.duration_sec,s.recorded_at
             FROM sessions s LEFT JOIN users u ON u.user_no = s.user_no`;
    const params = [];
    if (user_no) { q += ' WHERE s.user_no = ?'; params.push(user_no); }
    q += ' ORDER BY s.recorded_at DESC LIMIT ?';
    params.push(parseInt(limit));
    const [rows] = await pool.execute(q, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// ── 角度計算 ─────────────────────────────────────────────────
function calcAngle(a, b, c) {
  const BA = { x: a.x - b.x, y: a.y - b.y };
  const BC = { x: c.x - b.x, y: c.y - b.y };
  const dot = BA.x * BC.x + BA.y * BC.y;
  const mag = Math.sqrt((BA.x**2 + BA.y**2) * (BC.x**2 + BC.y**2));
  if (mag === 0) return 0;
  return Math.round(Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180 / Math.PI);
}

app.post('/api/angles', (req, res) => {
  const { landmarks: lm } = req.body;
  if (!lm || lm.length < 33) return res.status(400).json({ error: 'Invalid landmarks' });
  res.json({
    left:  { shoulder: calcAngle(lm[23],lm[11],lm[13]), elbow: calcAngle(lm[11],lm[13],lm[15]),
              hip: calcAngle(lm[11],lm[23],lm[25]), knee: calcAngle(lm[23],lm[25],lm[27]),
              ankle: calcAngle(lm[25],lm[27],lm[31]) },
    right: { shoulder: calcAngle(lm[24],lm[12],lm[14]), elbow: calcAngle(lm[12],lm[14],lm[16]),
              hip: calcAngle(lm[12],lm[24],lm[26]), knee: calcAngle(lm[24],lm[26],lm[28]),
              ankle: calcAngle(lm[26],lm[28],lm[32]) },
  });
});

// ── 啟動 ─────────────────────────────────────────────────────
app.listen(PORT, async () => {
  console.log(`[server] API 運行於 http://localhost:${PORT}`);
  await initDB();
  connectSSH(); // 非同步建立 SSH，不阻斷啟動
});