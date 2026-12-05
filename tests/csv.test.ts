import { describe, expect, it } from "vitest";
import { csvCell, parseCsv, parseCsvRows, toCsv } from "@/lib/csv";

describe("csv", () => {
  it("parses quoted fields, escaped quotes, CRLF and a BOM", () => {
    const text = '﻿code,name\r\nEMP-1,"Khan, Imran"\r\nEMP-2,"Say ""hi"""\r\n';
    expect(parseCsvRows(text)).toEqual([
      ["code", "name"],
      ["EMP-1", "Khan, Imran"],
      ["EMP-2", 'Say "hi"'],
    ]);
  });

  it("keeps newlines inside quotes and skips blank lines", () => {
    const { headers, rows } = parseCsv('Employee Code,Notes\n\nEMP-9,"line one\nline two"\n');
    expect(headers).toEqual(["employee_code", "notes"]);
    expect(rows).toEqual([{ employee_code: "EMP-9", notes: "line one\nline two" }]);
  });

  it("neutralises spreadsheet formulas but leaves numbers alone", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
  });

  it("round-trips through toCsv and parseCsv", () => {
    const out = toCsv(["a", "b"], [["x,y", 2], ["", "z"]]);
    expect(parseCsv(out).rows).toEqual([
      { a: "x,y", b: "2" },
      { a: "", b: "z" },
    ]);
  });
});
