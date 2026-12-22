import { Request, Response } from "express";
import { parseDocument, toIngestionDocument } from "../ingestion/parser.js";
import { ingestDocument } from "../ingestion/pipeline.js";
import { embedder, vectorStore } from "../deps.js";

export const uploadDocument = async (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "No file uploaded. Form field must be 'file'.",
    });
  }

  const parsed = await parseDocument(req.file.buffer, req.file.originalname);
  const doc = toIngestionDocument(parsed);

  const chunks = await ingestDocument(doc, embedder);

  await vectorStore.insertDocument(doc);
  await vectorStore.insertChunks(chunks);

  return res.status(200).json({
    success: true,
    message: "Document uploaded successfully.",
    document: {
      id: doc.id,
      title: doc.title,
      format: parsed.format,
      totalChunks: chunks.length,
    },
  });
};

export const getDocuments = async (_req: Request, res: Response) => {
  const documents = await vectorStore.listDocument();
  return res.status(200).json({
    success: true,
    message: "fetched documents",
    documents,
  });
};

export const deleteDocument = async (req: Request, res: Response) => {
  const { id } = req.params;
  await vectorStore.deleteDocument(id as string);
  return res.json({ success: true, message: `Document ${id} deleted` });
};
