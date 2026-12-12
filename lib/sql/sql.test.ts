import { describe, expect, it } from "vitest";
import { compile, Plan } from "./compile";
import { SqlErrorCode } from "./errors";
import { formatCell } from "./eval";
import { lex } from "./lexer";
import { SQL_EXAMPLES } from "./examples";
import { sampleDatabase } from "./sample-db";
import { ExecState, initState, runToEnd, step, stepStage } from "./step";
import { Database, findTable } from "./types";

function plan(sql: string, db: Database = sampleDatabase()): Plan {
  const res = compile(sql, db);
  if (!res.ok) throw new Error(`Expected compile success, got ${res.error.code}`);
  return res.plan;
}

function compileError(sql: string): SqlErrorCode {
  const res = compile(sql, sampleDatabase());
  if (res.ok) throw new Error("Expected a compile error");
  return res.error.code;
}

function run(sql: string, db: Database = sampleDatabase()): ExecState {
  return runToEnd(plan(sql, db), initState(db));
}

/** Result as plain strings, the way the mysql client would print it. */
function rows(sql: string, db?: Database): string[][] {
  const s = run(sql, db);
  if (s.status !== "done") throw new Error(`Expected done, got ${s.status}: ${s.error?.code}`);
  return s.result!.rows.map((r) => r.cells.map(formatCell));
}

const deepFreeze = (value: unknown): void => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
};

describe("lexer", () => {
  it("keeps spans absolute and upper-cases keywords", () => {
    const { tokens } = lex("select name\nfrom students");
    expect(tokens[0]).toMatchObject({ kind: "keyword", value: "SELECT", span: { start: 0, end: 6 } });
    expect(tokens[2]).toMatchObject({ kind: "keyword", value: "FROM", span: { start: 12, end: 16 } });
  });

  it("never throws on bad input, reporting an error token instead", () => {
    const { tokens, errors } = lex("SELECT 'oops");
    expect(errors[0].code).toBe("SQL_LEX_UNTERMINATED_STRING");
    expect(tokens.some((t) => t.kind === "error")).toBe(true);
  });

  it("treats -- and # as comments", () => {
    expect(rows("SELECT 1 + 1 -- two\n# done")).toEqual([["2"]]);
  });
});

describe("compile errors teach the rules", () => {
  it.each<[string, SqlErrorCode]>([
    ["", "SQL_PARSE_EMPTY"],
    ["SELECT * FROM studnets", "SQL_UNKNOWN_TABLE_DID_YOU_MEAN"],
    ["SELECT nmae FROM students", "SQL_UNKNOWN_COLUMN_DID_YOU_MEAN"],
    ["SELECT marks * 2 AS double FROM students WHERE double > 100", "SQL_ALIAS_IN_WHERE"],
    ["SELECT name FROM students WHERE COUNT(*) > 1", "SQL_AGGREGATE_IN_WHERE"],
    ["SELECT town, name FROM students GROUP BY town", "SQL_NOT_GROUPED"],
    ["SELECT name, COUNT(*) FROM students", "SQL_NOT_GROUPED"],
    ["SELECT * FROM students ORDER BY marks WHERE marks > 50", "SQL_PARSE_CLAUSE_ORDER"],
    ["SELECT name WHERE marks > 50 FROM students", "SQL_PARSE_CLAUSE_ORDER"],
    ["SELECT * FROM students JOIN products", "SQL_PARSE_UNSUPPORTED_FEATURE"],
    ["CREATE TABLE x (id INT)", "SQL_PARSE_UNSUPPORTED_STATEMENT"],
    ["SELECT 1; SELECT 2", "SQL_PARSE_MULTIPLE_STATEMENTS"],
    ["SELECT SUM(MAX(marks)) FROM students", "SQL_AGGREGATE_NESTED"],
    ["SELECT FOO(marks) FROM students", "SQL_UNKNOWN_FUNCTION"],
    ["SELECT name FROM students ORDER BY 3", "SQL_ORDER_POSITION_OUT_OF_RANGE"],
    ["INSERT INTO students (name, class) VALUES ('A')", "SQL_COLUMN_COUNT_MISMATCH"],
    ["INSERT INTO students (class) VALUES ('8A')", "SQL_NO_DEFAULT_VALUE"],
    ["SELECT name FROM students WHERE", "SQL_PARSE_EXPECTED_EXPRESSION"],
  ])("%s → %s", (sql, code) => {
    expect(compileError(sql)).toBe(code);
  });

  it("points the error span at the offending word", () => {
    const sql = "SELECT nmae FROM students";
    const res = compile(sql, sampleDatabase());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(sql.slice(res.error.span!.start, res.error.span!.end)).toBe("nmae");
  });

  it("allows non-grouped columns when grouping by the primary key", () => {
    expect(rows("SELECT id, name, COUNT(*) FROM students GROUP BY id LIMIT 1")).toEqual([
      ["1", "Kasun Perera", "1"],
    ]);
  });
});

