/**
 * Reads WebRTC's own statistics into the few numbers that explain a poor picture (docs/live-video.md):
 * what the camera captures, each layer sent and why it was held back, what arrives, and the
 * connection it travels on. Nothing here identifies anyone: no names, tokens or addresses.
 */
export type RawStat = Record<string, unknown> & { type?: string; id?: string };

export interface SentLayer {
  layer: string;
  width: number;
  height: number;
  fps: number;
  kbps: number;
  /** What WebRTC says is holding this layer back: none, cpu, bandwidth or other. */
  limitedBy: string;
  encodeMs: number | null;
}
export interface Received {
  width: number;
  height: number;
  fps: number;
  kbps: number;
  lossPct: number;
  jitterMs: number;
  decodeMs: number | null;
  framesDropped: number;
  freezes: number;
}
export interface Link {
  rttMs: number | null;
  /** udp, or tcp / tls when the network blocks UDP (slower to recover from loss). */
  transport: string;
  /** Whether it goes through a TURN relay. */
  relayed: boolean;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const per = (a: number, b: number) => (b > 0 ? a / b : null);
const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
const before = (prev: RawStat[], s: RawStat) => prev.find((p) => p.id === s.id && p.type === s.type);
const secondsBetween = (a: RawStat | undefined, b: RawStat) => (a ? Math.max(0.001, (num(b.timestamp) - num(a.timestamp)) / 1000) : 0);

/** The layers a camera or screen is sending, biggest first. Layers nobody asked for are left out. */
export function sentLayers(prev: RawStat[], now: RawStat[]): SentLayer[] {
  return now
    .filter((s) => s.type === "outbound-rtp" && s.kind !== "audio" && s.active !== false && num(s.frameWidth) > 0)
    .map((s) => {
      const p = before(prev, s);
      const secs = secondsBetween(p, s);
      return {
        layer: typeof s.rid === "string" && s.rid ? s.rid : "single",
        width: num(s.frameWidth),
        height: num(s.frameHeight),
        fps: Math.round(num(s.framesPerSecond)),
        kbps: p ? Math.round((Math.max(0, num(s.bytesSent) - num(p.bytesSent)) * 8) / secs / 1000) : 0,
        limitedBy: typeof s.qualityLimitationReason === "string" ? s.qualityLimitationReason : "none",
        encodeMs: p ? round1(per((num(s.totalEncodeTime) - num(p.totalEncodeTime)) * 1000, num(s.framesEncoded) - num(p.framesEncoded))) : null,
      };
    })
    .sort((a, b) => b.width - a.width);
}

/** What arrives of one video, or null before its first packet. */
export function received(prev: RawStat[], now: RawStat[]): Received | null {
  const s = now.find((x) => x.type === "inbound-rtp");
  if (!s) return null;
  const p = before(prev, s);
  const secs = secondsBetween(p, s);
  const lost = Math.max(0, num(s.packetsLost) - num(p?.packetsLost));
  const got = Math.max(0, num(s.packetsReceived) - num(p?.packetsReceived));
  return {
    width: num(s.frameWidth),
    height: num(s.frameHeight),
    fps: Math.round(num(s.framesPerSecond)),
    kbps: p ? Math.round((Math.max(0, num(s.bytesReceived) - num(p.bytesReceived)) * 8) / secs / 1000) : 0,
    lossPct: round1(lost + got > 0 ? (100 * lost) / (lost + got) : 0)!,
    jitterMs: Math.round(num(s.jitter) * 1000),
    decodeMs: p ? round1(per((num(s.totalDecodeTime) - num(p.totalDecodeTime)) * 1000, num(s.framesDecoded) - num(p.framesDecoded))) : null,
    framesDropped: Math.max(0, num(s.framesDropped) - num(p?.framesDropped)),
    freezes: Math.max(0, num(s.freezeCount) - num(p?.freezeCount)),
  };
}

/** The connection in use: the candidate pair the transport selected. */
export function link(now: RawStat[]): Link | null {
  const transport = now.find((s) => s.type === "transport" && s.selectedCandidatePairId);
  const pair = now.find((s) => s.type === "candidate-pair" && (transport ? s.id === transport.selectedCandidatePairId : s.nominated === true && s.state === "succeeded"));
  if (!pair) return null;
  const local = now.find((s) => s.type === "local-candidate" && s.id === pair.localCandidateId);
  const relay = typeof local?.relayProtocol === "string" ? local.relayProtocol : null;
  return {
    rttMs: typeof pair.currentRoundTripTime === "number" ? Math.round(pair.currentRoundTripTime * 1000) : null,
    transport: relay ?? (typeof local?.protocol === "string" ? local.protocol : "unknown"),
    relayed: local?.candidateType === "relay",
  };
}

export type Health = "good" | "fair" | "poor";
/** Rules of thumb, not promises: under 1% loss, 150 ms and 30 ms is good; over 5%, 300 ms or 50 ms is poor. */
export function healthOf(m: { lossPct?: number | null; rttMs?: number | null; jitterMs?: number | null }): Health {
  const [loss, rtt, jitter] = [m.lossPct ?? 0, m.rttMs ?? 0, m.jitterMs ?? 0];
  if (loss > 5 || rtt > 300 || jitter > 50) return "poor";
  return loss < 1 && rtt < 150 && jitter < 30 ? "good" : "fair";
}

/** What the lobby's check says about a connection, before anyone joins. Null means it couldn't be measured. */
export function lobbyVerdict(m: { latencyMs: number | null; downKbps: number | null }): Health | null {
  if (m.latencyMs === null || m.downKbps === null) return null;
  if (m.downKbps < 500 || m.latencyMs > 800) return "poor";
  return m.downKbps >= 2000 && m.latencyMs <= 300 ? "good" : "fair";
}
