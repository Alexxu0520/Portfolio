const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const RetrievedDocumentSchema = new Schema(
  {
    docName: { type: String },
    chunkIndex: { type: Number },
    chunkText: { type: String },
    relevanceScore: { type: Number }
  },
  { _id: false }
);

const ConfidenceMetricsSchema = new Schema(
  {
    overallConfidence: { type: Number },
    retrievalConfidence: { type: Number },
    responseConfidence: { type: Number, default: null },
    retrievalMethod: { type: String }
  },
  { _id: false }
);

const InteractionSchema = new Schema({
  participantID: { type: String, default: "anonymous" },
  userInput: { type: String, required: true },
  botResponse: { type: String, required: true },
  retrievalMethod: { type: String },
  retrievedDocuments: { type: [RetrievedDocumentSchema], default: [] },
  confidenceMetrics: { type: ConfidenceMetricsSchema, default: null },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Interaction", InteractionSchema);