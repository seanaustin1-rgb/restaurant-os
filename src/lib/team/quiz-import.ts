import { validateQuestions, type QuizQuestionInput } from "./training-content";
type Draft = { numbered: boolean; lines: string[]; keys: string[]; options: string[]; answer?: string; explanation?: string };
const FORMAT = "Put each answer on its own line starting with A. or B., then a line like Answer: B.";

function finish(draft: Draft, number: number): QuizQuestionInput {
  let { options, lines } = draft, inferred = false;
  // Word turns typed "A." and "B." into automatic lists, and those labels are not part of the text.
  // An Answer line still shows where the question ends, so the lines after the first are its options.
  if (!options.length && draft.answer !== undefined) {
    // Skip a title above the first question.
    if (number === 1 && !lines[0].endsWith("?") && lines[1]?.endsWith("?")) lines = lines.slice(1);
    inferred = true; options = lines.slice(1); lines = lines.slice(0, 1);
    if (options.some(option => option.endsWith("?"))) throw new Error(`Question ${number} looks like two questions. Add an Answer: line after each one.`);
  }
  if (options.length < 2 || options.length > 6) throw new Error(`Question ${number} needs 2 to 6 answer choices. ${FORMAT}`);
  const letter = draft.answer?.match(/^\(?([A-F])\)?[.)]?$/i)?.[1].toUpperCase();
  // With no letters in the file, an extra line would shift "B" onto the wrong choice. A person marks those.
  const answerIndex = letter ? (inferred ? -1 : draft.keys.indexOf(letter))
    : options.findIndex(option => option.toLowerCase() === draft.answer?.toLowerCase());
  return { prompt: lines.join(" "), options, answerIndex: answerIndex >= 0 && answerIndex < options.length ? answerIndex : null,
    explanation: draft.explanation };
}

/** Reads numbered or blank-line-separated questions with A–F choices, Answer: and Explanation:.
 *  Nothing is invented: an answer that is missing or matches no choice stays unmarked for a person. */
export function parseQuizText(text: string): QuizQuestionInput[] {
  const drafts: Draft[] = [];
  let current: Draft | undefined, afterBlank = true;
  const start = (line: string, numbered: boolean) => { drafts.push(current = { numbered, lines: [line], keys: [], options: [] }); };
  for (const raw of text.replaceAll("\r", "").split("\n")) {
    const line = raw.trim();
    if (!line) { afterBlank = true; continue; }
    const newParagraph = afterBlank; afterBlank = false;
    const numbered = line.match(/^\d+[.)]\s+(.+)$/), option = line.match(/^([A-F])[.)]\s+(.+)$/i);
    const answer = line.match(/^(?:correct\s+)?answer\s*:\s*(.*)$/i), explanation = line.match(/^explanation\s*:\s*(.*)$/i);
    if (numbered) {
      // A title above question 1 is not a question.
      if (drafts.length === 1 && current && !current.numbered && !current.options.length && current.answer === undefined) drafts.pop();
      start(numbered[1], true);
    } else if (option && current) {
      const key = option[1].toUpperCase();
      if (current.keys.includes(key)) throw new Error(`Question ${drafts.length} has two choices marked ${key}. Check that each question starts on its own line.`);
      current.keys.push(key); current.options.push(option[2]);
    } else if (answer && current) current.answer = answer[1].trim();
    else if (explanation && current) current.explanation = explanation[1];
    else if (option || answer || explanation) throw new Error("Start with a question, then its answer choices.");
    else if (!current) start(line, false);
    else if (current.explanation !== undefined) { if (newParagraph && current.explanation) start(line, false); else current.explanation = `${current.explanation} ${line}`.trim(); }
    else if (current.answer !== undefined) start(line, false);
    else if (current.options.length) { if (newParagraph) start(line, false); else current.options[current.options.length - 1] += ` ${line}`; }
    else current.lines.push(line);
  }
  if (!drafts.length) throw new Error(`No questions found. ${FORMAT}`);
  return validateQuestions(drafts.map((draft, i) => finish(draft, i + 1)));
}
