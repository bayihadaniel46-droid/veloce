const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Debate = require("../models/Debate");
const DebateAttendee = require("../models/DebateAttendee");
const DebateQuestion = require("../models/DebateQuestion");
const DebateReaction = require("../models/DebateReaction");
const DebateTranscript = require("../models/DebateTranscript");

const stickerChoices = new Set(["🎙️", "🌟", "🌿", "🔥", "💬", "🎭", "🦋", "🚀", "🎧", "✨", "🌍", "🪷"]);
const attendeeWindow = 3 * 60 * 1000;
const hostFields = "username avatar";

function publicDebate(debate, attendeeCount = 0, liked = false) {
  const value = debate.toObject ? debate.toObject() : debate;
  const isLive = value.status === "live" || (value.status === "scheduled" && new Date(value.startsAt) <= new Date());
  return {
    id: String(value._id),
    theme: value.theme,
    description: value.description,
    host: value.host,
    startsAt: value.startsAt,
    durationMinutes: value.durationMinutes,
    format: value.format,
    status: isLive ? "live" : value.status,
    attendeeCount,
    reactionCount: value.reactionCount || 0,
    questionCount: value.questionCount || 0,
    transcriptionEnabled: Boolean(value.transcriptionEnabled),
    isHost: Boolean(value.isHost),
    liked,
    roomName: isLive ? value.roomName : undefined
  };
}

async function attendeeCountFor(debateId) {
  return DebateAttendee.countDocuments({ debate: debateId, leftAt: null, lastSeenAt: { $gte: new Date(Date.now() - attendeeWindow) } });
}

const listDebates = async (req, res) => {
  try {
    const now = new Date();
    await Debate.updateMany({ status: "scheduled", startsAt: { $lte: now } }, { $set: { status: "live" } });
    await Debate.updateMany({ status: "live", $expr: { $lte: [{ $add: ["$startsAt", { $multiply: ["$durationMinutes", 60000] }] }, now] } }, { $set: { status: "ended" } });
    const debates = await Debate.find({ status: { $in: ["scheduled", "live"] } }).select("+roomName")
      .populate("host", hostFields).sort({ startsAt: 1 }).limit(40).lean();
    const userId = String(req.user.userId);
    const rows = await Promise.all(debates.map(async (debate) => {
      const [attendees, liked] = await Promise.all([
        attendeeCountFor(debate._id),
        DebateReaction.exists({ debate: debate._id, user: userId })
      ]);
      return publicDebate({ ...debate, isHost: String(debate.host?._id) === userId }, attendees, Boolean(liked));
    }));
    return res.json({ debates: rows });
  } catch (error) {
    console.error("Chargement des débats :", error);
    return res.status(500).json({ message: "Impossible de charger les débats." });
  }
};

const createDebate = async (req, res) => {
  try {
    const theme = String(req.body.theme || "").trim();
    const description = String(req.body.description || "").trim();
    const startsAt = new Date(req.body.startsAt);
    const durationMinutes = Number(req.body.durationMinutes || 60);
    const format = req.body.format === "audio" ? "audio" : req.body.format === "video" || !req.body.format ? "video" : null;
    const minutesAhead = (startsAt.getTime() - Date.now()) / 60000;
    if (theme.length < 4 || theme.length > 140) return res.status(400).json({ message: "Le thème doit contenir entre 4 et 140 caractères." });
    if (description.length > 1000) return res.status(400).json({ message: "La présentation est trop longue." });
    if (!Number.isFinite(startsAt.getTime()) || minutesAhead < 5 || minutesAhead > 60 * 24 * 30) return res.status(400).json({ message: "Choisis une date entre 5 minutes et 30 jours à partir de maintenant." });
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240 || !format) return res.status(400).json({ message: "Vérifie le format et la durée du débat." });
    const debate = await Debate.create({
      theme, description, startsAt, durationMinutes, format,
      host: req.user.userId,
      roomName: `Veloce-${crypto.randomBytes(18).toString("hex")}`,
      transcriptionEnabled: Boolean(req.body.transcriptionEnabled)
    });
    await debate.populate("host", hostFields);
    const result = publicDebate({ ...debate.toObject(), isHost: true }, 0, false);
    return res.status(201).json({ debate: result });
  } catch (error) {
    console.error("Création d’un débat :", error);
    return res.status(500).json({ message: "Impossible de programmer le débat." });
  }
};

