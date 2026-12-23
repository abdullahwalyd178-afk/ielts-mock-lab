import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const migration = readFileSync(new URL("../migrations/0002_answers_unique.sql", import.meta.url), "utf8");

const fresh = () => {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  return db;
};

const insert = (db: DatabaseSync, id: string, section: string, question: string, response: string, correct: number) =>
  db
    .prepare("INSERT INTO answers (id, section_attempt_id, question_id, response, correct) VALUES (?, ?, ?, ?, ?)")
    .run(id, section, question, response, correct);

const upsert = (db: DatabaseSync, id: string, section: string, question: string, response: string, correct: number) =>
  db
    .prepare(
      "INSERT INTO answers (id, section_attempt_id, question_id, response, correct) VALUES (?, ?, ?, ?, ?) " +
        "ON CONFLICT (section_attempt_id, question_id) DO UPDATE SET response = excluded.response, correct = excluded.correct",
    )
    .run(id, section, question, response, correct);

const rows = (db: DatabaseSync) =>
  db.prepare("SELECT id, question_id, response, correct FROM answers ORDER BY question_id").all() as {
    id: string;
    question_id: string;
    response: string;
    correct: number;
  }[];

describe("answers holds one row per question per attempt", () => {
  it("refuses a second row for the same question", () => {
    const db = fresh();
    insert(db, "a1", "s1", "R11", '"A"', 1);
    expect(() => insert(db, "a2", "s1", "R11", '"B"', 0)).toThrow();
    expect(rows(db)).toHaveLength(1);
  });

  it("lets a resubmitted answer replace the stored one instead of adding a row", () => {
    const db = fresh();
    upsert(db, "a1", "s1", "R11", '"A"', 1);
    upsert(db, "a2", "s1", "R11", '"C"', 0);
    expect(rows(db)).toEqual([{ id: "a1", question_id: "R11", response: '"C"', correct: 0 }]);
  });

  it("keeps the same question of two different attempts apart", () => {
    const db = fresh();
    insert(db, "a1", "s1", "R11", '"A"', 1);
    insert(db, "a2", "s2", "R11", '"B"', 0);
    expect(rows(db)).toHaveLength(2);
  });

  it("lets the writer repeat a whole submit without growing the table", () => {
    const db = fresh();
    const submit = () => {
      upsert(db, "x1", "s1", "R11", '"A"', 1);
      upsert(db, "x2", "s1", "R12", '"B"', 1);
      upsert(db, "x3", "s1", "R13", '"C"', 0);
    };
    submit();
    submit();
    submit();
    expect(rows(db)).toHaveLength(3);
  });
});

describe("the migration cleans a database written before the unique key", () => {
  const old = () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE answers (
      id TEXT PRIMARY KEY,
      section_attempt_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      response TEXT,
      correct INTEGER
    );`);
    return db;
  };

  it("keeps the newest row per question and drops the duplicates", () => {
    const db = old();
    insert(db, "d1", "s1", "R11", '"A"', 1);
    insert(db, "d2", "s1", "R11", '"B"', 0);
    insert(db, "d3", "s1", "R12", '"C"', 1);
    insert(db, "d4", "s2", "R11", '"D"', 0);
    db.exec(migration);
    const kept = rows(db);
    expect(kept.map((r) => r.id).sort()).toEqual(["d2", "d3", "d4"]);
    expect(kept.find((r) => r.id === "d2")?.response).toBe('"B"');
  });

  it("leaves the unique key in place so later duplicates are refused", () => {
    const db = old();
    insert(db, "d1", "s1", "R11", '"A"', 1);
    db.exec(migration);
    expect(() => insert(db, "d2", "s1", "R11", '"B"', 0)).toThrow();
  });
});
