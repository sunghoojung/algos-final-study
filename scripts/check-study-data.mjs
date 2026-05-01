import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const problems = JSON.parse(fs.readFileSync(path.join(rootDir, "src", "data", "problems.json"), "utf8"));
const answers = JSON.parse(fs.readFileSync(path.join(rootDir, "src", "data", "answers.json"), "utf8"));
const metadata = JSON.parse(fs.readFileSync(path.join(rootDir, "src", "data", "metadata.json"), "utf8"));

const assigned = new Set(metadata.assignedChapters);
const ids = new Set();
const errors = [];

for (const problem of problems) {
  if (ids.has(problem.id)) {
    errors.push(`Duplicate problem id: ${problem.id}`);
  }
  ids.add(problem.id);

  if (!assigned.has(problem.chapter)) {
    errors.push(`Unexpected chapter ${problem.chapter} for ${problem.id}`);
  }

  if (!/^(\d+\.\d+-\d+|\d+-\d+)$/.test(problem.id)) {
    errors.push(`Unexpected problem id format: ${problem.id}`);
  }

  if (!problem.body || problem.body.length < 10) {
    errors.push(`Suspiciously short problem body: ${problem.id}`);
  }

  if (!answers[problem.id]) {
    errors.push(`Missing answer record: ${problem.id}`);
  }
}

for (const row of metadata.byChapter) {
  if (row.total === 0) {
    errors.push(`No problems extracted for assigned chapter ${row.chapter}`);
  }
}

const requiredSpotChecks = ["2.2-1", "2-1", "14.1-1", "15-1", "34.2-1", "34-1"];
for (const id of requiredSpotChecks) {
  if (!ids.has(id)) {
    errors.push(`Missing spot-check target ${id}`);
  }
}

const earlyAnswers = ["1.1-1", "2.2-1", "7.1-1"].filter((id) => answers[id]?.status === "available");
if (earlyAnswers.length === 0) {
  errors.push("Expected at least one available answer from chapters 1-7.");
}

const rutgersFallbackAnswers = ["9.1-1", "14.1-1", "20.1-1", "34.2-1"].filter(
  (id) => answers[id]?.status === "available",
);
if (rutgersFallbackAnswers.length < 4) {
  errors.push("Expected Rutgers fallback answers for chapters beyond the primary source.");
}

if (errors.length > 0) {
  console.error("Data check failed:");
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log(`Data check passed: ${problems.length} problems, ${Object.keys(answers).length} answer records.`);
console.log(
  `Answers: ${metadata.totals.answered} available, ${metadata.totals.emptyAnswers} empty, ${metadata.totals.missingAnswers} missing.`,
);
console.log(`Review flags: ${metadata.totals.needsReview} parse, ${metadata.totals.needsFigureReview} figure/table.`);
