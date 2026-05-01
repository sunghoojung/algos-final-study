export type ProblemType = "exercise" | "chapter-problem";
export type AnswerStatus = "available" | "missing" | "empty";
export type Confidence = "unset" | "low" | "medium" | "high";

export interface Problem {
  id: string;
  chapter: number;
  chapterTitle: string;
  topicNumber: number;
  topicTitle: string;
  section: string | null;
  sectionTitle: string;
  sectionNumber: number | null;
  itemNumber: number;
  type: ProblemType;
  title: string;
  body: string;
  sourcePage: number;
  starred: boolean;
  needsReview: boolean;
  needsFigureReview: boolean;
}

export interface AnswerEntry {
  problemId: string;
  status: AnswerStatus;
  markdown: string;
  sourcePath: string | null;
  sourceUrl: string | null;
}

export interface TopicMetadata {
  topicNumber: number;
  title: string;
  chapters: number[];
}

export interface ChapterStats {
  chapter: number;
  title: string;
  topicNumber: number;
  total: number;
  exercises: number;
  chapterProblems: number;
  answered: number;
  emptyAnswers: number;
  missingAnswers: number;
  needsReview: number;
  needsFigureReview: number;
}

export interface Metadata {
  generatedAt: string;
  assignedChapters: number[];
  topics: TopicMetadata[];
  byChapter: ChapterStats[];
  totals: {
    problems: number;
    answered: number;
    emptyAnswers: number;
    missingAnswers: number;
    needsReview: number;
    needsFigureReview: number;
  };
}

export interface ProblemProgress {
  done: boolean;
  flagged: boolean;
  confidence: Confidence;
  lastViewedAt?: string;
}

export type ProgressStore = Record<string, ProblemProgress>;

