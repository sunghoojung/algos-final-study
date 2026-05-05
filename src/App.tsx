import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  EyeOff,
  Flag,
  Filter,
  RotateCcw,
  Search,
  Upload,
} from "lucide-react";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { answers, chapters, metadata, problems, topics } from "./lib/studyData";
import type { AnswerEntry, AnswerStatus, Confidence, Problem, ProgressStore } from "./types";

const storageKey = "clrs-final-study-progress-v1";
const defaultProgress = { done: false, flagged: false, confidence: "unset" as Confidence };

type AnswerFilter = "all" | "answered" | "unanswered";

function loadProgress(): ProgressStore {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as ProgressStore) : {};
  } catch {
    return {};
  }
}

function answerLabel(status: AnswerStatus) {
  if (status === "available") {
    return "Answered";
  }
  if (status === "empty") {
    return "Empty file";
  }
  return "Unavailable";
}

function formatChapterList(chaptersForTopic: number[]) {
  if (chaptersForTopic.length === 6 && chaptersForTopic[0] === 20 && chaptersForTopic[5] === 25) {
    return "20-25";
  }
  return chaptersForTopic.join(", ");
}

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

function groupProblems(items: Problem[]) {
  const groups = new Map<string, { label: string; items: Problem[] }>();
  for (const problem of items) {
    const key = `${problem.chapter}:${problem.section ?? "problems"}`;
    const label = problem.section
      ? `${problem.section} ${problem.sectionTitle}`
      : `Chapter ${problem.chapter} Problems`;

    if (!groups.has(key)) {
      groups.set(key, { label, items: [] });
    }
    groups.get(key)!.items.push(problem);
  }
  return [...groups.values()];
}

function getProgress(progress: ProgressStore, id: string) {
  return { ...defaultProgress, ...progress[id] };
}

const inlineMathComponents: Components = {
  p: ({ children }) => <>{children}</>,
};

function MathMarkdown({ children, inline = false }: { children: string; inline?: boolean }) {
  return (
    <ReactMarkdown
      components={inline ? inlineMathComponents : undefined}
      rehypePlugins={[rehypeKatex]}
      remarkPlugins={[remarkMath]}
    >
      {children}
    </ReactMarkdown>
  );
}

function isProgressStore(value: unknown): value is ProgressStore {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  return Object.values(value).every((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return false;
    }

    const progressItem = item as Partial<ProgressStore[string]>;
    const hasValidState =
      typeof progressItem.done === "boolean" &&
      typeof progressItem.flagged === "boolean" &&
      ["unset", "low", "medium", "high"].includes(progressItem.confidence ?? "");

    return hasValidState && (!progressItem.lastViewedAt || typeof progressItem.lastViewedAt === "string");
  });
}

