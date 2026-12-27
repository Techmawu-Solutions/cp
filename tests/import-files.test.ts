import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import writeXlsxFile from "write-excel-file/node";
import { toCsv } from "@/lib/helpers";
import { IMPORT_FILES, parseFile, placesOf, templateFile, templateMark, type ImportFile } from "@/lib/import-files";

const csv = (rows: string[][], name = "list.csv") => new File([toCsv(rows)], name, { type: "text/csv" });
const xlsx = async (rows: string[][]) => {
  const bytes = await writeXlsxFile(rows.map((r) => r.map((value) => ({ value })))).toBuffer();
  return new File([new Uint8Array(bytes)], "list.xlsx");
};
const template = async (...a: Parameters<typeof templateFile>) => new File([await templateFile(...a)], "list.xlsx");
const columns = ["first_name", "last_name"];
const people = [["Abena", "Owusu"], ["Kofi", "Asante"]];
const want = [{ first_name: "Abena", last_name: "Owusu" }, { first_name: "Kofi", last_name: "Asante" }];

describe("only files downloaded from here can be uploaded", () => {
  test("every template is read by its own import and no other", async () => {
    for (const kind of Object.keys(IMPORT_FILES) as ImportFile[]) {
      const file = await template(kind, columns, people);
      assert.deepEqual(await parseFile(file, kind), want);
      await assert.rejects(parseFile(file, kind === "students" ? "teachers" : "students"), /something else: /);
    }
  });

  test("the person filling it in sees only their columns", async () => {
    const parts = unzipSync(new Uint8Array(await (await templateFile("teachers", columns, people)).arrayBuffer()));
    assert.match(strFromU8(parts["xl/workbook.xml"]!), /name="Katon360" state="veryHidden"/);
    assert.equal([...strFromU8(parts["xl/worksheets/sheet1.xml"]!).matchAll(/<c r="[A-Z]+1"/g)].length, columns.length);
  });

  test("phone, index and ID columns are Text, so Excel keeps the first 0 of what is typed", async () => {
    const headings = ["first_name", "phone", "jhs_index_number", "admission_year", "staff_id"];
    const file = await template("teachers", headings, [["Abena", "0500010186", "0012345678", "2026", ""]]);
    const parts = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const sheet = strFromU8(parts["xl/worksheets/sheet1.xml"]!);
    const styles = [...strFromU8(parts["xl/styles.xml"]!).split("<cellXfs")[1]!.matchAll(/<xf [^>]*>/g)].map((m) => m[0]);
    const format = (style: string | undefined) => (style && styles[Number(style)]!.includes('numFmtId="49"') ? "text" : "general");
    assert.deepEqual([...sheet.matchAll(/<col [^>]*>/g)].map((m) => format(/style="(\d+)"/.exec(m[0])?.[1])), ["general", "text", "text", "general", "text"]);
    assert.equal(format(/<c r="B2" s="(\d+)"/.exec(sheet)?.[1]), "text");
    assert.deepEqual(await parseFile(file, "teachers"), [{ first_name: "Abena", phone: "0500010186", jhs_index_number: "0012345678", admission_year: "2026", staff_id: "" }]);
  });

  test("an empty template has no rows, and lookup sheets are not data", async () => {
    assert.deepEqual(await parseFile(await template("vacation_group", columns, [], [{ sheet: "Codes", rows: [["Kind", "Name"], ["Class", "JHS 1"]] }]), "vacation_group"), []);
  });

  test("columns with choices get a drop-down list, and the lists are not data", async () => {
    const file = await template("classes", ["class", "year_group", "class_teacher"], [["SHS 1 A", "SHS 1", ""]], [], { year_group: ["SHS 1", "SHS 2"], class_teacher: ["0012"], nothing: ["x"] });
    const sheet = strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))["xl/worksheets/sheet1.xml"]!);
    assert.match(sheet, /<\/sheetData><dataValidations count="2">/);
    assert.match(sheet, /sqref="B2:B10001"><formula1>Choices!\$A\$2:\$A\$3<\/formula1>/);
    assert.match(sheet, /sqref="C2:C10001"><formula1>Choices!\$B\$2:\$B\$2<\/formula1>/);
    assert.deepEqual(await parseFile(file, "classes"), [{ class: "SHS 1 A", year_group: "SHS 1", class_teacher: "" }]);
  });

  test("any other list is refused, even with no rows or the right columns", async () => {
    for (const rows of [[columns, ...people], [columns]]) {
      await assert.rejects(parseFile(await xlsx(rows), "teachers"), /wasn't downloaded from Katon360 Classroom/);
      await assert.rejects(parseFile(csv(rows), "teachers"), /CSV files can't be uploaded/);
    }
  });
});

test("every row and column knows its cell in Excel, with empty rows counted", async () => {
  const read = await parseFile(await template("teachers", columns, [["Abena", "Owusu"], ["", ""], ["Kofi", "Asante"]]), "teachers");
  assert.deepEqual(placesOf(read), { lines: [2, 4], columns: { first_name: "A", last_name: "B" } });
});

describe("the first templates, marked with a last heading, still work", () => {
  const rows = [[...columns, templateMark("teachers")], ["Abena", "Owusu", ""], ["Kofi", "Asante", "x"], ["", "", "x"]];

  test("as Excel or CSV", async () => {
    assert.deepEqual(await parseFile(csv(rows), "teachers"), want);
    assert.deepEqual(await parseFile(await xlsx(rows), "teachers"), want);
    await assert.rejects(parseFile(csv(rows), "students"), /something else: teachers\./);
  });

  test("after Excel saved the CSV its own way", async () => {
    // A byte order mark, semicolons, Windows line ends, a changed heading case and a moved column.
    const text = `\uFEFF${templateMark("teachers").toUpperCase()};First Name;Last Name\r\n;Abena;Owusu\r\n;;\r\n`;
    assert.deepEqual(await parseFile(new File([text], "list.csv"), "teachers"), [want[0]]);
  });
});
