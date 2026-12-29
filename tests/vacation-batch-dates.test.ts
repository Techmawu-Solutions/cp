import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { batchProblem, registrationOn } from "@/lib/vacation-batch-dates";

const good = { name: "Christmas Vacation Classes", startDate: "2026-12-14", endDate: "2027-01-08", opens: "2026-11-01", closes: "2026-12-20" };

describe("a vacation batch's dates (spec section 49.1.7)", () => {
  it("may keep registration open while classes run, up to the last day", () => {
    assert.equal(batchProblem(good, []), null);
    assert.equal(batchProblem({ ...good, closes: "2027-01-08" }, []), null);
    assert.equal(batchProblem({ ...good, closes: "2027-01-09" }, []), "Registration should close before the batch ends.");
  });

  it("must be in order and clear of the other batches", () => {
    assert.equal(batchProblem({ ...good, name: " " }, []), "Give the batch a name.");
    assert.equal(batchProblem({ ...good, endDate: "2026-12-01" }, []), "The batch must end after it starts.");
    assert.equal(batchProblem({ ...good, closes: "2026-10-31" }, []), "Registration must close after it opens.");
    const next = { name: "Easter", startDate: "2027-01-08", endDate: "2027-02-01" };
    assert.equal(batchProblem(good, [next]), "These dates overlap Easter.");
    assert.equal(batchProblem({ ...good, endDate: "2027-01-07" }, [next]), null);
  });

  it("say whether students can register, counting the closing day", () => {
    const at = (s: string) => Date.parse(s);
    assert.equal(registrationOn(good, at("2026-10-31T23:00:00")), "later");
    assert.equal(registrationOn(good, at("2026-12-20T22:00:00")), "open");
    assert.equal(registrationOn(good, at("2026-12-21T00:00:01")), "over");
  });
});
