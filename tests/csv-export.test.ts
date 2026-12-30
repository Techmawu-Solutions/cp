import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { toCsv } from "@/lib/helpers";

const cell = (v: string | number | null) => toCsv([[v]]);

describe("a CSV export", () => {
  test("a name typed as a formula stays text in Excel and Sheets", () => {
    assert.equal(cell("=1+1"), "'=1+1");
    assert.equal(cell('=HYPERLINK("http://x.test","Marks")'), `"'=HYPERLINK(""http://x.test"",""Marks"")"`);
    for (const v of ["@SUM(A1)", "+cmd|' /C calc'!A0", "-2+3+cmd|' /C calc'!A0", " =1+1", "\t=1+1"]) assert.ok(cell(v).startsWith("'"), v);
    assert.equal(cell("\r=1+1"), `"'\r=1+1"`);
  });

  test("numbers, phone numbers, dashes and ordinary words are left alone", () => {
    for (const v of ["-5", "-12.5%", "+233 24 555 0100", "+233245550100", "-", "", "Ama Owusu-Ansah", "a=b", "ama@school.test"]) assert.equal(cell(v), v);
    assert.equal(cell(-5), "-5");
    assert.equal(cell(null), "");
    assert.equal(toCsv([["Owusu, Ama", 'the "A" class', "two\nlines"]]), '"Owusu, Ama","the ""A"" class","two\nlines"');
  });
});
