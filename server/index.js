import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

/**
 * Calculate the angle (degrees) at vertex B formed by points A → B → C.
 */
function calcAngle(a, b, c) {
  const BA = { x: a.x - b.x, y: a.y - b.y };
  const BC = { x: c.x - b.x, y: c.y - b.y };
  const dot = BA.x * BC.x + BA.y * BC.y;
  const magBA = Math.sqrt(BA.x * BA.x + BA.y * BA.y);
  const magBC = Math.sqrt(BC.x * BC.x + BC.y * BC.y);
  if (magBA === 0 || magBC === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (magBA * magBC)));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

/**
 * POST /api/angles
 * Body: { landmarks: Array<{ x, y, z }> }  (33 MediaPipe pose landmarks)
 * Response: { left: Angles, right: Angles }
 *
 * MediaPipe landmark indices used:
 *   11=L_shoulder, 12=R_shoulder
 *   13=L_elbow,    14=R_elbow
 *   15=L_wrist,    16=R_wrist
 *   23=L_hip,      24=R_hip
 *   25=L_knee,     26=R_knee
 *   27=L_ankle,    28=R_ankle
 *   31=L_foot,     32=R_foot
 */
app.post('/api/angles', (req, res) => {
  const { landmarks } = req.body;

  if (!landmarks || landmarks.length < 33) {
    return res.status(400).json({ error: 'Invalid landmarks data' });
  }

  const lm = landmarks;

  const left = {
    shoulder: calcAngle(lm[23], lm[11], lm[13]), // hip → shoulder → elbow
    elbow:    calcAngle(lm[11], lm[13], lm[15]), // shoulder → elbow → wrist
    hip:      calcAngle(lm[11], lm[23], lm[25]), // shoulder → hip → knee
    knee:     calcAngle(lm[23], lm[25], lm[27]), // hip → knee → ankle
    ankle:    calcAngle(lm[25], lm[27], lm[31]), // knee → ankle → foot
  };

  const right = {
    shoulder: calcAngle(lm[24], lm[12], lm[14]),
    elbow:    calcAngle(lm[12], lm[14], lm[16]),
    hip:      calcAngle(lm[12], lm[24], lm[26]),
    knee:     calcAngle(lm[24], lm[26], lm[28]),
    ankle:    calcAngle(lm[26], lm[28], lm[32]),
  };

  res.json({ left, right });
});

app.listen(PORT, () => {
  console.log(`[server] Angle calculation API running at http://localhost:${PORT}`);
});
