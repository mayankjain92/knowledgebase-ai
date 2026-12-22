import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createVectorStore, VectorStore } from "./vector-store.js";
import { IngestionDocument, IngestedChunk } from "../ingestion/pipeline.js";

describe("VectorStore Integration Tests", () => {
  const connectionString =
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgrespassword@localhost:5433/knowledgebase_ai";

  let vectorStore: VectorStore;

  function createTestVector(seed: number): number[] {
    const vec = new Array(768).fill(0);
    vec[0] = Math.sin(seed);
    vec[1] = Math.cos(seed);
    vec[2] = seed * 0.1;

    const mag = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
    return vec.map((v) => v / mag);
  }

  beforeAll(() => {
    vectorStore = createVectorStore(connectionString);
  });

  afterAll(async () => {
    await vectorStore.deleteDocument("test_doc_alpha");
    await vectorStore.deleteDocument("test_doc_beta");
    await vectorStore.close();
  });

  it("should insert a document and its chunks into PostgreSQL", async () => {
    const doc: IngestionDocument = {
      id: "test_doc_alpha",
      title: "Alpha Architecture Guide",
      content: "This is test content.",
      metadata: { format: "md", author: "Mayank" },
    };

    await vectorStore.insertDocument(doc);

    const vec0 = createTestVector(1);
    const vec1 = createTestVector(2);

    const chunks: IngestedChunk[] = [
      {
        id: "test_doc_alpha#chunk-0",
        documentId: "test_doc_alpha",
        text: "Section 1: Microservices and vector databases.",
        index: 0,
        startOffset: 0,
        endOffset: 45,
        embedding: vec0,
        metadata: { title: doc.title, chunkIndex: 0 },
      },
      {
        id: "test_doc_alpha#chunk-1",
        documentId: "test_doc_alpha",
        text: "Section 2: Machine learning pipelines with PostgreSQL.",
        index: 1,
        startOffset: 46,
        endOffset: 100,
        embedding: vec1,
        metadata: { title: doc.title, chunkIndex: 1 },
      },
    ];

    await vectorStore.insertChunks(chunks);

    const results = await vectorStore.similaritySearch(vec0, { topK: 2 });

    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0].id).toBe("test_doc_alpha#chunk-0");
    expect(results[0].similarity).toBeCloseTo(1.0, 3);
    expect(results[0].distance).toBeCloseTo(0.0, 3);
  });

  it("should filter results by documentId", async () => {
    const docBeta: IngestionDocument = {
      id: "test_doc_beta",
      title: "Beta Operations Manual",
      content: "Beta content.",
      metadata: { format: "txt" },
    };

    await vectorStore.insertDocument(docBeta);

    const vecBeta = createTestVector(10);
    const betaChunk: IngestedChunk = {
      id: "test_doc_beta#chunk-0",
      documentId: "test_doc_beta",
      text: "Beta Operations only.",
      index: 0,
      startOffset: 0,
      endOffset: 21,
      embedding: vecBeta,
      metadata: { title: docBeta.title },
    };

    await vectorStore.insertChunks([betaChunk]);

    const results = await vectorStore.similaritySearch(vecBeta, {
      documentId: "test_doc_beta",
      topK: 5,
    });

    expect(results).toHaveLength(1);
    expect(results[0].documentId).toBe("test_doc_beta");

    const alphaResults = await vectorStore.similaritySearch(vecBeta, {
      documentId: "test_doc_alpha",
      topK: 5,
    });

    for (const r of alphaResults) {
      expect(r.documentId).toBe("test_doc_alpha");
    }
  });

  it("should cascade delete chunks when a document is deleted", async () => {
    await vectorStore.deleteDocument("test_doc_alpha");

    const queryVec = createTestVector(1);
    const results = await vectorStore.similaritySearch(queryVec, {
      documentId: "test_doc_alpha",
    });

    expect(results).toHaveLength(0);
  });
});
