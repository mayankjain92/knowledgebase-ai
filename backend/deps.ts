import { createEmbeddingService } from "./services/embeddings.js";
import { createVectorStore } from "./services/vector-store.js";
import { createRAGEngine } from "./services/rag.js";

export const embedder = createEmbeddingService();
export const vectorStore = createVectorStore();
export const ragEngine = createRAGEngine(embedder, vectorStore);
