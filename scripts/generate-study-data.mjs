import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const pdfPath = path.join(rootDir, "textbook.pdf");
const cacheDir = path.join(rootDir, ".cache");
const answerZipPath = path.join(cacheDir, "icefox-clrs.zip");
const answerExtractDir = path.join(cacheDir, "icefox-clrs");
const answerRepoDir = path.join(answerExtractDir, "CLRS-main");
const answerDocsDir = path.join(answerRepoDir, "docs");
const publicAnswerAssetsDir = path.join(rootDir, "public", "answer-assets");
const rutgersAnswerDir = path.join(cacheDir, "rutgers-clrs");
const rutgersBaseUrl = "https://sites.math.rutgers.edu/~ajl213/CLRS";

const assignedChapters = [1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 14, 15, 20, 21, 22, 23, 24, 25, 34];

const rutgersChapterMap = new Map([
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 6],
  [7, 7],
  [9, 9],
  [11, 11],
  [13, 13],
  [14, 15],
  [15, 16],
  [20, 22],
  [21, 23],
  [22, 24],
  [23, 25],
  [24, 26],
  [34, 34],
]);

const topics = [
  { topicNumber: 1, title: "Introduction and Review", chapters: [1, 2, 3] },
  { topicNumber: 2, title: "Divide and Conquer and O(n log n)-Sorting Algorithms", chapters: [4, 6] },
  { topicNumber: 3, title: "Randomization, Quicksort, and Order Selection", chapters: [5, 7, 9] },
  { topicNumber: 4, title: "Data Structures: Hash Tables and Binary Search Trees", chapters: [11, 13] },
  { topicNumber: 5, title: "Dynamic Programming", chapters: [14] },
  { topicNumber: 6, title: "Greedy Algorithms", chapters: [15] },
  { topicNumber: 7, title: "Graph Algorithms (Dyn. Prog. and Greedy cont.)", chapters: [20, 21, 22, 23, 24, 25] },
  { topicNumber: 8, title: "NP-Completeness and Intractability", chapters: [34] },
];

const chapterTitles = {
  1: "The Role of Algorithms in Computing",
  2: "Getting Started",
  3: "Characterizing Running Times",
  4: "Divide-and-Conquer",
  5: "Probabilistic Analysis and Randomized Algorithms",
  6: "Heapsort",
  7: "Quicksort",
  9: "Medians and Order Statistics",
  11: "Hash Tables",
  13: "Red-Black Trees",
  14: "Dynamic Programming",
  15: "Greedy Algorithms",
  20: "Elementary Graph Algorithms",
  21: "Minimum Spanning Trees",
  22: "Single-Source Shortest Paths",
  23: "All-Pairs Shortest Paths",
  24: "Maximum Flow",
  25: "Matchings in Bipartite Graphs",
  34: "NP-Completeness",
};

const topicByChapter = new Map();
for (const topic of topics) {
  for (const chapter of topic.chapters) {
    topicByChapter.set(chapter, topic);
  }
}

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: rootDir,
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 100,
    ...options,
  });
}

function normalizeLine(line) {
  return line
    .replace(/\u0000/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\ufb01/g, "fi")
    .replace(/\ufb02/g, "fl")
    .trimEnd();
}

function isNoiseLine(line) {
  const trimmed = line.trim();
  return trimmed === "www.konkur.in" || trimmed === "Telegram: @uni_k";
}

function parseSectionHeading(line) {
  const match = line.trim().match(/^(?:\u2605\s*)?(\d+)\.(\d+)\s+(.+)$/);
  if (!match) {
    return null;
  }

  return {
    chapter: Number(match[1]),
    section: `${match[1]}.${match[2]}`,
    title: match[3].trim(),
  };
}

