import { ColumnDef, Database, SqlValue, Table } from "./types";

function makeTable(name: string, columns: ColumnDef[], data: SqlValue[][]): Table {
  return {
    name,
    columns,
    rows: data.map((cells, i) => ({ id: `${name}:${i + 1}`, cells })),
    nextRowId: data.length + 1,
  };
}

/** A small classroom database: a grade 8–9 class list and a school shop. */
export function sampleDatabase(): Database {
  return {
    tables: [
      makeTable(
        "students",
        [
          { name: "id", type: { base: "INT" }, primaryKey: true, notNull: true, autoIncrement: true },
          { name: "name", type: { base: "VARCHAR", length: 30 }, notNull: true },
          { name: "class", type: { base: "VARCHAR", length: 3 } },
          { name: "town", type: { base: "VARCHAR", length: 20 } },
          { name: "marks", type: { base: "INT" } },
          { name: "birthday", type: { base: "DATE" } },
        ],
        [
          [1, "Kasun Perera", "8A", "Colombo", 78, "2012-03-14"],
          [2, "Nethmi Silva", "8A", "Kandy", 91, "2012-07-02"],
          [3, "Ravindu Fernando", "8B", "Galle", 45, "2012-01-23"],
          [4, "Tharushi Jayasinghe", "8B", "Colombo", 66, "2012-11-09"],
          [5, "Isuru Bandara", "9A", "Kandy", 52, "2011-05-30"],
          [6, "Dilini Wickramasinghe", "9A", "Matara", 88, "2011-09-17"],
          [7, "Sahan Rathnayake", "9B", "Kurunegala", 39, "2011-02-11"],
          [8, "Hiruni Gunawardena", "9B", "Galle", null, "2011-12-25"],
          [9, "Pasindu Herath", "8A", "Kandy", 70, "2012-06-06"],
          [10, "Senuri Dissanayake", "9A", "Colombo", 95, "2011-08-21"],
          [11, "Chamod Karunaratne", "8B", "Matara", 58, "2012-04-18"],
          [12, "Yasara Weerasinghe", "9B", "Kandy", 81, "2011-10-03"],
        ]
      ),
      makeTable(
        "products",
        [
          { name: "id", type: { base: "INT" }, primaryKey: true, notNull: true, autoIncrement: true },
          { name: "name", type: { base: "VARCHAR", length: 30 }, notNull: true },
          { name: "category", type: { base: "VARCHAR", length: 20 } },
          { name: "price", type: { base: "DECIMAL", precision: 8, scale: 2 } },
          { name: "stock", type: { base: "INT" } },
        ],
        [
          [1, "Exercise book", "Stationery", 120, 40],
          [2, "Blue pen", "Stationery", 35, 150],
          [3, "Geometry box", "Stationery", 650, 0],
          [4, "School tie", "Uniform", 450, 25],
          [5, "Water bottle", "Other", 380, 12],
          [6, "Pencil", "Stationery", 20, 0],
          [7, "Badge", "Uniform", 150, 60],
          [8, "Lunch box", "Other", 520, 8],
        ]
      ),
    ],
  };
}
