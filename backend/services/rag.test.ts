import { describe, it, expect, vi } from "vitest";
import { createRAGEngine } from "./rag.js";
import { EmbeddingService } from "./embeddings.js";
import { VectorStore, SearchResult } from "./vector-store.js";
import { GoogleGenAI } from "@google/genai";

const mockEmbedder: Pick<EmbeddingService, "embedQuery"> = {
  async embedQuery(): Promise<number[]> {
    return [0.1, 0.2, 0.3];
  },
};

function createMockVectorStore(
  searchResults: SearchResult[] = [],
): Pick<VectorStore, "similaritySearch"> {
  return {
    async similaritySearch(): Promise<SearchResult[]> {
      return searchResults;
    },
  };
}

describe("createRAGEngine", () => {
  it("should throw an error for empty or whitespace queries", async () => {
    const engine = createRAGEngine(
      mockEmbedder,
      createMockVectorStore(),
      "dummy_key",
    );
    await expect(engine.answer("")).rejects.toThrow("Query must not be empty");
    await expect(engine.answer("   ")).rejects.toThrow(
      "Query must not be empty",
    );
  });

  it("should return immediate fallback without calling LLM when no relevant chunks are found", async () => {
    const mockGenerateContent = vi.fn();
    const mockAi = {
      models: { generateContent: mockGenerateContent },
    } as unknown as GoogleGenAI;

    const engine = createRAGEngine(
      mockEmbedder,
      createMockVectorStore([]),
      undefined,
      mockAi,
    );

    const response = await engine.answer("What is quantum computing?");

    expect(response.query).toBe("What is quantum computing?");
    expect(response.answer).toContain(
      "I cannot find any relevant documents in the knowledge base",
    );
    expect(response.citations).toEqual([]);
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("should construct grounded prompt with passage citations and return LLM answer", async () => {
    const fakeChunk: SearchResult = {
      id: "policy#chunk-0",
      documentId: "policy",
      text: "Employees receive $500 home office equipment stipend after 90 days.",
      chunkIndex: 0,
      startOffset: 0,
      endOffset: 68,
      similarity: 0.88,
      distance: 0.12,
      metadata: { title: "Remote Work Policy" },
    };

    const mockGenerateContent = vi.fn().mockResolvedValue({
      text: "Employees are eligible for a $500 stipend after 90 days [1].",
    });

    const mockAi = {
      models: { generateContent: mockGenerateContent },
    } as unknown as GoogleGenAI;

    const engine = createRAGEngine(
      mockEmbedder,
      createMockVectorStore([fakeChunk]),
      undefined,
      mockAi,
    );

    const response = await engine.answer(
      "How much is the home office allowance?",
    );

    expect(response.query).toBe("How much is the home office allowance?");
    expect(response.answer).toBe(
      "Employees are eligible for a $500 stipend after 90 days [1].",
    );
    expect(response.citations).toHaveLength(1);
    expect(response.citations[0].id).toBe("policy#chunk-0");

    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    const callArgs = mockGenerateContent.mock.calls[0][0];
    expect(callArgs.model).toBe("gemini-3.5-flash-lite");
    expect(callArgs.contents).toContain("--- REFERENCE PASSAGES ---");
    expect(callArgs.contents).toContain(
      "[1] Document: Remote Work Policy (Chunk #0)",
    );
    expect(callArgs.contents).toContain(fakeChunk.text);
    expect(callArgs.contents).toContain(
      "USER QUESTION: How much is the home office allowance?",
    );
  });
});
