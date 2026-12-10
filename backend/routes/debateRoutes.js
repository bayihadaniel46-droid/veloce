const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const requireCommunityRules = require("../middleware/requireCommunityRules");
const {
  listDebates, createDebate, getDebate, updateDebateStatus,
  joinDebate, updatePresence, toggleReaction, createQuestion, answerQuestion,
  createDebateComment, requestSpeaker, decideSpeakerRequest,
  listHostedDebates, setDebateRecording, saveTranscript
} = require("../controllers/debateController");

const router = express.Router();
router.use(authMiddleware);
router.get("/", listDebates);
router.get("/hosted/:userId", listHostedDebates);
router.post("/", requireCommunityRules, createDebate);
router.get("/:debateId", getDebate);
router.post("/:debateId/join", requireCommunityRules, joinDebate);
router.patch("/:debateId/presence", updatePresence);
router.post("/:debateId/status", updateDebateStatus);
router.post("/:debateId/reaction", toggleReaction);
router.post("/:debateId/questions", requireCommunityRules, createQuestion);
router.patch("/:debateId/questions/:questionId/answer", answerQuestion);
router.post("/:debateId/comments", requireCommunityRules, createDebateComment);
router.post("/:debateId/speaker-request", requireCommunityRules, requestSpeaker);
router.patch("/:debateId/speaker-requests/:attendeeId", decideSpeakerRequest);
router.put("/:debateId/recording", setDebateRecording);
router.post("/:debateId/transcripts", saveTranscript);

module.exports = router;
