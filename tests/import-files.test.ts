import assert from "node:assert/strict";
import { describe, test } from "node:test";
import writeXlsxFile from "write-excel-file/node";
import { toCsv } from "@/lib/helpers";
import { parseFile, templateHeader, templateMark } from "@/lib/import-files";

const csv = (rows: string[][], name = "list.csv") => new File([toCsv(rows)], name, { type: "text/csv" });
const xlsx = async (rows: string[][]) => {
  const bytes = await writeXlsxFile(rows.map((r) => r.map((value) => ({ value })))).toBuffer();
  return new File([new Uint8Array(bytes)], "list.xlsx");
};
const head = templateHeader("teachers", ["first_name", "last_name"]);

describe("only files downloaded from here can be uploaded", () => {
  test("our template is read, and its mark is not data", async () => {
    const rows = [head, ["Abena", "Owusu", ""], ["Kofi", "Asante", ""]];
    const want = [{ first_name: "Abena", last_name: "Owusu" }, { first_name: "Kofi", last_name: "Asante" }];
    assert.deepEqual(await parseFile(csv(rows), "teachers"), want);
    assert.deepEqual(await parseFile(await xlsx(rows), "teachers"), want);
  });

  test("any other list is refused, even with no rows or the right columns", async () => {
    for (const rows of [[["first_name", "last_name"], ["Abena", "Owusu"]], [["first_name", "last_name"]]]) {
      await assert.rejects(parseFile(csv(rows), "teachers"), /wasn't downloaded from Katon360 Classroom/);
      await assert.rejects(parseFile(await xlsx(rows), "teachers"), /wasn't downloaded from Katon360 Classroom/);
    }
  });

  test("a template for something else is refused by name", async () => {
    await assert.rejects(parseFile(csv([head, ["Abena", "Owusu", ""]]), "students"), /something else: teachers\./);
    await assert.rejects(parseFile(csv([[...head.slice(0, 2), "katon360_template_other"], ["a", "b", ""]]), "students"), /wasn't downloaded/);
  });

  test("it survives Excel saving a CSV its own way", async () => {
    // A byte order mark, semicolons, Windows line ends, a changed heading case and a moved column.
    const text = `\uFEFF${templateMark("teachers").toUpperCase()};First Name;Last Name\r\n;Abena;Owusu\r\n;;\r\n`;
    assert.deepEqual(await parseFile(new File([text], "list.csv"), "teachers"), [{ first_name: "Abena", last_name: "Owusu" }]);
  });

  test("words in our own column don't make a row", async () => {
    assert.deepEqual(await parseFile(csv([head, ["", "", "x"]]), "teachers"), []);
  });
});