describe("SELECT semantics match MySQL", () => {
  it("runs clauses in execution order, not written order", () => {
    const kinds = plan(
      "SELECT town, COUNT(*) AS n FROM students WHERE marks > 0 GROUP BY town HAVING n > 1 ORDER BY n DESC LIMIT 2"
    ).stages.map((s) => s.kind);
    expect(kinds).toEqual(["from", "where", "group", "having", "select", "order", "limit"]);
  });

  it("filters with WHERE and drops NULL comparisons", () => {
    // Hiruni has NULL marks: `NULL >= 50` is unknown, so the row is not kept.
    expect(rows("SELECT name FROM students WHERE marks >= 90")).toEqual([["Nethmi Silva"], ["Senuri Dissanayake"]]);
    expect(rows("SELECT COUNT(*) FROM students WHERE marks < 50 OR marks >= 50")).toEqual([["11"]]);
    expect(rows("SELECT name FROM students WHERE marks IS NULL")).toEqual([["Hiruni Gunawardena"]]);
  });

  it("compares text case-insensitively", () => {
    expect(rows("SELECT COUNT(*) FROM students WHERE town = 'kandy'")).toEqual([["4"]]);
    expect(rows("SELECT name FROM students WHERE name LIKE 'n%'")).toEqual([["Nethmi Silva"]]);
  });

  it("aggregates ignore NULL, COUNT(*) does not", () => {
    expect(rows("SELECT COUNT(*), COUNT(marks), MAX(marks), MIN(marks) FROM students")).toEqual([
      ["12", "11", "95", "39"],
    ]);
  });

  it("rounds / and AVG() to 4 decimal places like MySQL", () => {
    expect(rows("SELECT 10 / 3, AVG(marks) FROM students WHERE class = '8A'")).toEqual([["3.3333", "79.6667"]]);
  });

  it("aggregates over no rows still return one row", () => {
    expect(rows("SELECT COUNT(*), SUM(marks) FROM students WHERE marks > 1000")).toEqual([["0", "NULL"]]);
  });

  it("groups, filters groups and orders by alias", () => {
    expect(
      rows("SELECT town, COUNT(*) AS n FROM students GROUP BY town HAVING n >= 3 ORDER BY n DESC, town")
    ).toEqual([
      ["Kandy", "4"],
      ["Colombo", "3"],
    ]);
  });

  it("orders NULL first ascending and supports ORDER BY position", () => {
    expect(rows("SELECT name, marks FROM students ORDER BY 2 LIMIT 2")).toEqual([
      ["Hiruni Gunawardena", "NULL"],
      ["Sahan Rathnayake", "39"],
    ]);
  });

  it("ORDER BY can use a column that is not selected", () => {
    expect(rows("SELECT name FROM students ORDER BY marks DESC LIMIT 1")).toEqual([["Senuri Dissanayake"]]);
  });

  it("supports LIMIT offset, count", () => {
    expect(rows("SELECT id FROM students LIMIT 2, 2")).toEqual([["3"], ["4"]]);
  });

  it("removes duplicates with DISTINCT", () => {
    expect(rows("SELECT DISTINCT class FROM students ORDER BY class")).toEqual([["8A"], ["8B"], ["9A"], ["9B"]]);
  });

  it("evaluates expressions, functions and booleans", () => {
    expect(rows("SELECT 7 / 2, 5 / 0, 0.1 + 0.2, ROUND(2.5), UPPER('ok'), 3 > 2")).toEqual([
      ["3.5", "NULL", "0.3", "3", "OK", "1"],
    ]);
    expect(rows("SELECT CONCAT(name, ' - ', town) FROM students WHERE id = 1")).toEqual([["Kasun Perera - Colombo"]]);
  });

  it("supports BETWEEN, IN and NOT", () => {
    expect(rows("SELECT id FROM students WHERE marks BETWEEN 80 AND 90 ORDER BY id")).toEqual([["6"], ["12"]]);
    expect(rows("SELECT COUNT(*) FROM students WHERE town IN ('Galle', 'Matara')")).toEqual([["4"]]);
    expect(rows("SELECT COUNT(*) FROM students WHERE NOT town = 'Kandy'")).toEqual([["8"]]);
  });

  it("rejects arithmetic on text with a structured runtime error", () => {
    const s = run("SELECT name + 1 FROM students");
    expect(s.status).toBe("error");
    expect(s.error?.code).toBe("SQL_TEXT_IN_ARITHMETIC");
    expect(s.error?.rowId).toBe("students:1");
  });
});