function App() {
  const [query, setQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [chapterFilter, setChapterFilter] = useState("all");
  const [answerFilter, setAnswerFilter] = useState<AnswerFilter>("all");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [selectedProblemId, setSelectedProblemId] = useState(problems[0]?.id ?? "");
  const [answerVisible, setAnswerVisible] = useState(false);
  const [progress, setProgress] = useState<ProgressStore>(() => loadProgress());
  const [progressMessage, setProgressMessage] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(progress));
  }, [progress]);

  useEffect(() => {
    setAnswerVisible(false);
    if (!selectedProblemId) {
      return;
    }

    setProgress((current) => ({
      ...current,
      [selectedProblemId]: {
        ...defaultProgress,
        ...current[selectedProblemId],
        lastViewedAt: new Date().toISOString(),
      },
    }));
  }, [selectedProblemId]);

  const filteredProblems = useMemo(() => {
    const search = normalizeSearch(query);

    return problems.filter((problem) => {
      const answer = answers[problem.id];
      const itemProgress = getProgress(progress, problem.id);

      if (topicFilter !== "all" && String(problem.topicNumber) !== topicFilter) {
        return false;
      }

      if (chapterFilter !== "all" && String(problem.chapter) !== chapterFilter) {
        return false;
      }

      if (answerFilter === "answered" && answer.status !== "available") {
        return false;
      }

      if (answerFilter === "unanswered" && answer.status === "available") {
        return false;
      }

      if (flaggedOnly && !itemProgress.flagged) {
        return false;
      }

      if (!search) {
        return true;
      }

      return normalizeSearch(`${problem.id} ${problem.title} ${problem.body}`).includes(search);
    });
  }, [answerFilter, chapterFilter, flaggedOnly, progress, query, topicFilter]);

  useEffect(() => {
    if (filteredProblems.length === 0) {
      return;
    }
    if (!filteredProblems.some((problem) => problem.id === selectedProblemId)) {
      setSelectedProblemId(filteredProblems[0].id);
    }
  }, [filteredProblems, selectedProblemId]);

  const grouped = useMemo(() => groupProblems(filteredProblems), [filteredProblems]);
  const selectedProblem = problems.find((problem) => problem.id === selectedProblemId) ?? filteredProblems[0] ?? problems[0];
  const selectedAnswer = answers[selectedProblem.id];
  const selectedProgress = getProgress(progress, selectedProblem.id);

  const doneCount = useMemo(
    () => problems.filter((problem) => getProgress(progress, problem.id).done).length,
    [progress],
  );
  const flaggedCount = useMemo(
    () => problems.filter((problem) => getProgress(progress, problem.id).flagged).length,
    [progress],
  );

  function updateProblemProgress(id: string, patch: Partial<ProgressStore[string]>) {
    setProgress((current) => ({
      ...current,
      [id]: {
        ...defaultProgress,
        ...current[id],
        ...patch,
      },
    }));
  }

  function resetFilters() {
    setQuery("");
    setTopicFilter("all");
    setChapterFilter("all");
    setAnswerFilter("all");
    setFlaggedOnly(false);
  }

  function exportProgress() {
    const payload = {
      app: "clrs-final-study",
      version: 1,
      exportedAt: new Date().toISOString(),
      progress,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `clrs-final-study-progress-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setProgressMessage("Progress exported.");
  }

  async function importProgress(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const importedProgress =
        parsed && typeof parsed === "object" && "progress" in parsed
          ? (parsed as { progress: unknown }).progress
          : parsed;

      if (!isProgressStore(importedProgress)) {
        throw new Error("Invalid progress file.");
      }

      setProgress(importedProgress);
      setProgressMessage("Progress imported.");
    } catch {
      setProgressMessage("Import failed. Choose a valid CLRS progress JSON file.");
    } finally {
      event.target.value = "";
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <div className="eyebrow">Local CLRS final prep</div>
          <h1>CLRS Final Study</h1>
          <p>
            {metadata.totals.problems} assigned problems across {metadata.assignedChapters.length} chapters.
            {` ${metadata.totals.answered}`} imported answers are available.
          </p>
        </div>
        <div className="header-tools">
          <div className="header-stats" aria-label="Study progress">
            <Stat label="Done" value={doneCount} />
            <Stat label="Flagged" value={flaggedCount} />
            <Stat label="Answers" value={metadata.totals.answered} />
            <Stat label="Figure review" value={metadata.totals.needsFigureReview} />
          </div>
          <div className="progress-file-actions" aria-label="Progress file actions">
            <button className="icon-text-button" onClick={exportProgress} type="button">
              <Download size={17} aria-hidden="true" />
              Export
            </button>
            <button className="icon-text-button" onClick={() => importInputRef.current?.click()} type="button">
              <Upload size={17} aria-hidden="true" />
              Import
            </button>
            <input
              accept="application/json,.json"
              className="visually-hidden"
              onChange={importProgress}
              ref={importInputRef}
              type="file"
            />
          </div>
          {progressMessage ? <div className="progress-message">{progressMessage}</div> : null}
        </div>
      </header>

      <div className="app-shell">
        <aside className="topic-panel" aria-label="Topic navigation">
          <div className="panel-title">
            <BookOpen size={18} aria-hidden="true" />
            <span>Topics</span>
          </div>
          <div className="topic-table" role="table" aria-label="Assigned textbook topics">
            <div className="topic-row topic-heading" role="row">
              <span>Topic Number</span>
              <span>Topic</span>
              <span>Textbook Chapters</span>
            </div>
            {topics.map((topic) => (
              <button
                className={`topic-row ${topicFilter === String(topic.topicNumber) ? "active" : ""}`}
                key={topic.topicNumber}
                onClick={() => {
                  setTopicFilter(String(topic.topicNumber));
                  setChapterFilter("all");
                }}
                type="button"
              >
                <span>{topic.topicNumber}</span>
                <span>{topic.title}</span>
                <span>{formatChapterList(topic.chapters)}</span>
              </button>
            ))}
          </div>

          <div className="chapter-list">
            {chapters.map((chapter) => (
              <button
                className={`chapter-pill ${chapterFilter === String(chapter.chapter) ? "active" : ""}`}
                key={chapter.chapter}
                onClick={() => {
                  setChapterFilter(String(chapter.chapter));
                  setTopicFilter("all");
                }}
                type="button"
              >
                <span>Ch {chapter.chapter}</span>
                <strong>{chapter.total}</strong>
              </button>
            ))}
          </div>
        </aside>

        <main className="workspace">
          <section className="toolbar" aria-label="Filters">
            <label className="search-box">
              <Search size={18} aria-hidden="true" />
              <input
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search problem ID or text"
                type="search"
                value={query}
              />
            </label>

            <div className="filter-row">
              <label>
                <span>Topic</span>
                <select onChange={(event) => setTopicFilter(event.target.value)} value={topicFilter}>
                  <option value="all">All topics</option>
                  {topics.map((topic) => (
                    <option key={topic.topicNumber} value={topic.topicNumber}>
                      {topic.topicNumber}. {topic.title}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Chapter</span>
                <select onChange={(event) => setChapterFilter(event.target.value)} value={chapterFilter}>
                  <option value="all">All chapters</option>
                  {chapters.map((chapter) => (
                    <option key={chapter.chapter} value={chapter.chapter}>
                      {chapter.chapter}. {chapter.title}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Answers</span>
                <select onChange={(event) => setAnswerFilter(event.target.value as AnswerFilter)} value={answerFilter}>
                  <option value="all">All</option>
                  <option value="answered">Answered</option>
                  <option value="unanswered">Unavailable or empty</option>
                </select>
              </label>

              <button
                className={`icon-text-button ${flaggedOnly ? "active" : ""}`}
                onClick={() => setFlaggedOnly((value) => !value)}
                type="button"
              >
                <Flag size={17} aria-hidden="true" />
                Flagged
              </button>

              <button className="icon-button" onClick={resetFilters} title="Reset filters" type="button">
                <RotateCcw size={17} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section className="problem-list-panel" aria-label="Problem list">
            <div className="list-header">
              <div>
                <div className="panel-title">
                  <Filter size={17} aria-hidden="true" />
                  <span>Problem Set</span>
                </div>
                <p>{filteredProblems.length} matching problems</p>
              </div>
            </div>

            <div className="problem-list">
              {filteredProblems.length === 0 ? (
                <div className="empty-state">No problems match the current filters.</div>
              ) : (
                grouped.map((group) => (
                  <div className="problem-group" key={group.label}>
                    <h2>{group.label}</h2>
                    {group.items.map((problem) => {
                      const itemAnswer = answers[problem.id];
                      const itemProgress = getProgress(progress, problem.id);
                      return (
                        <button
                          className={`problem-row ${selectedProblem.id === problem.id ? "active" : ""}`}
                          key={problem.id}
                          onClick={() => setSelectedProblemId(problem.id)}
                          type="button"
                        >
                          <span className="row-status" aria-hidden="true">
                            {itemProgress.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                          </span>
                          <span className="row-main">
                            <span className="row-title">
                              <strong>{problem.id}</strong>
                              {problem.starred ? <span className="starred">Starred</span> : null}
                              {itemProgress.flagged ? <Flag size={14} aria-label="Flagged" /> : null}
                            </span>
                            <span>
                              <MathMarkdown inline>{problem.title}</MathMarkdown>
                            </span>
                          </span>
                          <span className={`answer-chip ${itemAnswer.status}`}>{answerLabel(itemAnswer.status)}</span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </section>

          <ProblemDetail
            answer={selectedAnswer}
            answerVisible={answerVisible}
            onAnswerVisibleChange={setAnswerVisible}
            onProgressChange={(patch) => updateProblemProgress(selectedProblem.id, patch)}
            problem={selectedProblem}
            progress={selectedProgress}
          />
        </main>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function ProblemDetail({
  answer,
  answerVisible,
  onAnswerVisibleChange,
  onProgressChange,
  problem,
  progress,
}: {
  answer: AnswerEntry;
  answerVisible: boolean;
  onAnswerVisibleChange: (visible: boolean) => void;
  onProgressChange: (patch: Partial<ProgressStore[string]>) => void;
  problem: Problem;
  progress: ProgressStore[string];
}) {
  return (
    <article className="detail-panel" aria-label="Problem detail">
      <div className="detail-header">
        <div>
          <div className="detail-kicker">
            Topic {problem.topicNumber} / Chapter {problem.chapter}
          </div>
          <h2>
            {problem.id} <MathMarkdown inline>{problem.title}</MathMarkdown>
          </h2>
        </div>
        <div className={`answer-chip ${answer.status}`}>{answerLabel(answer.status)}</div>
      </div>

      <div className="metadata-row">
        <span>{problem.sectionTitle}</span>
        <span>PDF page {problem.sourcePage}</span>
        {problem.needsFigureReview ? (
          <span className="warn-chip">
            <AlertTriangle size={14} aria-hidden="true" />
            Figure/table
          </span>
        ) : null}
        {problem.needsReview ? (
          <span className="warn-chip">
            <AlertTriangle size={14} aria-hidden="true" />
            Parse review
          </span>
        ) : null}
      </div>

      <div className="progress-controls" aria-label="Progress controls">
        <button
          className={`icon-text-button ${progress.done ? "active success" : ""}`}
          onClick={() => onProgressChange({ done: !progress.done })}
          type="button"
        >
          <CheckCircle2 size={17} aria-hidden="true" />
          Done
        </button>
        <button
          className={`icon-text-button ${progress.flagged ? "active warning" : ""}`}
          onClick={() => onProgressChange({ flagged: !progress.flagged })}
          type="button"
        >
          <Flag size={17} aria-hidden="true" />
          Flag
        </button>
        <label>
          <span>Confidence</span>
          <select
            onChange={(event) => onProgressChange({ confidence: event.target.value as Confidence })}
            value={progress.confidence}
          >
            <option value="unset">Unset</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
      </div>

      <section className="problem-statement">
        <h3>Problem</h3>
        <div className="markdown-problem">
          <MathMarkdown>{problem.body}</MathMarkdown>
        </div>
      </section>

      <section className="answer-section">
        <div className="answer-header">
          <h3>Answer</h3>
          {answer.status === "available" ? (
            <button
              className="icon-text-button primary"
              onClick={() => onAnswerVisibleChange(!answerVisible)}
              type="button"
            >
              {answerVisible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              {answerVisible ? "Hide answer" : "Reveal answer"}
            </button>
          ) : null}
        </div>

        {answer.status === "available" && answerVisible ? (
          <div className="markdown-answer">
            <ReactMarkdown
              rehypePlugins={[rehypeKatex]}
              remarkPlugins={[remarkMath]}
              components={{
                a: ({ children, href }) => (
                  <a href={href} rel="noreferrer" target="_blank">
                    {children}
                  </a>
                ),
              }}
            >
              {answer.markdown}
            </ReactMarkdown>
          </div>
        ) : null}

        {answer.status === "available" && !answerVisible ? (
          <div className="answer-placeholder">Answer hidden.</div>
        ) : null}

        {answer.status === "empty" ? (
          <div className="answer-placeholder">The configured answer source exists for this problem, but it is empty.</div>
        ) : null}

        {answer.status === "missing" ? (
          <div className="answer-placeholder">Answer unavailable from the configured sources for this problem.</div>
        ) : null}
      </section>
    </article>
  );
}

export default App;
