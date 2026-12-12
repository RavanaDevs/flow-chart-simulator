/**
 * Starter queries, ordered as a lesson path. Titles are UI keys
 * (`sql.example.<id>`) so they translate; the SQL itself is never translated.
 */
export const SQL_EXAMPLES = [
  { id: "selectAll", sql: "SELECT * FROM students;" },
  { id: "columns", sql: "SELECT name, marks\nFROM students;" },
  { id: "where", sql: "SELECT name, marks\nFROM students\nWHERE marks >= 50;" },
  { id: "andOr", sql: "SELECT name, town, marks\nFROM students\nWHERE town = 'Kandy' AND marks > 60;" },
  { id: "nulls", sql: "SELECT name, marks\nFROM students\nWHERE marks IS NULL;" },
  { id: "like", sql: "SELECT name\nFROM students\nWHERE name LIKE 'S%';" },
  { id: "orderLimit", sql: "SELECT name, marks\nFROM students\nORDER BY marks DESC\nLIMIT 3;" },
  { id: "count", sql: "SELECT COUNT(*) AS total, AVG(marks) AS average\nFROM students;" },
  {
    id: "groupBy",
    sql: "SELECT class, COUNT(*) AS students, AVG(marks) AS average\nFROM students\nGROUP BY class;",
  },
  {
    id: "having",
    sql: "SELECT town, COUNT(*) AS students\nFROM students\nGROUP BY town\nHAVING COUNT(*) >= 3;",
  },
  {
    id: "insert",
    sql: "INSERT INTO students (name, class, town, marks)\nVALUES ('Nimal Perera', '9B', 'Galle', 77);",
  },
  { id: "update", sql: "UPDATE products\nSET price = price * 1.1\nWHERE category = 'Stationery';" },
  { id: "delete", sql: "DELETE FROM products\nWHERE stock = 0;" },
] as const;

export type SqlExampleId = (typeof SQL_EXAMPLES)[number]["id"];
