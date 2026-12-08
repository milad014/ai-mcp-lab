export interface TextAnalysis {
  characters: number;
  charactersWithoutWhitespace: number;
  words: number;
  lines: number;
  readingTimeMinutes: number;
}

/** Analyze plain text without relying on locale-sensitive external services. */
export function analyzeText(input: string): TextAnalysis {
  const normalized = input.trim();
  const words = normalized.length === 0 ? [] : normalized.split(/\s+/u);

  return {
    characters: input.length,
    charactersWithoutWhitespace: input.replace(/\s/gu, "").length,
    words: words.length,
    lines: input.length === 0 ? 0 : input.split(/\r\n|\r|\n/u).length,
    readingTimeMinutes: words.length === 0 ? 0 : Math.max(1, Math.ceil(words.length / 200)),
  };
}

export function buildReviewPrompt(code: string, language: string): string {
  return [
    `Review the following ${language} code as a pragmatic senior engineer.`,
    "Identify correctness bugs, edge cases, readability issues, and security risks.",
    "Prioritize findings by severity and explain why each matters.",
    "Suggest focused improvements; do not rewrite everything unnecessarily.",
    "If there are no significant issues, say so and mention remaining trade-offs.",
    "",
    "Code:",
    "```" + language,
    code,
    "```",
  ].join("\n");
}
