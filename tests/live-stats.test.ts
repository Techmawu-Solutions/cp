import assert from "node:assert/strict";
import { test } from "node:test";
import { healthOf, link, lobbyVerdict, received, sentLayers, type RawStat } from "@/lib/live/stats";

const out = (rid: string, w: number, t: number, bytes: number, frames: number, extra: Partial<RawStat> = {}): RawStat => ({ type: "outbound-rtp", id: rid, rid, kind: "video", active: true, frameWidth: w, frameHeight: (w * 9) / 16, framesPerSecond: 20, bytesSent: bytes, framesEncoded: frames, totalEncodeTime: frames * 0.01, timestamp: t, qualityLimitationReason: "none", ...extra });

test("the layers being sent, biggest first, without the ones nobody asked for", () => {
  const layers = sentLayers([out("q", 320, 0, 0, 0), out("f", 1280, 0, 0, 0)], [out("q", 320, 2000, 37_500, 40), out("h", 640, 2000, 0, 0, { active: false }), out("f", 1280, 2000, 300_000, 40, { qualityLimitationReason: "bandwidth" })]);
  assert.deepEqual(layers.map((l) => [l.layer, l.width, l.kbps, l.limitedBy, l.encodeMs]), [
    ["f", 1280, 1200, "bandwidth", 10],
    ["q", 320, 150, "none", 10],
  ]);
});

test("loss, dropped frames and freezes count only the time since the last reading", () => {
  const base = { type: "inbound-rtp", id: "in", frameWidth: 640, frameHeight: 360, framesPerSecond: 20, jitter: 0.012, totalDecodeTime: 0, framesDecoded: 0 };
  const r = received([{ ...base, timestamp: 0, packetsLost: 100, packetsReceived: 100, bytesReceived: 0, framesDropped: 50, freezeCount: 3 }], [{ ...base, timestamp: 1000, packetsLost: 102, packetsReceived: 198, bytesReceived: 50_000, framesDropped: 51, freezeCount: 3 }]);
  assert.deepEqual([r?.lossPct, r?.kbps, r?.framesDropped, r?.freezes, r?.jitterMs], [2, 400, 1, 0, 12]);
  assert.equal(received([], []), null);
});

test("the connection in use, and whether UDP was blocked", () => {
  const stats: RawStat[] = [
    { type: "transport", id: "T", selectedCandidatePairId: "P2" },
    { type: "candidate-pair", id: "P1", localCandidateId: "A", nominated: true, state: "succeeded" },
    { type: "candidate-pair", id: "P2", localCandidateId: "B", currentRoundTripTime: 0.18 },
    { type: "local-candidate", id: "A", protocol: "udp", candidateType: "host" },
    { type: "local-candidate", id: "B", protocol: "udp", relayProtocol: "tls", candidateType: "relay", address: "10.0.0.9" },
  ];
  assert.deepEqual(link(stats), { rttMs: 180, transport: "tls", relayed: true });
  assert.ok(!JSON.stringify(link(stats)).includes("10.0.0.9"), "no addresses");
});

test("rules of thumb for a connection", () => {
  assert.equal(healthOf({ lossPct: 0.2, rttMs: 90, jitterMs: 10 }), "good");
  assert.equal(healthOf({ lossPct: 2, rttMs: 90, jitterMs: 10 }), "fair");
  assert.equal(healthOf({ lossPct: 0, rttMs: 350, jitterMs: 10 }), "poor");
  assert.equal(lobbyVerdict({ latencyMs: 120, downKbps: 5000 }), "good");
  assert.equal(lobbyVerdict({ latencyMs: 120, downKbps: 300 }), "poor");
  assert.equal(lobbyVerdict({ latencyMs: null, downKbps: 300 }), null);
});
