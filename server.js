require("dotenv").config();

const dns = require("node:dns");
dns.setServers(["1.1.1.1", "8.8.8.8"]);
console.log("Node DNS servers:", dns.getServers());

const express = require("express");
const path = require("path");
const mongoose = require("mongoose");
const OpenAI = require("openai");
const multer = require("multer");
const fs = require("fs");

const Interaction = require("./models/Interaction");
const EventLog = require("./models/EventLog");
const Document = require("./models/Document");

const documentProcessor = require("./services/documentProcessor");
const embeddingService = require("./services/embeddingService");
const retrievalService = require("./services/retrievalService");
const confidenceCalculator = require("./services/confidenceCalculator");

const app = express();
const PORT = process.env.PORT || 3000;

const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

const upload = multer({ dest: uploadsDir });

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/contact", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "contact.html"));
});

app.post("/log-event", async (req, res) => {
  const { eventType, elementName, timestamp } = req.body;
  console.log("Event received:", eventType, elementName, timestamp);

  try {
    const event = new EventLog({
      eventType,
      elementName,
      timestamp
    });

    await event.save();
    console.log("Event saved");
    res.status(200).json({ message: "Event logged successfully" });
  } catch (error) {
    console.error("Error logging event:", error);
    res.status(500).json({ error: "Server Error" });
  }
});

app.post("/upload-document", upload.single("document"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  try {
    const processed = await documentProcessor.processDocument(req.file);

    const chunksWithEmbeddings = await embeddingService.generateEmbeddings(
      processed.chunks
    );

    const newDocument = new Document({
      filename: req.file.originalname,
      text: processed.fullText,
      chunks: chunksWithEmbeddings,
      processingStatus: "completed",
      processedAt: new Date()
    });

    await newDocument.save();

    await retrievalService.rebuildIndex();

    res.json({
      status: "success",
      filename: req.file.originalname,
      chunkCount: chunksWithEmbeddings.length
    });
  } catch (error) {
    console.error("Error uploading document:", error);
    res.status(500).json({ error: error.message });
  }
});

app.get("/documents", async (req, res) => {
  try {
    const docs = await Document.find({}, "_id filename processingStatus processedAt")
      .sort({ processedAt: -1 });

    res.json(docs);
  } catch (error) {
    console.error("Error fetching documents:", error.message);
    res.status(500).json({ error: "Failed to fetch documents" });
  }
});

app.post("/chat", async (req, res) => {
  const { participantID, input, retrievalMethod } = req.body;

  if (!input || !input.trim()) {
    return res.status(400).json({ error: "Input is required." });
  }

  try {
    const method = retrievalMethod || "semantic";

    const retrievedDocuments = await retrievalService.retrieve(input, {
      method,
      topK: 3,
      minScore: 0
    });

    const evidenceText = retrievedDocuments.length
      ? retrievedDocuments
          .map(
            (doc, i) =>
              `[Evidence ${i + 1} | ${doc.documentName} | chunk ${doc.chunkIndex} | score ${doc.relevanceScore}]\n${doc.chunkText}`
          )
          .join("\n\n")
      : "No relevant evidence retrieved.";

    const augmentedPrompt = `
You are a helpful assistant.
Answer the user's question using the retrieved evidence below.
If the evidence is insufficient, say so clearly.

Retrieved Evidence:
${evidenceText}

User Question:
${input}
`;

    const response = await openai.responses.create({
      model: "gpt-4.1-mini",
      input: augmentedPrompt
    });

    const botResponse = response.output_text;

    const confidenceMetrics = confidenceCalculator.calculate({
      retrievedDocs: retrievedDocuments,
      retrievalMethod: method,
      responseLogprobs: null
    });

    const interaction = new Interaction({
      participantID: participantID || "anonymous",
      userInput: input,
      botResponse,
      retrievalMethod: method,
      retrievedDocuments: retrievedDocuments.map((doc) => ({
        docName: doc.documentName,
        chunkIndex: doc.chunkIndex,
        chunkText: doc.chunkText,
        relevanceScore: doc.relevanceScore
      })),
      confidenceMetrics
    });

    await interaction.save();

    res.json({
      botResponse,
      retrievedDocuments: retrievedDocuments.map((doc) => ({
        docName: doc.documentName,
        chunkIndex: doc.chunkIndex,
        chunkText: doc.chunkText,
        relevanceScore: doc.relevanceScore
      })),
      confidenceMetrics
    });
  } catch (error) {
    console.error("Error in /chat:", error);
    res.status(500).json({ error: "Server error while processing chat." });
  }
});

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("MongoDB connected");
    await retrievalService.initialize();

    app.listen(PORT, () => {
      console.log(`Server is running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection error:", error);
  });