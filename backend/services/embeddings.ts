import { GoogleGenAI } from "@google/genai";

export interface EmbeddingOptions {
  outputDimensionality?: number;
}

export interface EmbeddingService {
  embedQuery(text: string, options?: EmbeddingOptions): Promise<number[]>;
  embedChunks(
    chunks: string[],
    options?: EmbeddingOptions,
  ): Promise<number[][]>;
}

const DEFAULT_MODEL = "gemini-embedding-001";
const DEFAULT_DIMENSION = 768;

export function createEmbeddingService(apiKey?: string): EmbeddingService {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not defined. Please set it in your .env or pass it to the constructor.",
    );
  }
  const ai = new GoogleGenAI({ apiKey: key });

  async function embedQuery(
    text: string,
    options?: EmbeddingOptions,
  ): Promise<number[]> {
    if (!text || text.trim().length === 0) {
      throw new Error(
        "Invalid query: text must not be empty or whitespace only",
      );
    }

    const response = await ai.models.embedContent({
      model: DEFAULT_MODEL,
      contents: text,
      config: {
        outputDimensionality:
          options?.outputDimensionality ?? DEFAULT_DIMENSION,
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error("Gemini API failed to return embedding values");
    }

    return values;
  }

  async function embedChunks(
    chunks: string[],
    options?: EmbeddingOptions,
  ): Promise<number[][]> {
    if (!chunks || chunks.length === 0) {
      throw new Error("Invalid chunks: array must not be empty");
    }

    for (let i = 0; i < chunks.length; i++) {
      if (!chunks[i] || chunks[i].trim().length === 0) {
        throw new Error(`Chunk at index ${i} is empty or whitespace only`);
      }
    }

    const response = await ai.models.embedContent({
      model: DEFAULT_MODEL,
      contents: chunks,
      config: {
        outputDimensionality:
          options?.outputDimensionality ?? DEFAULT_DIMENSION,
      },
    });

    if (!response.embeddings || response.embeddings.length !== chunks.length) {
      throw new Error(
        `Embedding count mismatch: expected ${chunks.length}, received ${response.embeddings?.length ?? 0}`,
      );
    }

    return response.embeddings.map((e, index) => {
      if (!e.values || e.values.length === 0) {
        throw new Error(`Missing embedding values for chunk at index ${index}`);
      }
      return e.values;
    });
  }

  return { embedQuery, embedChunks };
}
