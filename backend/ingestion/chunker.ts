export interface ChunkOptions {
  chunkSize?: number;
  chunkOverlap?: number;
  seperators?: string[];
}

interface DocumentChunk {
  text: string;
  index: number;
  startOffset: number;
  endOffset: number;
}

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 200;
const DEFAULT_SEPARATORS = ["\n\n", "\n", ". ", " ", ""];

export function chunkText(
  text: string,
  options?: ChunkOptions,
): DocumentChunk[] {
  const chunkSize = options?.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const chunkOverlap = options?.chunkOverlap ?? DEFAULT_CHUNK_OVERLAP;
  const seperators = options?.seperators ?? DEFAULT_SEPARATORS;

  if (chunkOverlap >= chunkSize) {
    throw new Error("chunkoverlap must be strictly less that chunk size");
  }

  if (!text || text.trim().length === 0) return [];

  const pieces = splitTextRecursively(text, seperators, chunkSize);

  return mergePieces(text, pieces, chunkSize, chunkOverlap);
}

function splitTextRecursively(
  text: string,
  seperators: string[],
  chunkSize: number,
): string[] {
  if (text.length <= chunkSize) return [text];

  if (seperators.length === 0) {
    const slices: string[] = [];
    for (let i = 0; i < text.length; i += chunkSize) {
      slices.push(text.slice(i, i + chunkSize));
    }
    return slices;
  }

  let selectedSeparatorIndex = -1;
  for (let i = 0; i < seperators.length; i++) {
    const sep = seperators[i];
    if (sep === "" || text.includes(sep)) {
      selectedSeparatorIndex = i;
      break;
    }
  }

  if (selectedSeparatorIndex === -1) {
    return [text];
  }

  const sep = seperators[selectedSeparatorIndex];
  const nextSeperators = seperators.slice(selectedSeparatorIndex + 1);

  const rawSplits = sep === "" ? Array.from(text) : text.split(sep);

  const pieces: string[] = [];
  for (let i = 0; i < rawSplits.length; i++) {
    let part = rawSplits[i];

    if (sep !== "" && i < rawSplits.length - 1) {
      part += sep;
    }

    if (part.length === 0) continue;

    if (part.length <= chunkSize) {
      pieces.push(part);
    } else {
      const subPieces = splitTextRecursively(part, nextSeperators, chunkSize);
      pieces.push(...subPieces);
    }
  }
  return pieces;
}

function mergePieces(
  originalText: string,
  pieces: string[],
  chunkSize: number,
  chunkOverlap: number,
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let currentPieces: string[] = [];
  let currentLength = 0;
  let searchCursor = 0;

  const flushChunk = (): void => {
    const chunkTextValue = currentPieces.join("").trim();
    if (chunkTextValue.length === 0) return;

    const startOffset = originalText.indexOf(chunkTextValue, searchCursor);
    const actualStart = startOffset !== -1 ? startOffset : searchCursor;

    chunks.push({
      text: chunkTextValue,
      index: chunks.length,
      startOffset: actualStart,
      endOffset: actualStart + chunkTextValue.length,
    });
    searchCursor = actualStart;
  };

  for (const piece of pieces) {
    if (piece.length === 0) continue;

    if (currentLength + piece.length > chunkSize && currentPieces.length > 0) {
      flushChunk();

      const overlapPieces: string[] = [];
      let overlapLength = 0;

      for (let i = currentPieces.length - 1; i >= 0; i--) {
        const p = currentPieces[i];
        if (overlapLength + p.length <= chunkOverlap) {
          overlapPieces.unshift(p);
          overlapLength += p.length;
        } else {
          break;
        }
      }
      currentPieces = overlapPieces;
      currentLength = overlapLength;
    }
    currentPieces.push(piece);
    currentLength += piece.length;
  }

  if (currentPieces.length > 0) {
    flushChunk();
  }

  return chunks;
}
