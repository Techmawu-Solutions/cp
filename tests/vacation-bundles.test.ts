import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { addedTotal, bundleName, planFor, pricedByNumber, selection, type BundlePlan, type FeeRule } from "@/lib/vacation-rules";
import { chargedPlans, offeredPrices, quote } from "@/lib/vacation";
import type { DB } from "@/lib/data/seed";

// The same prices and amounts as cpback's BundlePlanTest.
const plan: BundlePlan = { classId: null, extra: 90, sizes: [{ subjects: 3, price: 300 }, { subjects: 2, price: 220 }] };
const rule = (subjectId: string, more: Partial<FeeRule> = {}): FeeRule => ({ subjectId, fee: 0, classIds: [], ...more });
const prices = [rule("maths"), rule("eng"), rule("phy"), rule("chem"), rule("bio"), rule("ict", { surcharge: 50 }), rule("study", { free: true })];
const total = (ids: string[]) => pricedByNumber(plan, prices, ids).total;

describe("prices by the number of subjects (spec section 49.1.3, same as cpback BundlePrice)", () => {
  test("the smallest bundle that holds the paid subjects, then the extra price", () => {
    assert.equal(total(["maths", "eng"]), 220);
    assert.equal(total(["maths"]), 220);
    assert.equal(total(["maths", "eng", "phy"]), 300);
    assert.equal(total(["maths", "eng", "phy", "chem", "bio"]), 480);
  });

  test("free subjects take no place, and dearer ones add their charge", () => {
    assert.equal(total(["maths", "eng", "study"]), 220);
    assert.equal(total(["study"]), 0);
    assert.equal(pricedByNumber(plan, prices, ["study"]).size, null);
    assert.equal(total(["maths", "ict"]), 270);
    assert.deepEqual(pricedByNumber(plan, prices, ["maths", "eng", "phy", "ict"]), { count: 4, size: 3, bundlePrice: 300, extraCount: 1, extraEach: 90, dearer: [{ subjectId: "ict", amount: 50 }], total: 440 });
  });

  test("compulsory subjects take a place, and the minimum still counts every subject", () => {
    const s = selection({ prices: [...prices, rule("rme", { compulsory: true })], classId: "shs1", picked: ["maths", "eng"], minSubjects: 4, plan });
    assert.equal(s.total, 300);
    assert.equal(s.short, 1);
  });

  test("a year group's own prices replace everyone's", () => {
    const own = { ...plan, classId: "shs2" };
    assert.equal(planFor([plan, own], "shs2"), own);
    assert.equal(planFor([plan, own], "shs1"), plan);
    assert.equal(planFor([], "shs1"), undefined);
  });

  test("subjects added later fill the places left first", () => {
    assert.equal(addedTotal({ placesLeft: 1, extra: 90 }, [{}, {}, { free: true }]), 90);
    assert.equal(addedTotal({ placesLeft: 2, extra: 90 }, [{}, { surcharge: 50 }]), 50);
    assert.equal(addedTotal({ placesLeft: 0, extra: 90 }, [{ surcharge: 50 }]), 140);
  });

  test("a bundle of one has no name", () => {
    assert.equal(bundleName(3), "Bundle of 3 subjects");
    assert.equal(bundleName(1), undefined);
    assert.equal(bundleName(null), undefined);
  });

  test("demo mode prices a choice the same way, with the markup, also in a class made because another was full", () => {
    const db = {
      vacationBundles: [],
      classes: [{ id: "shs1", sessionId: "s" }, { id: "shs1b", sessionId: "s", overflowOf: "shs1" }],
      academicSessions: [{ id: "s", batch: { number: 1, markupPercent: 10, priceBy: "bundle", bundlePlans: [{ ...plan, classId: null }, { classId: "shs1", extra: 100, sizes: [{ subjects: 2, price: 200 }] }] } }],
      vacationPrices: prices.map((p) => ({ ...p, id: p.subjectId, sessionId: "s", free: !!p.free })),
    } as unknown as DB;
    assert.equal(quote(db, { subjectIds: ["maths", "eng", "ict"], classId: "shs1b" }).total, 220 + 110 + 55);
    db.academicSessions[0]!.batch!.priceBy = "subject";
    assert.deepEqual(chargedPlans(db, "s"), []);
    // Back to a fee per subject: only the free one is on offer until fees are typed.
    assert.deepEqual(offeredPrices(db.vacationPrices, false).map((p) => p.subjectId), ["study"]);
  });
});