function parseChapterHeading(line) {
  const trimmed = line.trim();
  const match = trimmed.match(/^(\d+)\s+([A-Z][A-Za-z0-9,:'() -]+)$/);
  if (!match) {
    return null;
  }

  const chapter = Number(match[1]);
  if (!assignedChapters.includes(chapter)) {
    return null;
  }

  return { chapter, title: match[2].trim() };
}

function parseProblemStart(line) {
  const trimmed = line.trim();
  const exercise = trimmed.match(/^(\u2605\s*)?((\d+)\.(\d+)-(\d+))\s*(.*)$/);
  if (exercise) {
    return {
      starred: Boolean(exercise[1]),
      id: exercise[2],
      chapter: Number(exercise[3]),
      sectionNumber: Number(exercise[4]),
      itemNumber: Number(exercise[5]),
      type: "exercise",
      inlineText: exercise[6].trim(),
    };
  }

  const chapterProblem = trimmed.match(/^(\u2605\s*)?((\d+)-(\d+))\s*(.*)$/);
  if (chapterProblem) {
    return {
      starred: Boolean(chapterProblem[1]),
      id: chapterProblem[2],
      chapter: Number(chapterProblem[3]),
      sectionNumber: null,
      itemNumber: Number(chapterProblem[4]),
      type: "chapter-problem",
      inlineText: chapterProblem[5].trim(),
    };
  }

  return null;
}

function isBoundary(line) {
  const trimmed = line.trim();
  if (!trimmed) {
    return false;
  }

  return (
    trimmed === "Problems" ||
    trimmed === "Exercises" ||
    /^Chapter notes\b/i.test(trimmed) ||
    /^Part\s+[IVXLC]+\b/.test(trimmed) ||
    /^Appendix\b/i.test(trimmed) ||
    Boolean(parseSectionHeading(trimmed)) ||
    Boolean(parseChapterHeading(trimmed))
  );
}

function summarize(text, fallback) {
  const oneLine = text.replace(/\s+/g, " ").trim();
  if (!oneLine) {
    return fallback;
  }

  const firstSentence = oneLine.match(/^(.+?[.!?])\s/)?.[1] ?? oneLine;
  return firstSentence.length > 120 ? `${firstSentence.slice(0, 117).trim()}...` : firstSentence;
}

function formatAsymptoticInner(inner) {
  return inner
    .replace(/\blg\b/g, "\\lg")
    .replace(/\blog\b/g, "\\log")
    .replace(/\b2n\b/g, "2^n")
    .replace(/\b22n\b/g, "2^{2n}")
    .replace(/\b([nVE])([2-9])\b/g, "$1^$2")
    .replace(/\b([nVE])1\+[ϵε]/g, "$1^{1+\\epsilon}")
    .replace(/\bnπ/g, "n^{\\alpha}");
}

function formatTextbookMath(text) {
  return text
    .replace(/\bO\(nk \+ n lg\(n\/k\)\)/g, "$O(nk + n \\lg(n/k))$")
    .replace(/(^|[^$\w\\])Θ\(nk \+ n lg\(n\/k\)\)/g, "$1$\\Theta(nk + n \\lg(n/k))$")
    .replace(/(^|[^$\w\\])Θ\(n lg\(n\/k\)\)/g, "$1$\\Theta(n \\lg(n/k))$")
    .replace(/\bO\(\(V \+ E\) lg W\)/g, "$O((V + E) \\lg W)$")
    .replace(/(^|[^$\w\\])([OΘΩ])\(([^()\n$]+)\)/g, (_, prefix, notation, inner) => {
      const macro = notation === "Θ" ? "\\Theta" : notation === "Ω" ? "\\Omega" : "O";
      return `${prefix}$${macro}(${formatAsymptoticInner(inner.trim())})$`;
    })
    .replace(/\b(\d*)n([2-9])\b/g, (_, coefficient, exponent) => `$${coefficient}n^${exponent}$`)
    .replace(/\bc([mn])([2-9])\b/g, (_, variable, exponent) => `$c${variable}^${exponent}$`)
    .replace(/(p\(n\) = \$(?:O|\\Omega|\\Theta)\()nk(\)\$)/g, "$1n^k$2")
    .replace(/(p\(n\) = [oω]\()nk(\))/g, "$1n^k$2")
    .replace(/implicit in the \$O\(nk\)\$/g, "implicit in the $O(n^k)$")
    .replace(/\$\\Theta\(V1\+[ϵε]\)\$/g, "$\\Theta(V^{1+\\epsilon})$")
    .replace(/\$\\Theta\(nπ\)\$/g, "$\\Theta(n^{\\alpha})$")
    .replace(/\b([mn])×\1\b/g, "$$$1\\times $1$$")
    .replace(/\bm ≤ n2\b/g, "$m \\leq n^2$")
    .replace(/\b2⌊lg ([A-Za-z])⌋\b/g, "$2^{\\lfloor \\lg $1 \\rfloor}$")
    .replace(/\b([wδ])([1-9k])\(([^)\n]+)\)/g, "$$$1_$2($3)$$")
    .replace(/\b([wδ])i([−-])1\(([^)\n]+)\)/g, "$$$1_{i-1}($3)$$")
    .replace(/\bδ([1-9k])\(([^)\n]+)\)/g, "$$\\delta_$1($2)$$")
    .replace(/\bδi([−-])1\(([^)\n]+)\)/g, "$$\\delta_{i-1}($2)$$")
    .replace(/\bδi\(([^)\n]+)\)/g, "$$\\delta_i($1)$$")
    .replace(/\bwi([−-])1\(([^)\n]+)\)/g, "$$w_{i-1}($2)$$")
    .replace(/\bwi\(([^)\n]+)\)/g, "$$w_i($1)$$")
    .replace(/\bwk\(([^)\n]+)\)/g, "$$w_k($1)$$")
    .replace(/\b2k[–-]i\b/g, "$2^{k-i}$");
}