describe("stepping", () => {
  it("advances WHERE one row per step and records a verdict with working", () => {
    const p = plan("SELECT name FROM students WHERE marks >= 50");
    let s = step(p, initState(sampleDatabase())); // FROM, whole stage
    expect(s.records[0].done).toBe(true);
    s = step(p, s); // first WHERE row
    const where = s.records[1];
    expect(where.cursor).toBe(1);
    expect(where.verdicts["students:1"]).toBe(true);
    expect(where.explanations["students:1"]).toEqual(["marks >= 50", "78 >= 50", "TRUE"]);
  });

  it("shows NULL as unknown in the working", () => {
    const p = plan("SELECT name FROM students WHERE marks >= 50");
    let s = initState(sampleDatabase());
    s = stepStage(p, s);
    s = stepStage(p, s);
    expect(s.records[1].verdicts["students:8"]).toBe(null);
    expect(s.records[1].explanations["students:8"].slice(-2)).toEqual(["NULL >= 50", "NULL"]);
  });

  it("explains AND one level at a time", () => {
    const p = plan("SELECT name FROM students WHERE town = 'Kandy' AND marks > 60");
    let s = stepStage(p, initState(sampleDatabase()));
    s = step(p, s);
    expect(s.records[1].explanations["students:1"]).toEqual([
      "town = 'Kandy' AND marks > 60",
      "'Colombo' = 'Kandy' AND 78 > 60",
      "FALSE AND TRUE",
      "FALSE",
    ]);
  });

  it("step never mutates its input (deepFreeze)", () => {
    for (const ex of SQL_EXAMPLES) {
      const db = sampleDatabase();
      const p = plan(ex.sql, db);
      deepFreeze(p);
      let s = initState(db);
      for (let i = 0; i < 500 && s.status !== "done" && s.status !== "error"; i++) {
        deepFreeze(s);
        s = step(p, s);
      }
      expect(s.status, ex.id).toBe("done");
    }
  });

  it("done and error are absorbing", () => {
    const p = plan("SELECT 1");
    const done = runToEnd(p, initState(sampleDatabase()));
    expect(step(p, done)).toBe(done);
  });
});

describe("INSERT / UPDATE / DELETE", () => {
  it("inserts with AUTO_INCREMENT and reports rows affected", () => {
    const s = run("INSERT INTO students (name, class, town, marks) VALUES ('Nimal Perera', '9B', 'Galle', 77)");
    expect(s.status).toBe("done");
    expect(s.affected).toBe(1);
    const t = findTable(s.db, "students")!;
    expect(t.rows).toHaveLength(13);
    expect(t.rows[12].cells.slice(0, 2)).toEqual([13, "Nimal Perera"]);
  });

  it("rejects a duplicate primary key", () => {
    const s = run("INSERT INTO students (id, name) VALUES (3, 'Copy')");
    expect(s.error?.code).toBe("SQL_DUPLICATE_KEY");
  });

  it("rejects bad values for a column type", () => {
    expect(run("INSERT INTO students (name, marks) VALUES ('A', 'lots')").error?.code).toBe("SQL_BAD_NUMBER");
    expect(run("INSERT INTO students (name, birthday) VALUES ('A', '2012-02-30')").error?.code).toBe("SQL_BAD_DATE");
    expect(run("INSERT INTO students (name, class) VALUES ('A', '10AB')").error?.code).toBe("SQL_DATA_TOO_LONG");
  });

  it("updates matched rows only and leaves the original database untouched", () => {
    const db = sampleDatabase();
    const s = run("UPDATE products SET price = price * 1.1 WHERE category = 'Stationery'", db);
    expect(s.affected).toBe(4);
    expect(s.matched).toBe(4);
    expect(findTable(s.db, "products")!.rows[0].cells[3]).toBe(132);
    expect(findTable(db, "products")!.rows[0].cells[3]).toBe(120);
  });

  it("applies SET assignments left to right like MySQL", () => {
    const s = run("UPDATE products SET stock = stock + 1, price = stock WHERE id = 1");
    expect(findTable(s.db, "products")!.rows[0].cells.slice(3)).toEqual([41, 41]);
  });

  it("counts changed rows separately from matched rows", () => {
    const s = run("UPDATE products SET stock = 0 WHERE category = 'Stationery'");
    expect(s.matched).toBe(4);
    expect(s.affected).toBe(2);
  });

  it("deletes matching rows and warns when there is no WHERE", () => {
    const s = run("DELETE FROM products WHERE stock = 0");
    expect(s.affected).toBe(2);
    expect(findTable(s.db, "products")!.rows).toHaveLength(6);
    expect(plan("DELETE FROM products").warnings[0].code).toBe("SQL_WARN_DELETE_ALL_ROWS");
    expect(plan("UPDATE products SET stock = 1").warnings[0].code).toBe("SQL_WARN_UPDATE_ALL_ROWS");
  });
});

describe("examples", () => {
  it.each(SQL_EXAMPLES.map((e) => [e.id, e.sql]))("%s runs cleanly", (_id, sql) => {
    expect(run(sql).status).toBe("done");
  });
});
