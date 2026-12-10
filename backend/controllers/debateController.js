const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Debate = require("../models/Debate");
const DebateAttendee = require("../models/DebateAttendee");
const DebateQuestion = require("../models/DebateQuestion");
const DebateReaction = require("../models/DebateReaction");
const DebateTranscript = require("../models/DebateTranscript");
const DebateComment = require("../models/DebateComment");
const DebateView = require("../models/DebateView");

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
    viewCount: value.viewCount || 0,
    recordingUrl: value.recordingUrl || "",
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
    const isHost = String(debate.host?._id) === userId;
    try {
      await DebateView.create({ debate: debate._id, user: req.user.userId });
      debate.viewCount += 1;
      await debate.save();
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
    const [attendees, liked, participants, questions, transcripts, comments, ownAttendee, speakerRequestRows] = await Promise.all([
      attendeeCountFor(debate._id),
      DebateReaction.exists({ debate: debate._id, user: userId }),
      DebateAttendee.find({ debate: debate._id, leftAt: null, lastSeenAt: { $gte: new Date(Date.now() - attendeeWindow) } })
        .populate("user", hostFields).sort({ lastSeenAt: -1 }).limit(24).lean(),
      DebateQuestion.find({ debate: debate._id }).populate("author", hostFields).sort({ createdAt: -1 }).limit(60).lean(),
      DebateTranscript.find({ debate: debate._id }).populate("speaker", "username avatar").sort({ createdAt: -1 }).limit(100).lean(),
      DebateComment.find({ debate: debate._id }).populate("author", hostFields).sort({ createdAt: -1 }).limit(80).lean(),
      DebateAttendee.findOne({ debate: debate._id, user: req.user.userId }).lean(),
      String(debate.host?._id) === userId
        ? DebateAttendee.find({ debate: debate._id, speakerStatus: "pending", leftAt: null }).populate("user", hostFields).sort({ updatedAt: 1 }).lean()
        : Promise.resolve([])
    ]);
    const serializedParticipants = participants.map((entry) => ({
      id: String(entry.user?._id), username: entry.user?.username || "Participant",
      avatar: entry.user?.avatar || "", sticker: entry.sticker,
      speakerStatus: entry.speakerStatus || "none",
      speakerMessage: String(entry.user?._id) === userId || String(debate.host?._id) === userId ? entry.speakerMessage || "" : "",
      isHost: String(entry.user?._id) === String(debate.host?._id)
    }));
    const serializedQuestions = questions.filter((question) => isHost || String(question.author?._id) === userId).reverse().map((question) => ({
      id: String(question._id), content: question.content,
      author: question.author?.username || "Participant", avatar: question.author?.avatar || "",
      answered: Boolean(question.answeredAt), createdAt: question.createdAt
    }));
    const serializedTranscripts = transcripts.reverse().map((line) => ({
      id: String(line._id), messageId: line.messageId, speaker: line.speakerName || line.speaker?.username || "Participant",
      content: line.content, language: line.language, createdAt: line.createdAt
    }));
    const serializedComments = comments.reverse().map((comment) => ({
      id: String(comment._id), content: comment.content, author: comment.author?.username || "Membre",
      avatar: comment.author?.avatar || "", createdAt: comment.createdAt
    }));
    const speakerRequests = speakerRequestRows.map((entry) => ({
      id: String(entry._id), username: entry.user?.username || "Participant", avatar: entry.user?.avatar || "",
      speakerStatus: entry.speakerStatus, speakerMessage: entry.speakerMessage || ""
    }));
    return res.json({
      debate: publicDebate({ ...debate.toObject(), isHost }, attendees, Boolean(liked)),
      participants: serializedParticipants, questions: serializedQuestions, transcripts: serializedTranscripts,
      comments: serializedComments, speakerRequests,
      attendee: ownAttendee ? { speakerStatus: ownAttendee.speakerStatus || "none", speakerMessage: ownAttendee.speakerMessage || "" } : null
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
      attendee: { sticker, joined: true, allowTranscription, speakerStatus: "none" }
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

const answerQuestion = async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.debateId);
    if (!debate) return res.status(404).json({ message: "Débat introuvable." });
    if (String(debate.host) !== String(req.user.userId)) return res.status(403).json({ message: "Seul l’hôte peut traiter les questions." });
    const question = await DebateQuestion.findOne({ _id: req.params.questionId, debate: debate._id });
    if (!question) return res.status(404).json({ message: "Question introuvable." });
    question.answeredAt = question.answeredAt ? null : new Date();
    await question.save();
    return res.json({ question: { id: String(question._id), answered: Boolean(question.answeredAt), answeredAt: question.answeredAt } });
  } catch (error) {
    return res.status(500).json({ message: "Impossible de mettre à jour cette question." });
  }
};