function cleanBody(lines) {
  const cleaned = [];
  let previousBlank = true;

  for (const rawLine of lines) {
    const line = normalizeLine(rawLine);
    if (isNoiseLine(line)) {
      continue;
    }

    const blank = !line.trim();
    if (blank && previousBlank) {
      continue;
    }

    cleaned.push(blank ? "" : line.trim());
    previousBlank = blank;
  }

  return formatTextbookMath(cleaned.join("\n").replace(/\n{3,}/g, "\n\n").trim());
}

function detectFigureReference(text) {
  return /\b(Figure|Table|diagram|illustrat(?:e|ed|ion)|shown in)\b/i.test(text);
}

function sortProblems(a, b) {
  if (a.chapter !== b.chapter) {
    return a.chapter - b.chapter;
  }

  const aSection = a.sectionNumber ?? 999;
  const bSection = b.sectionNumber ?? 999;
  if (aSection !== bSection) {
    return aSection - bSection;
  }

  if (a.type !== b.type) {
    return a.type === "exercise" ? -1 : 1;
  }

  return a.itemNumber - b.itemNumber;
}

function parseProblemsFromPdf() {
  if (!existsSync(pdfPath)) {
    throw new Error(`Expected textbook.pdf at ${pdfPath}`);
  }

  const rawText = run("pdftotext", ["-raw", "-enc", "UTF-8", "textbook.pdf", "-"]);
  const pages = rawText.split("\f");
  const sectionTitles = new Map();
  const problems = [];
  let currentProblem = null;
  let currentSection = null;

  function finishProblem() {
    if (!currentProblem) {
      return;
    }

    const body = cleanBody(currentProblem.lines);
    const topic = topicByChapter.get(currentProblem.chapter);
    const chapterTitle = chapterTitles[currentProblem.chapter] ?? `Chapter ${currentProblem.chapter}`;
    const title =
      currentProblem.type === "chapter-problem"
        ? summarize(currentProblem.inlineTitle, `Problem ${currentProblem.id}`)
        : summarize(body, `Exercise ${currentProblem.id}`);

    problems.push({
      id: currentProblem.id,
      chapter: currentProblem.chapter,
      chapterTitle,
      topicNumber: topic?.topicNumber ?? 0,
      topicTitle: topic?.title ?? "Unassigned",
      section: currentProblem.section,
      sectionTitle: currentProblem.section ? sectionTitles.get(currentProblem.section) ?? currentProblem.section : "Chapter Problems",
      sectionNumber: currentProblem.sectionNumber,
      itemNumber: currentProblem.itemNumber,
      type: currentProblem.type,
      title: formatTextbookMath(title),
      body,
      sourcePage: currentProblem.sourcePage,
      starred: currentProblem.starred,
      needsReview: body.length < 40 || body.includes("\ufffd") || /^\s*$/.test(body),
      needsFigureReview: detectFigureReference(`${title}\n${body}`),
    });

    currentProblem = null;
  }

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const lines = pages[pageIndex].split(/\r?\n/).map(normalizeLine);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (isNoiseLine(line)) {
        continue;
      }

      const sectionHeading = parseSectionHeading(line);
      if (sectionHeading) {
        sectionTitles.set(sectionHeading.section, sectionHeading.title);
        currentSection = sectionHeading;
      }

      const problemStart = parseProblemStart(line);
      if (problemStart && assignedChapters.includes(problemStart.chapter)) {
        finishProblem();

        const section =
          problemStart.type === "exercise" ? `${problemStart.chapter}.${problemStart.sectionNumber}` : null;
        const inlineText =
          problemStart.type === "chapter-problem" ? problemStart.inlineText : problemStart.inlineText;

        currentProblem = {
          id: problemStart.id,
          chapter: problemStart.chapter,
          section,
          sectionNumber: problemStart.sectionNumber,
          itemNumber: problemStart.itemNumber,
          type: problemStart.type,
          inlineTitle: inlineText,
          lines: problemStart.type === "exercise" && inlineText ? [inlineText] : [],
          sourcePage: pageIndex + 1,
          starred: problemStart.starred,
        };

        if (section && !sectionTitles.has(section) && currentSection?.section === section) {
          sectionTitles.set(section, currentSection.title);
        }
        continue;
      }

      if (currentProblem && isBoundary(line)) {
        finishProblem();
        continue;
      }

      if (currentProblem) {
        currentProblem.lines.push(rawLine);
      }
    }
  }

  finishProblem();

  const unique = new Map();
  for (const problem of problems) {
    if (assignedChapters.includes(problem.chapter) && !unique.has(problem.id)) {
      unique.set(problem.id, problem);
    }
  }

  return [...unique.values()].sort(sortProblems);
}