const getDebate = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.debateId)) return res.status(404).json({ message: "Débat introuvable." });
    const debate = await Debate.findById(req.params.debateId).select("+roomName").populate("host", hostFields);
    if (!debate || ["ended", "cancelled"].includes(debate.status)) return res.status(404).json({ message: "Ce débat n’est plus disponible." });
    const userId = String(req.user.userId);
    const [attendees, liked, participants, questions, transcripts] = await Promise.all([
      attendeeCountFor(debate._id),
      DebateReaction.exists({ debate: debate._id, user: userId }),
      DebateAttendee.find({ debate: debate._id, leftAt: null, lastSeenAt: { $gte: new Date(Date.now() - attendeeWindow) } })
        .populate("user", hostFields).sort({ lastSeenAt: -1 }).limit(24).lean(),
      DebateQuestion.find({ debate: debate._id }).populate("author", hostFields).sort({ createdAt: -1 }).limit(60).lean(),
      DebateTranscript.find({ debate: debate._id }).populate("speaker", "username avatar").sort({ createdAt: -1 }).limit(100).lean()
    ]);
    const serializedParticipants = participants.map((entry) => ({
      id: String(entry.user?._id), username: entry.user?.username || "Participant",
      avatar: entry.user?.avatar || "", sticker: entry.sticker,
      isHost: String(entry.user?._id) === String(debate.host?._id)
    }));
    const serializedQuestions = questions.reverse().map((question) => ({
      id: String(question._id), content: question.content,
      author: question.author?.username || "Participant", avatar: question.author?.avatar || "",
      answered: Boolean(question.answeredAt), createdAt: question.createdAt
    }));
    const serializedTranscripts = transcripts.reverse().map((line) => ({
      id: String(line._id), messageId: line.messageId, speaker: line.speakerName || line.speaker?.username || "Participant",
      content: line.content, language: line.language, createdAt: line.createdAt
    }));
    const isHost = String(debate.host?._id) === userId;
    return res.json({
      debate: publicDebate({ ...debate.toObject(), isHost }, attendees, Boolean(liked)),
      participants: serializedParticipants, questions: serializedQuestions, transcripts: serializedTranscripts
    });
  } catch (error) {
    console.error("Lecture d’un débat :", error);
    return res.status(500).json({ message: "Impossible de charger ce débat." });
  }
};

const updateDebateStatus = async (req, res) => {
  const action = req.body.action;
  if (!["start", "end", "cancel"].includes(action)) return res.status(400).json({ message: "Action de débat invalide." });
  try {
    const debate = await Debate.findById(req.params.debateId).select("+roomName").populate("host", hostFields);
    if (!debate) return res.status(404).json({ message: "Débat introuvable." });
    if (String(debate.host?._id) !== String(req.user.userId)) return res.status(403).json({ message: "Seule la personne qui a lancé le débat peut gérer sa salle." });
    if (action === "start") {
      if (debate.status !== "scheduled") return res.status(409).json({ message: "Ce débat n’est plus en attente." });
      if (debate.startsAt.getTime() - Date.now() > 15 * 60 * 1000) return res.status(409).json({ message: "La salle ouvrira 15 minutes avant l’heure prévue." });
      debate.status = "live";
    } else {
      if (!["scheduled", "live"].includes(debate.status)) return res.status(409).json({ message: "Ce débat est déjà terminé." });
      debate.status = action === "end" ? "ended" : "cancelled";
    }
    await debate.save();
    return res.json({ debate: publicDebate({ ...debate.toObject(), isHost: true }, await attendeeCountFor(debate._id), false) });
  } catch (error) {
    console.error("Mise à jour d’un débat :", error);
    return res.status(500).json({ message: "Impossible de mettre à jour le débat." });
  }
};

const joinDebate = async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.debateId).select("+roomName");
    if (!debate || ["ended", "cancelled"].includes(debate.status)) return res.status(404).json({ message: "Ce débat n’est plus accessible." });
    const live = debate.status === "live" || debate.startsAt.getTime() <= Date.now();
    const sticker = stickerChoices.has(req.body.sticker) ? req.body.sticker : "🎙️";
    const allowTranscription = debate.transcriptionEnabled && req.body.allowTranscription === true;
    await DebateAttendee.findOneAndUpdate(
      { debate: debate._id, user: req.user.userId },
      { $set: { sticker, allowTranscription, lastSeenAt: new Date(), leftAt: live ? null : new Date() }, $setOnInsert: { joinedAt: new Date() } },
      { upsert: true, new: true, runValidators: true }
    );
    const attendees = await attendeeCountFor(debate._id);
    return res.json({
      debate: publicDebate({ ...debate.toObject(), isHost: String(debate.host) === String(req.user.userId) }, attendees, false),
      attendee: { sticker, joined: true, allowTranscription }
    });
  } catch (error) {
    console.error("Inscription à un débat :", error);
    return res.status(500).json({ message: "Impossible de rejoindre ce débat." });
  }
};

