import rawAnswers from "../data/answers.json";
import rawMetadata from "../data/metadata.json";
import rawProblems from "../data/problems.json";
import type { AnswerEntry, Metadata, Problem } from "../types";

export const problems = rawProblems as Problem[];
export const answers = rawAnswers as Record<string, AnswerEntry>;
export const metadata = rawMetadata as Metadata;

export const chapters = metadata.byChapter;
export const topics = metadata.topics;

