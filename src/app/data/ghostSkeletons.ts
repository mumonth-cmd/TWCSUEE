// Reference (ghost) skeleton landmarks for each shooting mode.
// Coordinates are in MediaPipe normalized space: x/y ∈ [0, 1], origin = top-left of video frame.
// With mirror=true (default), the canvas CSS is scaleX(-1), so landmarks appear flipped horizontally.
// These poses are designed to look correct in the default mirror view.

export type GhostPt = { x: number; y: number; z: number };

/** Build all 33 MediaPipe landmarks from only the key body points.
 *  Unspecified indices fall back to their neighbour or (0.5, 0.5). */
function makePose(key: Partial<Record<number, [number, number]>>): GhostPt[] {
  const pts: GhostPt[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0 }));

  for (const [k, v] of Object.entries(key)) {
    pts[Number(k)] = { x: v![0], y: v![1], z: 0 };
  }

  // Spread face detail near nose (0)
  const n = pts[0];
  const faceOffsets: [number, number][] = [
    [-0.03, -0.01], [-0.05, 0.0], [-0.06, 0.01], [-0.06, 0.02],   // 1-4 left side
    [0.03, -0.01],  [0.05, 0.0],  [0.06, 0.01],  [0.06, 0.02],    // 5-8 right side
    [-0.02, 0.02],  [0.02, 0.02],                                   // 9-10 mouth
  ];
  faceOffsets.forEach(([dx, dy], i) => {
    pts[i + 1] = { x: Math.max(0, Math.min(1, n.x + dx)), y: Math.max(0, Math.min(1, n.y + dy)), z: 0 };
  });

  // Hand detail near wrists (15=left, 16=right)
  const lw = pts[15], rw = pts[16];
  for (const i of [17, 19, 21]) pts[i] = { ...lw };
  for (const i of [18, 20, 22]) pts[i] = { ...rw };

  // Foot detail near ankles (27=left, 28=right)
  const la = pts[27], ra = pts[28];
  for (const i of [29, 31]) pts[i] = { ...la };
  for (const i of [30, 32]) pts[i] = { ...ra };

  return pts;
}

// ─── Pose definitions ──────────────────────────────────────────
// Coordinates are in video (pre-mirror) space.
// In mirror mode the image flips horizontally, so x=0.15 appears on the right side of screen.

/** 立射側面: Standing, side profile, rifle arm extended forward */
const STANDING_SIDE = makePose({
  0:  [0.50, 0.10],   // nose
  11: [0.47, 0.26],   // left shoulder
  12: [0.53, 0.26],   // right shoulder
  13: [0.68, 0.31],   // left elbow  — stock arm tucked (appears on left of mirror)
  14: [0.20, 0.30],   // right elbow — rifle arm forward (appears on right of mirror)
  15: [0.72, 0.38],   // left wrist  — holding stock
  16: [0.07, 0.32],   // right wrist — gripping front of rifle, fully extended
  23: [0.47, 0.54],   // left hip
  24: [0.53, 0.54],   // right hip
  25: [0.47, 0.72],   // left knee
  26: [0.53, 0.72],   // right knee
  27: [0.47, 0.90],   // left ankle
  28: [0.53, 0.90],   // right ankle
});

/** 立射正面: Standing, pistol raised to eye/head level */
const STANDING_HEAD = makePose({
  0:  [0.50, 0.10],
  11: [0.40, 0.27],
  12: [0.60, 0.27],
  13: [0.42, 0.18],   // left elbow raised
  14: [0.58, 0.18],   // right elbow raised
  15: [0.47, 0.11],   // left wrist at eye level
  16: [0.53, 0.11],   // right wrist at eye level (pistol sight line)
  23: [0.42, 0.54],
  24: [0.58, 0.54],
  25: [0.42, 0.72],
  26: [0.58, 0.72],
  27: [0.42, 0.90],
  28: [0.58, 0.90],
});

/** 跪射側面: Kneeling, side profile, rifle arm extended */
const KNEELING_SIDE = makePose({
  0:  [0.50, 0.20],
  11: [0.47, 0.36],
  12: [0.53, 0.36],
  13: [0.68, 0.41],   // stock arm
  14: [0.20, 0.40],   // rifle arm extended
  15: [0.72, 0.48],
  16: [0.07, 0.42],   // wrist fully forward
  23: [0.47, 0.60],
  24: [0.53, 0.60],
  25: [0.40, 0.80],   // front knee up
  26: [0.62, 0.76],   // rear knee down
  27: [0.32, 0.91],
  28: [0.68, 0.88],
});

/** 跪射正面: Kneeling, pistol raised */
const KNEELING_HEAD = makePose({
  0:  [0.50, 0.20],
  11: [0.40, 0.36],
  12: [0.60, 0.36],
  13: [0.42, 0.27],
  14: [0.58, 0.27],
  15: [0.46, 0.20],
  16: [0.54, 0.20],
  23: [0.42, 0.60],
  24: [0.58, 0.60],
  25: [0.38, 0.80],
  26: [0.62, 0.76],
  27: [0.30, 0.91],
  28: [0.70, 0.88],
});

/** 臥射: Prone position, body horizontal, head left, feet right */
const PRONE = makePose({
  0:  [0.82, 0.50],   // nose (left of screen after mirror = right of video)
  11: [0.68, 0.50],   // left shoulder
  12: [0.62, 0.55],   // right shoulder
  13: [0.88, 0.44],   // left elbow (rifle arm forward)
  14: [0.83, 0.47],   // right elbow
  15: [0.96, 0.41],   // left wrist (fully forward)
  16: [0.92, 0.44],   // right wrist
  23: [0.42, 0.54],   // left hip
  24: [0.37, 0.58],   // right hip
  25: [0.25, 0.55],   // left knee
  26: [0.22, 0.60],   // right knee
  27: [0.10, 0.57],   // left ankle
  28: [0.08, 0.62],   // right ankle
});

// ─── Export map ─────────────────────────────────────────────────
export const GHOST_SKELETONS: Record<string, GhostPt[]> = {
  '立射側面': STANDING_SIDE,
  '立射正面': STANDING_HEAD,
  '跪射側面': KNEELING_SIDE,
  '跪射正面': KNEELING_HEAD,
  '臥射':     PRONE,
};
