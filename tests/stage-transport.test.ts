import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { liveKitStageTransport } from "@/lib/live/stage-transport";
import type { DataListener, Role } from "@/lib/live/use-livekit-room";

/**
 * The live classroom's stage on LiveKit (cpback Phase 6d): pictures go once
 * and are referred to by key, someone joining late gets them with the stage,
 * and messages that arrive before their pictures wait, in order.
 */

type Packet = { topic: string; text: string; from: string; to?: string[] };

/** A room where everything sent is held until `flush`, so tests choose the order things arrive in. */
function fakeRoom() {
  const people = new Map<string, { role: Role; listeners: Map<string, Set<DataListener>> }>();
  const wire: Packet[] = [];
  const join = (identity: string, role: Role) => {
    const listeners = new Map<string, Set<DataListener>>();
    people.set(identity, { role, listeners });
    return {
      listen: (topic: string, fn: DataListener) => {
        const set = listeners.get(topic) ?? new Set<DataListener>();
        set.add(fn);
        listeners.set(topic, set);
        return () => void set.delete(fn);
      },
      publish: (topic: string, text: string, opts: { to?: string[]; lossy?: boolean } = {}) => {
        wire.push({ topic, text, from: identity, to: opts.to });
        return Promise.resolve();
      },
    };
  };
  const deliver = (p: Packet) => {
    for (const [id, person] of people) {
      if (id === p.from || (p.to && !p.to.includes(id))) continue;
      person.listeners.get(p.topic)?.forEach((fn) => fn(p.text, { identity: p.from, role: people.get(p.from)!.role }));
    }
  };
  return { join, wire, flush: (order?: (list: Packet[]) => Packet[]) => (order ? order(wire.splice(0)) : wire.splice(0)).forEach(deliver) };
}

const picture = `data:image/jpeg;base64,${"A".repeat(20_000)}`;

describe("the stage on LiveKit", () => {
  test("a picture goes once to everyone, and the stage refers to it", () => {
    const room = fakeRoom();
    const teacher = liveKitStageTransport(room.join("T", "host"));
    const student = liveKitStageTransport(room.join("S", "member"));
    const got: unknown[] = [];
    student.listen((m, from) => (assert.equal(from.identity, "T"), got.push(m)));

    teacher.send({ k: "state", pages: [{ background: { url: picture } }] });
    teacher.send({ k: "state", pages: [{ background: { url: picture } }], page: 1 });
    const blobs = room.wire.filter((p) => p.topic === "stage-blob");
    assert.equal(blobs.length, 1, "the picture is sent once");
    assert.ok(room.wire.filter((p) => p.topic === "stage").every((p) => p.text.length < 200 && !p.text.includes("data:")));
    room.flush();
    assert.deepEqual(got, [
      { k: "state", pages: [{ background: { url: picture } }] },
      { k: "state", pages: [{ background: { url: picture } }], page: 1 },
    ]);
  });

  test("someone joining late gets the pictures with the stage sent to them", () => {
    const room = fakeRoom();
    const teacher = liveKitStageTransport(room.join("T", "host"));
    teacher.send({ k: "state", url: picture });
    room.flush();
    const late = liveKitStageTransport(room.join("L", "member"));
    const got: unknown[] = [];
    late.listen((m) => got.push(m));
    teacher.send({ k: "state", url: picture }, ["L"]);
    assert.deepEqual(
      room.wire.map((p) => [p.topic, p.to]),
      [
        ["stage-blob", ["L"]],
        ["stage", ["L"]],
      ],
    );
    room.flush();
    assert.deepEqual(got, [{ k: "state", url: picture }]);
  });

  test("messages that arrive before their picture wait, and keep their order", () => {
    const room = fakeRoom();
    const teacher = liveKitStageTransport(room.join("T", "host"));
    const student = liveKitStageTransport(room.join("S", "member"));
    const got: string[] = [];
    student.listen((m) => got.push((m as { k: string }).k));
    teacher.send({ k: "first", url: picture });
    teacher.send({ k: "second" });
    // The picture comes in last.
    room.flush((list) => [...list.filter((p) => p.topic === "stage"), ...list.filter((p) => p.topic === "stage-blob")]);
    assert.deepEqual(got, ["first", "second"]);
  });

  test("only pictures are taken out of messages, and closing stops listening", () => {
    const room = fakeRoom();
    const teacher = liveKitStageTransport(room.join("T", "host"));
    const student = liveKitStageTransport(room.join("S", "member"));
    const got: unknown[] = [];
    student.listen((m) => got.push(m));
    const long = "x".repeat(10_000);
    teacher.send({ k: "text", long });
    assert.equal(room.wire.length, 1);
    room.flush();
    assert.deepEqual(got, [{ k: "text", long }]);
    student.close();
    teacher.send({ k: "after" });
    room.flush();
    assert.equal(got.length, 1);
  });
});
