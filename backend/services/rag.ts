import { GoogleGenAI } from "@google/genai";
import { EmbeddingService } from "./embeddings.js";
import {
  VectorStore,
  SearchResult,
  SearchOptions,
} from "./vector-store.js";

interface RAGQueryOptions extends SearchOptions {
  model?: string;
  systemInstruction?: string;
}

interface RAGResponse {
  query: string;
  answer: string;
  citations: SearchResult[];
}

interface RAGStreamResponse {
  query: string;
  citations: SearchResult[];
  stream: AsyncIterable<any> | null;
}

export interface RAGEngine {
  answer(query: string, options?: RAGQueryOptions): Promise<RAGResponse>;
  answerStream(
    query: string,
    options?: RAGQueryOptions,
  ): Promise<RAGStreamResponse>;
}

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

function buildPrompt(
  query: string,
  chunks: SearchResult[],
  customInstruction?: string,
): string {
  const system =
    customInstruction ||
    `You are a knowledgeable assistant answering questions based strictly on the provided documentation.

CRITICAL INSTRUCTIONS:
1. Answer the question using ONLY the facts directly mentioned in the REFERENCE PASSAGES below.
2. If the passages do not contain enough information to answer the question, state:
   "I cannot find the answer to this question in the provided documentation."
3. Do NOT speculate or use external knowledge.
4. Always cite the passage number (e.g. [1], [2]) when making statements.`;

  const formattedPassages = chunks
    .map((chunk, index) => {
      const title = (chunk.metadata.title as string) || chunk.documentId;
      return `[${index + 1}] Document: ${title} (Chunk #${chunk.chunkIndex})\n${chunk.text}`;
    })
    .join("\n\n");

  return `${system}

--- REFERENCE PASSAGES ---
${formattedPassages}
--------------------------

USER QUESTION: ${query}
GROUNDED ANSWER (with [citations]):`;
}

export function createRAGEngine(
  embedder: Pick<EmbeddingService, "embedQuery">,
  vectorStore: Pick<VectorStore, "similaritySearch">,
  apiKey?: string,
  aiClient?: GoogleGenAI,
): RAGEngine {
  const ai =
    aiClient ??
    (() => {
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) throw new Error("Gemini api key not found");
      return new GoogleGenAI({ apiKey: key });
    })();

  async function preparePrompt(
    query: string,
    options?: RAGQueryOptions,
  ): Promise<{ citations: SearchResult[]; prompt: string | null }> {
    if (!query || query.trim().length === 0) {
      throw new Error("Query must not be empty");
    }

    const queryVector = await embedder.embedQuery(query);
    const citations = await vectorStore.similaritySearch(queryVector, options);

    if (citations.length === 0) {
      return { citations: [], prompt: null };
    }

    return {
      citations,
      prompt: buildPrompt(query, citations, options?.systemInstruction),
    };
  }

  async function answer(
    query: string,
    options?: RAGQueryOptions,
  ): Promise<RAGResponse> {
    const { citations, prompt } = await preparePrompt(query, options);

    if (prompt === null) {
      return {
        query,
        answer:
          "I cannot find any relevant documents in the knowledge base to answer your question.",
        citations: [],
      };
    }

    const response = await ai.models.generateContent({
      model: options?.model || DEFAULT_MODEL,
      contents: prompt,
    });

    const answerText = response.text || "No response generated.";

    return {
      query,
      answer: answerText,
      citations,
    };
  }

  async function answerStream(
    query: string,
    options?: RAGQueryOptions,
  ): Promise<RAGStreamResponse> {
    const { citations, prompt } = await preparePrompt(query, options);

    if (prompt === null) {
      return {
        query,
        citations: [],
        stream: null,
      };
    }

    const stream = await ai.models.generateContentStream({
      model: options?.model || DEFAULT_MODEL,
      contents: prompt,
    });

    return { query, citations, stream };
  }

  return { answer, answerStream };
}
