interface CleanerOptions {
  normalizeLineBreaks?: boolean;
  stripControlChars?: boolean;
  rejoinHyphenatedWords?: boolean;
  collapseWhitespace?: boolean;
}

export function cleanText(text: string, options?: CleanerOptions): string {
  if (!text || text.length === 0) {
    return "";
  }

  const normalizeLineBreaks = options?.normalizeLineBreaks ?? true;
  const stripControlChars = options?.stripControlChars ?? true;
  const rejoinHyphenatedWords = options?.rejoinHyphenatedWords ?? true;
  const collapseWhitespace = options?.collapseWhitespace ?? true;

  let result = text;

  if (normalizeLineBreaks) {
    result = result.replace(/\r\n|\r/g, "\n");
  }

  if (stripControlChars) {
    result = result.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  }

  if (rejoinHyphenatedWords) {
    result = result.replace(/(\w+)-\s*\n\s*(\w+)/g, "$1$2");
  }

  if (collapseWhitespace) {
    result = result.replace(/[^\S\r\n]+/g, " ");

    result = result
      .split("\n")
      .map((line) => line.trim())
      .join("\n");

    result = result.replace(/\n{3,}/g, "\n\n");
  }

  return result.trim();
}
