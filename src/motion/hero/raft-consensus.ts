import {
  drawBackdrop,
  drawCornerMeta,
  easeInOut,
  fontMono,
  formatLabel,
  hexToRgba,
  lerp,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

/**
 * A-class Hero Scene 05: Raft Consensus (Leader Election & Log Replication)
 * 5-node cluster cycling smoothly through:
 * 1. Election Timeout -> Candidate
 * 2. RequestVote RPC & Majority Quorum (3/5)
 * 3. Leader Elected -> AppendEntries Log Replication
 * 4. Majority ACK -> Log Committed
 */
export const raftConsensusScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const stage = t < 0.25 ? 0 : t < 0.5 ? 1 : t < 0.78 ? 2 : 3;
  const stageZh = ['1. 任期超时发起选举', '2. 多数派投票当选', '3. Leader 复制日志', '4. 多数确认提交'];
  const stageEn = ['1. ELECTION TIMEOUT', '2. QUORUM VOTES (3/5)', '3. APPEND ENTRIES', '4. COMMITTED'];
  drawCornerMeta(s, 'Raft 共识协议', 'RAFT CONSENSUS', formatLabel(stageZh[stage], stageEn[stage], labels));

  const cx = width * 0.5;
  const cy = height * 0.56;
  const r = Math.min(width, height) * 0.31;

  // 5 nodes arranged in a pentagon; Node 0 at top becomes Candidate -> Leader
  const nodes = [0, 1, 2, 3, 4].map((i) => {
    const a = -Math.PI * 0.5 + (i / 5) * Math.PI * 2;
    return {
      id: `S${i + 1}`,
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
    };
  });

  // Faint cluster mesh links from S1 to S2..S5
  ctx.save();
  for (let i = 1; i < 5; i++) {
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    ctx.lineTo(nodes[i].x, nodes[i].y);
    ctx.stroke();
  }

  // Animated RPC messages depending on stage
  if (stage === 0) {
    // Election timeout arc filling around S1
    const p = t / 0.25;
    withGlow(ctx, theme, theme.warn, () => {
      ctx.strokeStyle = theme.warn;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(nodes[0].x, nodes[0].y, 20, -Math.PI * 0.5, -Math.PI * 0.5 + p * Math.PI * 2);
      ctx.stroke();
    }, 10);
  } else if (stage === 1) {
    // RequestVote & VoteGranted packets between S1 and S2..S4
    const p = easeInOut((t - 0.25) / 0.25);
    for (let i = 1; i < 5; i++) {
      const forward = p < 0.5;
      const u = forward ? p * 2 : (p - 0.5) * 2;
      const px = forward ? lerp(nodes[0].x, nodes[i].x, u) : lerp(nodes[i].x, nodes[0].x, u);
      const py = forward ? lerp(nodes[0].y, nodes[i].y, u) : lerp(nodes[i].y, nodes[0].y, u);
      const col = forward ? theme.warn : theme.accent;
      withGlow(ctx, theme, col, () => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }, 10);
    }
  } else if (stage === 2) {
    // Leader S1 replicates AppendEntries log entry to all followers
    const p = easeInOut((t - 0.5) / 0.28);
    for (let i = 1; i < 5; i++) {
      const px = lerp(nodes[0].x, nodes[i].x, p);
      const py = lerp(nodes[0].y, nodes[i].y, p);
      withGlow(ctx, theme, theme.accent, () => {
        ctx.strokeStyle = hexToRgba(theme.accent, 0.45);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(nodes[0].x, nodes[0].y);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = theme.accent;
        ctx.fillRect(px - 4, py - 4, 8, 8);
      }, 10);
    }
  } else {
    // Majority commit pulse radiating cleanly and settling back
    const p = easeInOut((t - 0.78) / 0.22);
    ctx.strokeStyle = hexToRgba(theme.accent, (1 - p) * 0.7);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (0.35 + p * 0.75), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Draw the 5 cluster nodes with mini log slots
  nodes.forEach((n, idx) => {
    const isLeader = idx === 0 && stage >= 2;
    const isCandidate = idx === 0 && stage === 1;
    const committed = stage === 3 || (idx === 0 && stage >= 2);
    const stroke = isLeader ? theme.accent : isCandidate ? theme.warn : committed ? theme.accent : theme.lineStrong;

    const drawNode = () => {
      ctx.fillStyle = isLeader ? theme.accentSoft : theme.surface;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isLeader || isCandidate ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(n.x, n.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };
    if (isLeader || isCandidate) withGlow(ctx, theme, stroke, drawNode, 12);
    else drawNode();

    ctx.font = fontMono(9, 600);
    ctx.fillStyle = isLeader ? theme.accent : theme.text1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.id, n.x, n.y);

    // Role tag on S1
    if (idx === 0) {
      ctx.font = fontMono(8, 500);
      ctx.fillStyle = isLeader ? theme.accent : theme.warn;
      ctx.fillText(
        isLeader
          ? formatLabel('领导者', 'LEADER', labels)
          : isCandidate
            ? formatLabel('候选者', 'CANDIDATE', labels)
            : formatLabel('跟随者', 'FOLLOWER', labels),
        n.x,
        n.y - 22
      );
    }

    // Mini 3-slot replicated log strip below each node
    for (let slot = 0; slot < 3; slot++) {
      const filled = slot < 2 || (slot === 2 && (idx === 0 ? stage >= 2 : stage === 3));
      const sx = n.x - 13 + slot * 9;
      const sy = n.y + 18;
      ctx.fillStyle = filled ? (slot === 2 ? theme.accent : hexToRgba(theme.text2, 0.45)) : 'transparent';
      ctx.strokeStyle = filled ? theme.accent : theme.line;
      ctx.lineWidth = 0.8;
      ctx.fillRect(sx, sy, 7, 5);
      ctx.strokeRect(sx, sy, 7, 5);
    }
  });
  ctx.restore();
};
