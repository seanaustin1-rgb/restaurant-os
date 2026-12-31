import { describe, expect, it } from "vitest";
import { parseQuizText } from "./quiz-import";
describe("quiz import", () => {
  it("skips a title, joins wrapped lines and accepts the answer's own words", () => {
    expect(parseQuizText("Bourbon quiz\n\n1. Which grain\nleads bourbon?\nA. Corn, which is\nsweet\nB. Rye\nCorrect answer: rye\nExplanation: Read\nthe label.")).toEqual([
      { prompt: "Which grain leads bourbon?", options: ["Corn, which is sweet", "Rye"], answerIndex: 1, explanation: "Read the label." }]);
  });
  it("skips a title above questions whose labels Word turned into lists", () => {
    expect(parseQuizText("Bourbon quiz\n\nGrain?\n\nCorn\n\nRye\n\nAnswer: B\n\nNew oak is required.\n\nTrue\n\nFalse\n\nAnswer: A")).toMatchObject([
      { prompt: "Grain?", options: ["Corn", "Rye"], answerIndex: null }, { prompt: "New oak is required.", options: ["True", "False"], answerIndex: null }]);
  });
  it("never guesses which choice a letter meant when the file had no letters", () => {
    const text = (answer: string) => `Which wine pairs with steak?\n\nChoose the best answer.\n\nRiesling\n\nCabernet\n\nAnswer: ${answer}`;
    expect(parseQuizText(text("B"))[0].answerIndex).toBeNull();
    expect(parseQuizText(text("Cabernet"))[0]).toMatchObject({ options: ["Choose the best answer.", "Riesling", "Cabernet"], answerIndex: 2 });
  });
  it("leaves missing or impossible answers for a person to mark", () => {
    const quiz = parseQuizText("Grain?\nA. Corn\nB. Rye\n\nColor?\nA. Red\nB. White\nAnswer: D");
    expect(quiz.map(q => q.answerIndex)).toEqual([null, null]);
  });
  it("names the question that needs fixing", () => {
    expect(() => parseQuizText("1. Grain?\nA. Corn\nB. Rye\n\n2. Color?\nA. Red")).toThrow(/Question 2 needs 2 to 6/);
    expect(() => parseQuizText("1. Grain?\nA. Corn\nB. Rye\nA. Red\nB. White")).toThrow(/Question 1 has two choices marked A/);
    expect(() => parseQuizText("Grain?\n\nCorn\n\nRye\n\nColor?\n\nRed\n\nAnswer: A")).toThrow(/looks like two questions/);
    expect(() => parseQuizText("A. Corn")).toThrow(/Start with a question/);
  });
});