async function ensureAnswerRepo() {
  await fs.mkdir(cacheDir, { recursive: true });

  if (!existsSync(answerZipPath)) {
    run(
      "curl",
      ["-L", "https://github.com/icefox-saber/CLRS/archive/refs/heads/master.zip", "-o", answerZipPath],
      { stdio: "inherit", encoding: "buffer" },
    );
  }

  if (!existsSync(answerDocsDir)) {
    await fs.mkdir(answerExtractDir, { recursive: true });
    try {
      run("unzip", ["-q", "-o", answerZipPath, "-d", answerExtractDir], { stdio: "inherit", encoding: "buffer" });
    } catch (error) {
      if (process.platform !== "win32" || error?.code !== "ENOENT") {
        throw error;
      }

      run(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          "& { param($zip, $dest) Expand-Archive -LiteralPath $zip -DestinationPath $dest -Force }",
          answerZipPath,
          answerExtractDir,
        ],
        { stdio: "inherit", encoding: "buffer" },
      );
    }
  }

  const sourceImgDir = path.join(answerDocsDir, "img");
  if (existsSync(sourceImgDir)) {
    await fs.mkdir(publicAnswerAssetsDir, { recursive: true });
    await fs.cp(sourceImgDir, path.join(publicAnswerAssetsDir, "img"), { recursive: true });
  }
}

function stripLeadingProblemQuote(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let index = 0;

  while (index < lines.length && !lines[index].trim()) {
    index += 1;
  }

  while (index < lines.length && lines[index].trim().startsWith(">")) {
    index += 1;
  }

  while (index < lines.length && !lines[index].trim()) {
    index += 1;
  }

  return lines.slice(index).join("\n").trim();
}

