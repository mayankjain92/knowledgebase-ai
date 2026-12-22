import { Request, Response } from "express";
import { ragEngine } from "../deps.js";

function parseChatBody(body: Request["body"]) {
  const { query, topK, documentId } = body ?? {};
  if (!query || typeof query !== "string" || query.trim().length === 0) {
    return null;
  }

  return {
    query,
    options: {
      topK: topK ? Number(topK) : undefined,
      documentId: documentId ? String(documentId) : undefined,
    },
  };
}

export const chat = async (req: Request, res: Response) => {
  const parsed = parseChatBody(req.body);
  if (!parsed) {
    return res.status(400).json({ error: "Query is required" });
  }

  const response = await ragEngine.answer(parsed.query, parsed.options);
  return res.json({ success: true, ...response });
};

export const chatStream = async (req: Request, res: Response) => {
  const parsed = parseChatBody(req.body);
  if (!parsed) {
    return res.status(400).json({ error: "Query is required" });
  }

  try {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const { citations, stream } = await ragEngine.answerStream(
      parsed.query,
      parsed.options,
    );

    res.write(`event: citations\ndata: ${JSON.stringify(citations)}\n\n`);

    if (!stream) {
      res.write(
        `event: token\ndata: ${JSON.stringify({
          text: "I cannot find any relevant documents in the knowledge base to answer your question.",
        })}\n\n`,
      );
      res.write(`event: done\ndata: {}\n\n`);
      return res.end();
    }

    for await (const chunk of stream) {
      if (chunk.text) {
        res.write(
          `event: token\ndata: ${JSON.stringify({ text: chunk.text })}\n\n`,
        );
      }
    }

    res.write(`event: done\ndata: {}\n\n`);
    res.end();
  } catch (err: any) {
    console.error("Chat stream error:", err);
    if (!res.headersSent) {
      return res
        .status(500)
        .json({ error: err.message || "Streaming failed" });
    }
    res.write(
      `event: error\ndata: ${JSON.stringify({ error: err.message })}\n\n`,
    );
    res.end();
  }
};