const createDebateComment = async (req, res) => {
  try {
    const content = String(req.body.content || "").trim();
    if (content.length < 1 || content.length > 1000) return res.status(400).json({ message: "Le commentaire doit contenir entre 1 et 1 000 caractères." });
    const debate = await Debate.findById(req.params.debateId);
    if (!debate || !["scheduled", "live"].includes(debate.status)) return res.status(404).json({ message: "Cette interview n’accepte plus de commentaires." });
    const recent = await DebateComment.countDocuments({ debate: debate._id, author: req.user.userId, createdAt: { $gte: new Date(Date.now() - 60 * 1000) } });
    if (recent >= 10) return res.status(429).json({ message: "Attends une minute avant d’envoyer d’autres commentaires." });
    const comment = await DebateComment.create({ debate: debate._id, author: req.user.userId, content });
    await comment.populate("author", hostFields);
    return res.status(201).json({ comment: { id: String(comment._id), content, author: comment.author?.username || "Membre", avatar: comment.author?.avatar || "", createdAt: comment.createdAt } });
  } catch (error) {
    return res.status(500).json({ message: "Impossible d’ajouter ce commentaire." });
  }
};

const requestSpeaker = async (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    if (message.length < 5 || message.length > 500) return res.status(400).json({ message: "Présente ton idée en 5 à 500 caractères." });
    const debate = await Debate.findById(req.params.debateId);
    if (!debate || debate.status !== "live") return res.status(404).json({ message: "La salle n’est pas en direct." });
    if (String(debate.host) === String(req.user.userId)) return res.status(400).json({ message: "Tu es déjà l’hôte de cette salle." });
    const attendee = await DebateAttendee.findOneAndUpdate(
      { debate: debate._id, user: req.user.userId },
      { $set: { speakerStatus: "pending", speakerMessage: message, lastSeenAt: new Date(), leftAt: null } },
      { new: true }
    );
    if (!attendee) return res.status(403).json({ message: "Rejoins d’abord l’interview avant de proposer une intervention." });
    return res.json({ speakerStatus: attendee.speakerStatus, message: "Ta demande a été envoyée à l’hôte." });
  } catch (error) {
    return res.status(500).json({ message: "Impossible d’envoyer ta demande." });
  }
};

const decideSpeakerRequest = async (req, res) => {
  const action = req.body.action;
  if (!["approve", "reject"].includes(action)) return res.status(400).json({ message: "Décision invalide." });
  try {
    const debate = await Debate.findById(req.params.debateId);
    if (!debate) return res.status(404).json({ message: "Débat introuvable." });
    if (String(debate.host) !== String(req.user.userId)) return res.status(403).json({ message: "Seul l’hôte peut décider qui monte sur scène." });
    const attendee = await DebateAttendee.findOne({ _id: req.params.attendeeId, debate: debate._id, speakerStatus: "pending" });
    if (!attendee) return res.status(404).json({ message: "Demande de prise de parole introuvable." });
    attendee.speakerStatus = action === "approve" ? "approved" : "rejected";
    await attendee.save();
    return res.json({ speakerStatus: attendee.speakerStatus });
  } catch (error) {
    return res.status(500).json({ message: "Impossible de traiter cette demande." });
  }
};

const listHostedDebates = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(404).json({ message: "Profil introuvable." });
    const now = new Date();
    await Debate.updateMany({ host: req.params.userId, status: "live", $expr: { $lte: [{ $add: ["$startsAt", { $multiply: ["$durationMinutes", 60000] }] }, now] } }, { $set: { status: "ended" } });
    const debates = await Debate.find({ host: req.params.userId, status: { $in: ["ended", "live", "scheduled"] } })
      .sort({ startsAt: -1 }).limit(60).lean();
    return res.json({ debates: debates.map((debate) => ({
      id: String(debate._id), theme: debate.theme, description: debate.description,
      format: debate.format, status: debate.status, startsAt: debate.startsAt,
      viewCount: debate.viewCount || 0, reactionCount: debate.reactionCount || 0,
      questionCount: debate.questionCount || 0, recordingUrl: debate.recordingUrl || ""
    })) });
  } catch (error) {
    return res.status(500).json({ message: "Impossible de charger les émissions du profil." });
  }
};

const setDebateRecording = async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.debateId);
    if (!debate) return res.status(404).json({ message: "Débat introuvable." });
    if (String(debate.host) !== String(req.user.userId)) return res.status(403).json({ message: "Seul l’hôte peut ajouter le replay." });
    if (debate.status !== "ended") return res.status(409).json({ message: "Le replay peut être ajouté après la fin de l’émission." });
    const rawUrl = String(req.body.recordingUrl || "").trim();
    if (rawUrl) {
      let parsed;
      try { parsed = new URL(rawUrl); } catch { return res.status(400).json({ message: "Entre une adresse vidéo HTTPS valide." }); }
      if (parsed.protocol !== "https:") return res.status(400).json({ message: "Le replay doit être hébergé avec une adresse HTTPS." });
    }
    debate.recordingUrl = rawUrl;
    await debate.save();
    return res.json({ recordingUrl: debate.recordingUrl });
  } catch (error) {
    return res.status(500).json({ message: "Impossible d’enregistrer le replay." });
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

module.exports = { listDebates, createDebate, getDebate, updateDebateStatus, joinDebate, updatePresence, toggleReaction, createQuestion, answerQuestion, createDebateComment, requestSpeaker, decideSpeakerRequest, listHostedDebates, setDebateRecording, saveTranscript };