function rewriteAnswerMarkdown(markdown) {
  return markdown
    .replace(/\]\((?:\.\.\/)+img\//g, "](/answer-assets/img/")
    .replace(/src=["'](?:\.\.\/)+img\//g, 'src="/answer-assets/img/');
}

function isPlaceholderAnswer(markdown) {
  return /^\s*-?\s*(?:\*\*)?TODO(?:\*\*)?\s*$/i.test(markdown.trim());
}

function parseSectionAnswerFile(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const entries = new Map();
  let currentId = null;
  let currentLines = [];

  function finish() {
    if (!currentId) {
      return;
    }

    entries.set(currentId, stripLeadingProblemQuote(currentLines.join("\n")));
  }

  for (const line of lines) {
    const match = line.match(/^##\s+(?:\$\\star\$\s*)?(\d+\.\d+)\.?-(\d+)\s*$/);
    if (match) {
      finish();
      currentId = `${match[1]}-${match[2]}`;
      currentLines = [];
      continue;
    }

    if (currentId) {
      currentLines.push(line);
    }
  }

  finish();
  return entries;
}

function cleanRutgersPdfText(rawText) {
  return rawText
    .split("\f")
    .flatMap((page) => {
      const lines = page.split(/\r?\n/).map(normalizeLine);

      while (lines.length && !lines.at(-1).trim()) {
        lines.pop();
      }

      if (lines.length && /^\d+$/.test(lines.at(-1).trim())) {
        lines.pop();
      }

      return lines;
    })
    .join("\n");
}

function formatRutgersAnswer(markdown) {
  return markdown
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseRutgersAnswerPdf(rawText) {
  const lines = cleanRutgersPdfText(rawText).split("\n");
  const entries = new Map();
  let currentId = null;
  let previousId = null;
  let currentLines = [];

  function parseExerciseId(id) {
    const match = id.match(/^(\d+)\.(\d+)-(\d+)$/);
    if (!match) {
      return null;
    }

    return {
      chapter: Number(match[1]),
      section: Number(match[2]),
      item: Number(match[3]),
    };
  }

  function normalizeRutgersHeadingId(id) {
    const previous = previousId ? parseExerciseId(previousId) : null;
    const current = parseExerciseId(id);
    if (!previous || !current || !entries.has(id) || current.item !== previous.item + 1) {
      return id;
    }

    const candidate = `${previous.chapter}.${previous.section}-${current.item}`;
    return entries.has(candidate) ? id : candidate;
  }

  function finish() {
    if (!currentId) {
      return;
    }

    const markdown = formatRutgersAnswer(currentLines.join("\n"));
    if (markdown) {
      entries.set(currentId, markdown);
    }
  }

  for (const line of lines) {
    const match = line.trim().match(/^(?:Exercise|Problem)\s+(\d+(?:\.\d+)?-\d+)\b/);
    if (match) {
      finish();
      currentId = normalizeRutgersHeadingId(match[1]);
      previousId = currentId;
      currentLines = [];
      continue;
    }

    if (currentId) {
      currentLines.push(line);
    }
  }

  finish();
  return entries;
}

function getRutgersSourceId(problem, sourceChapter) {
  if (problem.type === "exercise") {
    return `${sourceChapter}.${problem.sectionNumber}-${problem.itemNumber}`;
  }

  return `${sourceChapter}-${problem.itemNumber}`;
}

async function readRutgersChapter(sourceChapter, rutgersCache) {
  if (rutgersCache.has(sourceChapter)) {
    return rutgersCache.get(sourceChapter);
  }

  await fs.mkdir(rutgersAnswerDir, { recursive: true });

  const pdfPath = path.join(rutgersAnswerDir, `Ch${sourceChapter}.pdf`);
  if (!existsSync(pdfPath)) {
    run("curl", ["-L", `${rutgersBaseUrl}/Ch${sourceChapter}.pdf`, "-o", pdfPath], {
      stdio: "inherit",
      encoding: "buffer",
    });
  }

  const rawText = run("pdftotext", ["-raw", "-enc", "UTF-8", pdfPath, "-"]);
  const parsed = parseRutgersAnswerPdf(rawText);
  rutgersCache.set(sourceChapter, parsed);
  return parsed;
}

async function getRutgersAnswer(problem, rutgersCache) {
  const sourceChapter = rutgersChapterMap.get(problem.chapter);
  if (!sourceChapter) {
    return null;
  }

  const sourceId = getRutgersSourceId(problem, sourceChapter);
  const entries = await readRutgersChapter(sourceChapter, rutgersCache);
  const markdown = entries.get(sourceId);
  if (!markdown) {
    return null;
  }

  return {
    markdown,
    sourcePath: `Ch${sourceChapter}.pdf (${problem.type === "exercise" ? "Exercise" : "Problem"} ${sourceId})`,
    sourceUrl: `${rutgersBaseUrl}/Ch${sourceChapter}.pdf`,
  };
}

async function readIfExists(filePath) {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

async function importAnswers(problems) {
  await ensureAnswerRepo();

  const sectionCache = new Map();
  const rutgersCache = new Map();
  const answers = {};

  for (const problem of problems) {
    const chapDir = `Chap${String(problem.chapter).padStart(2, "0")}`;
    let markdown = null;
    let sourcePath = null;

    if (problem.type === "exercise" && problem.section) {
      sourcePath = path.join(answerDocsDir, chapDir, `${problem.section}.md`);
      const sectionMarkdown = await readIfExists(sourcePath);
      if (sectionMarkdown !== null) {
        if (!sectionCache.has(sourcePath)) {
          sectionCache.set(sourcePath, parseSectionAnswerFile(sectionMarkdown));
        }
        markdown = sectionCache.get(sourcePath).get(problem.id) ?? null;
      }
    } else {
      sourcePath = path.join(answerDocsDir, chapDir, "Problems", `${problem.id}.md`);
      const chapterMarkdown = await readIfExists(sourcePath);
      if (chapterMarkdown !== null) {
        markdown = stripLeadingProblemQuote(chapterMarkdown);
      }
    }

    const repoRelativePath = sourcePath && sourcePath.startsWith(answerDocsDir)
      ? path.relative(answerRepoDir, sourcePath).replaceAll(path.sep, "/")
      : null;

    const normalizedMarkdown = markdown === null ? null : rewriteAnswerMarkdown(markdown);
    let status =
      markdown === null || isPlaceholderAnswer(normalizedMarkdown)
        ? "missing"
        : normalizedMarkdown.trim()
          ? "available"
          : "empty";
    let finalMarkdown = status === "available" ? normalizedMarkdown : "";
    let finalSourcePath = repoRelativePath;
    let finalSourceUrl = repoRelativePath
      ? `https://github.com/icefox-saber/CLRS/blob/main/${repoRelativePath}`
      : null;

    if (status !== "available") {
      const rutgersAnswer = await getRutgersAnswer(problem, rutgersCache);
      if (rutgersAnswer) {
        status = "available";
        finalMarkdown = rutgersAnswer.markdown;
        finalSourcePath = rutgersAnswer.sourcePath;
        finalSourceUrl = rutgersAnswer.sourceUrl;
      }
    }

    answers[problem.id] = {
      problemId: problem.id,
      status,
      markdown: finalMarkdown,
      sourcePath: finalSourcePath,
      sourceUrl: finalSourceUrl,
    };
  }

  return answers;
}

function countByChapter(problems, answers) {
  return assignedChapters.map((chapter) => {
    const chapterProblems = problems.filter((problem) => problem.chapter === chapter);
    return {
      chapter,
      title: chapterTitles[chapter],
      topicNumber: topicByChapter.get(chapter)?.topicNumber ?? 0,
      total: chapterProblems.length,
      exercises: chapterProblems.filter((problem) => problem.type === "exercise").length,
      chapterProblems: chapterProblems.filter((problem) => problem.type === "chapter-problem").length,
      answered: chapterProblems.filter((problem) => answers[problem.id]?.status === "available").length,
      emptyAnswers: chapterProblems.filter((problem) => answers[problem.id]?.status === "empty").length,
      missingAnswers: chapterProblems.filter((problem) => answers[problem.id]?.status === "missing").length,
      needsReview: chapterProblems.filter((problem) => problem.needsReview).length,
      needsFigureReview: chapterProblems.filter((problem) => problem.needsFigureReview).length,
    };
  });
}

function makeReviewReport(problems, answers, stats) {
  const figureProblems = problems.filter((problem) => problem.needsFigureReview);
  const reviewProblems = problems.filter((problem) => problem.needsReview);
  const unavailableAnswers = problems.filter((problem) => answers[problem.id]?.status !== "available");
  const lines = [
    "# CLRS Study Data Review",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Counts By Chapter",
    "",
    "| Chapter | Problems | Exercises | Chapter Problems | Answers | Empty Answer Files | Missing Answers | Figure Review | Parse Review |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...stats.byChapter.map(
      (row) =>
        `| ${row.chapter} | ${row.total} | ${row.exercises} | ${row.chapterProblems} | ${row.answered} | ${row.emptyAnswers} | ${row.missingAnswers} | ${row.needsFigureReview} | ${row.needsReview} |`,
    ),
    "",
    "## Needs Parse Review",
    "",
    reviewProblems.length
      ? reviewProblems.map((problem) => `- ${problem.id} (PDF page ${problem.sourcePage})`).join("\n")
      : "No short or malformed extracted statements were detected.",
    "",
    "## Needs Figure Or Table Review",
    "",
    figureProblems.length
      ? figureProblems.map((problem) => `- ${problem.id} (PDF page ${problem.sourcePage})`).join("\n")
      : "No figure or table references were detected.",
    "",
    "## Answer Availability",
    "",
    "Answers are imported from icefox-saber/CLRS first, then from the Rutgers CLRS solution PDFs when the primary source is unavailable.",
    "",
    unavailableAnswers.length
      ? unavailableAnswers.map((problem) => `- ${problem.id}: ${answers[problem.id]?.status ?? "missing"}`).join("\n")
      : "All extracted problems have imported answers.",
    "",
    "## Spot-Check Targets",
    "",
    "- Early section exercise: 2.2-1",
    "- Early chapter problem: 2-1",
    "- Middle section exercise: 14.1-1",
    "- Middle chapter problem: 15-1",
    "- Late section exercise: 34.2-1",
    "- Late chapter problem: 34-1",
    "",
  ];

  return lines.join("\n");
}

async function main() {
  await fs.mkdir(path.join(rootDir, "src", "data"), { recursive: true });
  await fs.mkdir(path.join(rootDir, "data"), { recursive: true });

  const problems = parseProblemsFromPdf();
  const answers = await importAnswers(problems);
  const byChapter = countByChapter(problems, answers);
  const metadata = {
    generatedAt: new Date().toISOString(),
    assignedChapters,
    topics,
    byChapter,
    totals: {
      problems: problems.length,
      answered: problems.filter((problem) => answers[problem.id]?.status === "available").length,
      emptyAnswers: problems.filter((problem) => answers[problem.id]?.status === "empty").length,
      missingAnswers: problems.filter((problem) => answers[problem.id]?.status === "missing").length,
      needsReview: problems.filter((problem) => problem.needsReview).length,
      needsFigureReview: problems.filter((problem) => problem.needsFigureReview).length,
    },
  };

  await fs.writeFile(path.join(rootDir, "src", "data", "problems.json"), `${JSON.stringify(problems, null, 2)}\n`);
  await fs.writeFile(path.join(rootDir, "src", "data", "answers.json"), `${JSON.stringify(answers, null, 2)}\n`);
  await fs.writeFile(path.join(rootDir, "src", "data", "metadata.json"), `${JSON.stringify(metadata, null, 2)}\n`);
  await fs.writeFile(path.join(rootDir, "data", "review-report.md"), makeReviewReport(problems, answers, metadata));

  console.log(`Generated ${problems.length} problems.`);
  for (const row of byChapter) {
    console.log(
      `Chapter ${row.chapter}: ${row.total} problems, ${row.answered} answers, ${row.emptyAnswers} empty, ${row.missingAnswers} missing`,
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