const updatePresence = async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.debateId);
    if (!debate || ["ended", "cancelled"].includes(debate.status)) return res.status(404).json({ message: "Ce débat n’est plus disponible." });
    const update = { lastSeenAt: new Date(), leftAt: req.body.left ? new Date() : null };
    if (req.body.sticker && stickerChoices.has(req.body.sticker)) update.sticker = req.body.sticker;
    const attendee = await DebateAttendee.findOneAndUpdate(
      { debate: debate._id, user: req.user.userId }, { $set: update }, { new: true }
    );
    if (!attendee) return res.status(404).json({ message: "Inscris-toi d’abord à ce débat." });
    return res.json({ attendeeCount: await attendeeCountFor(debate._id) });
  } catch (error) {
    return res.status(500).json({ message: "Impossible d’actualiser ta présence." });
  }
};

const toggleReaction = async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.debateId);
    if (!debate || ["ended", "cancelled"].includes(debate.status)) return res.status(404).json({ message: "Ce débat n’est plus disponible." });
    const filter = { debate: debate._id, user: req.user.userId };
    const existing = await DebateReaction.findOne(filter);
    if (existing) {
      await existing.deleteOne();
      debate.reactionCount = Math.max(0, debate.reactionCount - 1);
    } else {
      await DebateReaction.create(filter);
      debate.reactionCount += 1;
    }
    await debate.save();
    return res.json({ liked: !existing, reactionCount: debate.reactionCount });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: "Ta réaction est déjà enregistrée." });
    return res.status(500).json({ message: "Impossible d’envoyer ta réaction." });
  }
};

const createQuestion = async (req, res) => {
  try {
    const content = String(req.body.content || "").trim();
    if (content.length < 4 || content.length > 500) return res.status(400).json({ message: "La question doit contenir entre 4 et 500 caractères." });
    const debate = await Debate.findById(req.params.debateId);
    if (!debate || !["scheduled", "live"].includes(debate.status)) return res.status(404).json({ message: "Ce débat n’accepte plus de questions." });
    const recent = await DebateQuestion.countDocuments({ debate: debate._id, author: req.user.userId, createdAt: { $gte: new Date(Date.now() - 60 * 1000) } });
    if (recent >= 5) return res.status(429).json({ message: "Attends une minute avant d’envoyer d’autres questions." });
    const question = await DebateQuestion.create({ debate: debate._id, author: req.user.userId, content });
    debate.questionCount += 1;
    await debate.save();
    await question.populate("author", hostFields);
    return res.status(201).json({ question: { id: String(question._id), content, author: question.author?.username || "Participant", avatar: question.author?.avatar || "", answered: false, createdAt: question.createdAt } });
  } catch (error) {
    return res.status(500).json({ message: "Impossible d’envoyer cette question." });
  }
};

const saveTranscript = async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.debateId);
    const content = String(req.body.content || "").trim();
    const messageId = String(req.body.messageId || "").trim();
    if (!debate?.transcriptionEnabled || debate.status !== "live") return res.status(403).json({ message: "La transcription n’est pas activée pour ce débat." });
    const attendee = await DebateAttendee.exists({ debate: debate._id, user: req.user.userId, allowTranscription: true, leftAt: null });
    if (!attendee) return res.status(403).json({ message: "Tu dois autoriser la transcription de ta voix avant de partager tes sous-titres." });
    if (content.length < 2 || content.length > 1200 || messageId.length < 4 || messageId.length > 120) return res.status(400).json({ message: "Segment de transcription invalide." });
    const line = await DebateTranscript.findOneAndUpdate(
      { debate: debate._id, speaker: req.user.userId, messageId },
      { $setOnInsert: { content, speakerName: String(req.body.speakerName || "Participant").slice(0, 60), language: String(req.body.language || "fr").slice(0, 12) } },
      { upsert: true, new: true, runValidators: true }
    ).populate("speaker", "username");
    return res.status(201).json({ transcript: { id: String(line._id), messageId, speaker: line.speakerName || line.speaker?.username || "Participant", content: line.content, language: line.language, createdAt: line.createdAt } });
  } catch (error) {
    if (error?.code === 11000) return res.status(200).json({ duplicate: true });
    return res.status(500).json({ message: "Impossible de publier ce sous-titre." });
  }
};

module.exports = { listDebates, createDebate, getDebate, updateDebateStatus, joinDebate, updatePresence, toggleReaction, createQuestion, saveTranscript };
