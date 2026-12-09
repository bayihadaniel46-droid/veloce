const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");
const { promisify } = require("util");
const jwt = require("jsonwebtoken");
const LedgerEntry = require("../models/LedgerEntry");
const WalletAccount = require("../models/WalletAccount");
const PizTransfer = require("../models/PizTransfer");
const MarketplaceLinkCode = require("../models/MarketplaceLinkCode");
const PizUser = require("../models/PizUser");
const auth = require("../middleware/auth");

const router = express.Router();
const scrypt = promisify(crypto.scrypt);
const PIZ_PER_XAF = 0.001; // 1 FCFA = 0.001 PIZ
const TREASURY_USER_ID = new mongoose.Types.ObjectId("000000000000000000000001");
const ASSET_RESERVE_USER_ID = new mongoose.Types.ObjectId("000000000000000000000002");
const REVENUE_RESERVE_USER_ID = new mongoose.Types.ObjectId("000000000000000000000003");
const configuredFee = Number(process.env.PIZ_COMMISSION_PERCENT);
const COMMISSION_PERCENT = Number.isFinite(configuredFee) && configuredFee >= 0 && configuredFee <= 20 ? configuredFee : 2;
const TRANSFER_COMMISSION_PERCENT = 5;
const roundPiz = (amount) => Math.round((Number(amount) + Number.EPSILON) * 1000000) / 1000000;
const commissionOn = (pizAmount) => roundPiz(pizAmount * COMMISSION_PERCENT / 100);
const commissionOnTransfer = (pizAmount) => roundPiz(pizAmount * TRANSFER_COMMISSION_PERCENT / 100);
const recipientNumber = () => String(process.env.PIZ_MTN_RECIPIENT || "").trim();

const issuePizSession = (res, user) => {
  const token = jwt.sign({ userId: String(user._id), scope: "piz-wallet" }, process.env.JWT_SECRET, { expiresIn: "30d" });
  return res.json({ token, user: { id: String(user._id), username: user.username, email: user.email } });
};

router.post("/auth/register", async (req, res) => {
  let session;
  try {
    const username = String(req.body?.username || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!/^[A-Za-z0-9_-]{3,30}$/.test(username)) return res.status(400).json({ message: "Choisis un identifiant de 3 à 30 caractères (lettres, chiffres, _ ou -)." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ message: "Adresse e-mail invalide." });
    if (password.length < 12 || password.length > 200) return res.status(400).json({ message: "Le mot de passe doit contenir au moins 12 caractères." });
    if (await PizUser.exists({ $or: [{ username: username.toLowerCase() }, { email }] })) return res.status(409).json({ message: "Cet identifiant ou cette adresse e-mail est déjà utilisé." });
    const salt = crypto.randomBytes(16).toString("hex");
    const user = new PizUser({ username: username.toLowerCase(), email, passwordSalt: salt,
      passwordHash: (await scrypt(password, salt, 64)).toString("hex") });
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      await user.save({ session });
      await WalletAccount.create([{ userId: user._id, username: user.username }], { session });
    });
    const token = jwt.sign({ userId: String(user._id), scope: "piz-wallet" }, process.env.JWT_SECRET, { expiresIn: "30d" });
    return res.status(201).json({ token, user: { id: String(user._id), username: user.username, email: user.email } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Cet identifiant ou cette adresse e-mail est déjà utilisé." });
    console.error("PIZ registration failed", error.message);
    return res.status(500).json({ message: "Impossible de créer le compte PIZ." });
  } finally { if (session) await session.endSession(); }
});

router.post("/auth/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const user = await PizUser.findOne({ email, status: "active" }).select("+passwordSalt +passwordHash");
    if (!user || password.length > 200) return res.status(401).json({ message: "E-mail ou mot de passe incorrect." });
    const actual = Buffer.from(user.passwordHash, "hex");
    const expected = Buffer.from((await scrypt(password, user.passwordSalt, 64)).toString("hex"), "hex");
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return res.status(401).json({ message: "E-mail ou mot de passe incorrect." });
    return issuePizSession(res, user);
  } catch (error) { console.error("PIZ login failed", error.message); return res.status(500).json({ message: "Connexion PIZ impossible." }); }
});

router.post("/connect", async (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase();
  // Accept either the Veloce site URL or an API URL ending in /api.
  const veloceApiUrl = String(process.env.VELOCE_API_URL || "")
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api$/i, "");
  const linkSecret = process.env.PIZ_LINK_SECRET || "";
  if (!/^[A-Z0-9_-]{20,40}$/.test(code)) return res.status(400).json({ message: "Saisis le code temporaire généré dans le compte finances Veloce." });
  if (!veloceApiUrl || !linkSecret) return res.status(503).json({ message: "La liaison avec Veloce n’est pas encore configurée sur PIZ." });
  try {
    const response = await fetch(`${veloceApiUrl}/api/users/piz-link/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-piz-link-secret": linkSecret },
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(12000)
    });
    const responseBody = await response.text();
    let data;
    try { data = JSON.parse(responseBody); } catch { data = null; }
    if (!response.ok) {
      const message = response.status === 401
        ? "Code invalide, expiré ou déjà utilisé. Génère-en un nouveau depuis Veloce."
        : response.status === 400
          ? "Code de liaison invalide."
          : response.status === 404
            ? "Le serveur Veloce ne trouve pas la route de liaison. Vérifie VELOCE_API_URL : utilise l’URL du backend Veloce, avec ou sans /api."
            : "Veloce n’a pas pu valider le code. Réessaie dans un instant.";
      console.error(`PIZ link exchange: Veloce returned HTTP ${response.status}.`);
      return res.status(response.status === 401 ? 401 : response.status === 400 ? 400 : 502).json({ message });
    }
    if (!data || typeof data !== "object") {
      console.error("PIZ link exchange: successful non-JSON response; check VELOCE_API_URL.");
      return res.status(502).json({ message: "La réponse de Veloce n’est pas au format attendu. Vérifie VELOCE_API_URL dans la configuration PIZ (URL du serveur Veloce, avec ou sans /api)." });
    }
    if (!mongoose.isValidObjectId(data.userId)) return res.status(502).json({ message: "Veloce a renvoyé une réponse de compte invalide." });
    const rawPizBalance = data.pizBalance ?? data.generatedPiz ?? data.balance ?? data.data?.pizBalance;
    const generatedPiz = typeof rawPizBalance === "number" || typeof rawPizBalance === "string" && rawPizBalance.trim() !== ""
      ? Number(rawPizBalance)
      : NaN;
    if (!Number.isFinite(generatedPiz) || generatedPiz < 0) {
      console.error("PIZ link exchange: response did not contain a finite non-negative PIZ total.");
      return res.status(502).json({ message: "Veloce a validé le code mais n’a pas transmis le total PIZ. Ton solde PIZ existant reste intact. Génère un nouveau code et réessaie; si le problème persiste, vérifie que Veloce et PIZ utilisent la même version et la même clé PIZ_LINK_SECRET." });
    }
    const syncedReward = roundPiz(generatedPiz);
    const syncKey = `cumulative-total:${data.userId}`;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const filter = { userId: data.userId, source: "veloce-activity-sync", idempotencyKey: syncKey };
        const previous = await LedgerEntry.findOne(filter).session(session);
        if (!previous) {
          await LedgerEntry.create([{
            ...filter,
            kind: "reward",
            amount: syncedReward,
            description: "Total des PIZ générés par l’activité Veloce",
            status: "posted",
            metadata: { totalGeneratedPiz: syncedReward, syncedAt: new Date() }
          }], { session });
        } else {
          // Import only the increase since the prior link. If changed reward
          // rates produce a lower total, retain all PIZ already in the ledger
          // and move the baseline forward so future rewards can still accrue.
          const priorTotal = Number(previous.metadata?.totalGeneratedPiz);
          const baseline = Number.isFinite(priorTotal) && priorTotal >= 0 ? priorTotal : syncedReward;
          const delta = roundPiz(Math.max(0, syncedReward - baseline));
          await LedgerEntry.updateOne(
            { _id: previous._id },
            { $inc: { amount: delta }, $set: { description: "Récompenses Veloce synchronisées", status: "posted", "metadata.totalGeneratedPiz": syncedReward, "metadata.syncedAt": new Date() } },
            { session }
          );
        }
        await WalletAccount.findOneAndUpdate(
          { userId: data.userId },
          { $set: { username: String(data.username || "Veloce").trim().slice(0, 30) || "Veloce", linkedAt: new Date() } },
          { upsert: true, new: true, setDefaultsOnInsert: true, session }
        );
      });
    } finally { await session.endSession(); }
    const token = jwt.sign({ userId: data.userId, scope: "piz-wallet" }, process.env.JWT_SECRET, { expiresIn: "7d" });
    return res.json({ token, username: String(data.username || "").slice(0, 30), expiresIn: "7d", synchronizedPiz: syncedReward });
  } catch (error) {
    console.error("PIZ-Veloce link exchange failed", error.message);
    return res.status(502).json({ message: "Impossible de joindre Veloce pour valider le code. Réessaie dans un instant." });
  }
});

const balanceFor = async (userId, session = null) => {
  const accountId = new mongoose.Types.ObjectId(userId);
  let query = LedgerEntry.aggregate([
    { $match: { userId: accountId, status: "posted" } },
    { $group: { _id: null, balance: { $sum: { $cond: [{ $in: ["$kind", ["reward", "deposit", "transfer_in", "adjustment"]] }, "$amount", { $multiply: ["$amount", -1] }] } } } }
  ]);
  if (session) query = query.session(session);
  const [result] = await query;
  let transferQuery = PizTransfer.aggregate([
    { $match: { status: "posted", $or: [{ senderUserId: accountId }, { recipientUserId: accountId }, { treasuryUserId: accountId }] } },
    {
      $group: {
        _id: null,
        balance: {
          $sum: {
            $switch: {
              branches: [
                { case: { $eq: ["$senderUserId", accountId] }, then: { $multiply: ["$amount", -1] } },
                { case: { $eq: ["$recipientUserId", accountId] }, then: "$netPiz" },
                { case: { $eq: ["$treasuryUserId", accountId] }, then: "$feePiz" }
              ],
              default: 0
            }
          }
        }
      }
    }
  ]);
  if (session) transferQuery = transferQuery.session(session);
  const [transferResult] = await transferQuery;
  return roundPiz((result?.balance || 0) + (transferResult?.balance || 0));
};

router.get("/me", auth, async (req, res) => {
  try {
    const [balance, pending, ledgerEntries, transfers] = await Promise.all([
      balanceFor(req.user.userId),
      LedgerEntry.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(req.user.userId), kind: "withdrawal", status: "pending" } },
        { $group: { _id: null, amount: { $sum: "$amount" } } }
      ]),
      LedgerEntry.find({ userId: req.user.userId }).sort({ createdAt: -1 }).limit(50).select("kind amount source description status metadata createdAt"),
      PizTransfer.find({ status: "posted", $or: [{ senderUserId: req.user.userId }, { recipientUserId: req.user.userId }, { treasuryUserId: req.user.userId }] }).sort({ createdAt: -1 }).limit(50).lean()
    ]);
    const reservedAmount = roundPiz(pending[0]?.amount || 0);
    const transferEntries = transfers.flatMap((transfer) => {
      const rows = [];
      if (String(transfer.senderUserId) === String(req.user.userId)) rows.push({ _id: `${transfer._id}:out`, kind: "transfer_out", amount: transfer.amount, source: "piz-user-transfer", description: `Transfert PIZ à ${transfer.recipientUsername}`, status: "posted", metadata: { feePiz: transfer.feePiz, netPiz: transfer.netPiz }, createdAt: transfer.createdAt });
      if (String(transfer.recipientUserId) === String(req.user.userId)) rows.push({ _id: `${transfer._id}:in`, kind: "transfer_in", amount: transfer.netPiz, source: "piz-user-transfer", description: `PIZ reçu de ${transfer.senderUsername}`, status: "posted", metadata: { feePiz: transfer.feePiz }, createdAt: transfer.createdAt });
      if (String(transfer.treasuryUserId) === String(req.user.userId) && transfer.feePiz > 0) rows.push({ _id: `${transfer._id}:fee`, kind: "reward", amount: transfer.feePiz, source: "piz-transfer-commission", description: "Commission de transfert PIZ", status: "posted", metadata: {}, createdAt: transfer.createdAt });
      return rows;
    });
    const entries = [...ledgerEntries.map((entry) => entry.toObject()), ...transferEntries].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 50);
    return res.json({ userId: String(req.user.userId), currency: "PIZ", balance, reservedAmount, availableBalance: roundPiz(Math.max(0, balance - reservedAmount)), xafPerPiz: 1 / PIZ_PER_XAF, commissionPercent: COMMISSION_PERCENT, entries });
  } catch (error) { console.error("PIZ wallet read failed", error); return res.status(500).json({ message: "Impossible de charger le portefeuille PIZ." }); }
});

router.get("/transfer-users", auth, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!mongoose.isValidObjectId(q)) return res.json({ users: [] });
    if (new mongoose.Types.ObjectId(q).equals(TREASURY_USER_ID)) {
      return res.json({ users: [{ id: String(TREASURY_USER_ID), username: "Trésor PIZ", kind: "treasury" }] });
    }
    const users = await WalletAccount.find({ userId: { $eq: new mongoose.Types.ObjectId(q), $ne: new mongoose.Types.ObjectId(req.user.userId) } })
      .limit(1).select("userId username").lean();
    return res.json({ users: users.map((user) => ({ id: String(user.userId), username: user.username })) });
  } catch (error) {
    console.error("PIZ transfer recipient search failed", error.message);
    return res.status(500).json({ message: "Impossible de rechercher les comptes PIZ." });
  }
});

router.post("/transfer", auth, async (req, res) => {
  const requestId = String(req.body?.requestId || "");
  const senderId = new mongoose.Types.ObjectId(req.user.userId);
  let lockAcquired = false;
  try {
    const recipientId = String(req.body?.recipientId || "");
    const amount = roundPiz(Number(req.body?.amount));
    if (!mongoose.isValidObjectId(recipientId) || recipientId === String(req.user.userId)) return res.status(400).json({ message: "Choisis un autre compte PIZ valide." });
    if (new mongoose.Types.ObjectId(recipientId).equals(TREASURY_USER_ID)) return res.status(400).json({ message: "Pour échanger avec le trésor, choisis son ID puis ouvre le formulaire de retrait en FCFA." });
    if (!Number.isFinite(amount) || amount < 0.00002 || amount > 1000000) return res.status(400).json({ message: "Montant PIZ invalide. Le minimum est 0,00002 PIZ afin d’appliquer la commission de 5 %." });
    if (!/^[A-Z0-9-]{8,80}$/i.test(requestId)) return res.status(400).json({ message: "Référence de transfert invalide. Relance l’opération depuis la page PIZ." });
    const prior = await PizTransfer.findById(requestId).lean();
    if (prior) {
      if (String(prior.senderUserId) !== String(senderId)) return res.status(409).json({ message: "Cette référence est déjà utilisée par un autre compte." });
      return res.json({ message: "Ce transfert a déjà été enregistré.", amountPiz: prior.amount, feePiz: prior.feePiz, netPiz: prior.netPiz, balance: await balanceFor(senderId), duplicate: true });
    }
    const priorLedgerTransfer = await LedgerEntry.findOne({ userId: senderId, source: "piz-user-transfer", idempotencyKey: `transfer:${requestId}:sender` }).lean();
    if (priorLedgerTransfer) return res.json({ message: "Ce transfert a déjà été enregistré.", amountPiz: priorLedgerTransfer.amount, feePiz: priorLedgerTransfer.metadata?.feePiz || 0, netPiz: priorLedgerTransfer.metadata?.netPiz || 0, balance: await balanceFor(senderId), duplicate: true });
    const recipient = await WalletAccount.findOne({ userId: recipientId }).select("username");
    if (!recipient) return res.status(404).json({ message: "Ce destinataire n’a pas encore relié son portefeuille PIZ." });
    const feePiz = commissionOnTransfer(amount);
    const netPiz = roundPiz(amount - feePiz);
    if (netPiz <= 0) return res.status(400).json({ message: "Le montant est trop faible pour appliquer la commission de 5 %." });
    const lockUntil = new Date(Date.now() + 2 * 60 * 1000);
    const locked = await WalletAccount.findOneAndUpdate(
      { userId: senderId, $or: [{ transferLockUntil: null }, { transferLockUntil: { $exists: false } }, { transferLockUntil: { $lte: new Date() } }] },
      { $set: { transferLockUntil: lockUntil } },
      { new: true }
    );
    if (!locked) {
      const senderExists = await WalletAccount.exists({ userId: senderId });
      if (!senderExists) return res.status(409).json({ message: "Relie d’abord ton compte Veloce à PIZ." });
      return res.status(409).json({ message: "Un autre mouvement est en cours sur ton portefeuille. Réessaie dans quelques secondes." });
    }
    lockAcquired = true;
    const balance = await balanceFor(senderId);
    const [pending] = await LedgerEntry.aggregate([
      { $match: { userId: senderId, kind: "withdrawal", status: "pending" } },
      { $group: { _id: null, amount: { $sum: "$amount" } } }
    ]);
    if (amount > balance - (pending?.amount || 0)) return res.status(400).json({ message: "Solde PIZ disponible insuffisant après les retraits en attente." });
    const transfer = await PizTransfer.create({
      _id: requestId,
      senderUserId: senderId,
      recipientUserId: new mongoose.Types.ObjectId(recipientId),
      treasuryUserId: REVENUE_RESERVE_USER_ID,
      senderUsername: locked.username,
      recipientUsername: recipient.username,
      amount,
      netPiz,
      feePiz,
      commissionPercent: TRANSFER_COMMISSION_PERCENT,
      status: "posted"
    });
    return res.status(201).json({ message: `Transfert envoyé à ${transfer.recipientUsername}.`, amountPiz: amount, feePiz, netPiz, balance: await balanceFor(senderId) });
  } catch (error) {
    console.error("PIZ user transfer failed", error.message);
    if (error.code === 11000 && /^[A-Z0-9-]{8,80}$/i.test(requestId)) {
      const prior = await PizTransfer.findById(requestId).lean();
      if (prior && String(prior.senderUserId) === String(senderId)) return res.json({ message: "Ce transfert a déjà été enregistré.", amountPiz: prior.amount, feePiz: prior.feePiz, netPiz: prior.netPiz, balance: await balanceFor(senderId), duplicate: true });
    }
    return res.status(error.httpStatus || (error.code === 11000 ? 409 : 500)).json({ message: error.httpStatus ? error.message : error.code === 11000 ? "Cette référence de transfert est déjà utilisée." : "Erreur technique lors de l’enregistrement du transfert. Réessaie dans un instant." });
  } finally {
    if (lockAcquired) await WalletAccount.updateOne({ userId: senderId }, { $set: { transferLockUntil: null } }).catch((error) => console.error("PIZ transfer lock release failed", error.message));
  }
});

const validAmount = (amount) => Number.isFinite(Number(amount)) && Number(amount) > 0 && Number(amount) <= 1000000;
const normalizePhone = (phone) => String(phone || "").replace(/[\s().-]/g, "");
const recipientConfigured = () => /^(\+?237)?6[0-9]{8}$/.test(normalizePhone(recipientNumber()));
const adminAuth = (req, res, next) => {
  const expected = process.env.PIZ_ADMIN_KEY || "";
  const provided = req.get("x-piz-admin-key") || "";
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  if (!expected || expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
    return res.status(expected ? 401 : 503).json({ message: expected ? "Accès administrateur refusé." : "Validation manuelle non configurée sur le serveur." });
  }
  return next();
};

const marketplaceAuth = (req, res, next) => {
  const expected = process.env.PIZ_MARKETPLACE_SECRET || "";
  const provided = req.get("x-piz-marketplace-secret") || "";
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  if (!expected || expectedBuffer.length !== providedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
    return res.status(expected ? 401 : 503).json({ message: expected
      ? "La clé PIZ_MARKETPLACE_SECRET de ForgeMarket ne correspond pas à celle configurée dans PIZ."
      : "PIZ_MARKETPLACE_SECRET n’est pas configurée dans l’environnement Render du service PIZ." });
  }
  return next();
};

router.post("/internal/marketplace/link-account", marketplaceAuth, async (req, res) => {
  try {
    const userId = String(req.body?.userId || "");
    const password = String(req.body?.password || "");
    if (!mongoose.isValidObjectId(userId) || !password || password.length > 200) return res.status(400).json({ message: "ID PIZ ou mot de passe invalide." });
    const user = await PizUser.findOne({ _id: userId, status: "active" }).select("username email +passwordSalt +passwordHash");
    if (!user) return res.status(401).json({ message: "ID PIZ ou mot de passe incorrect." });
    const actual = Buffer.from(user.passwordHash, "hex");
    const expected = Buffer.from((await scrypt(password, user.passwordSalt, 64)).toString("hex"), "hex");
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return res.status(401).json({ message: "ID PIZ ou mot de passe incorrect." });
    return res.json({ userId: String(user._id), username: user.username });
  } catch (error) {
    console.error("Marketplace PIZ account proof failed", error.message);
    return res.status(500).json({ message: "Impossible de vérifier le compte PIZ." });
  }
});

router.post("/internal/marketplace/resolve-session", marketplaceAuth, async (req, res) => {
  try {
    const token = String(req.body?.token || "");
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.scope !== "piz-marketplace-link" || payload.sessionSource !== "veloce" ||
        !mongoose.isValidObjectId(payload.userId) || !mongoose.isValidObjectId(payload.veloceUserId)) {
      return res.status(401).json({ message: "La session Veloce ne contient pas de liaison PIZ valide." });
    }
    const [account, user] = await Promise.all([
      WalletAccount.exists({ userId: payload.userId, veloceUserId: payload.veloceUserId }),
      PizUser.findOne({ _id: payload.userId, status: "active" }).select("username")
    ]);
    if (!account || !user) return res.status(403).json({ message: "Le portefeuille PIZ n’est plus associé à ce compte Veloce." });
    return res.json({ userId: String(user._id), username: user.username });
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") return res.status(401).json({ message: "La session PIZ liée est invalide ou expirée." });
    console.error("Marketplace linked PIZ session resolve failed", error.message);
    return res.status(500).json({ message: "Impossible de vérifier la session PIZ liée." });
  }
});

router.post("/marketplace/link-code", auth, async (req, res) => {
  try {
    const allowedOrigin = String(process.env.MARKETPLACE_ORIGIN || "").trim().replace(/\/$/, "");
    const returnUrl = new URL(String(req.body?.returnUrl || ""));
    if (!allowedOrigin || returnUrl.origin !== allowedOrigin ||
        !/^[A-Za-z0-9_-]{16,100}$/.test(String(req.body?.state || ""))) {
      return res.status(400).json({ message: "Adresse de retour marketplace invalide." });
    }
    const code = crypto.randomBytes(32).toString("hex");
    await MarketplaceLinkCode.create({
      codeHash: crypto.createHash("sha256").update(code).digest("hex"),
      userId: req.user.userId,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });
    return res.json({ code });
  } catch {
    return res.status(400).json({ message: "Adresse de retour marketplace invalide." });
  }
});

router.post("/internal/marketplace/exchange", marketplaceAuth, async (req, res) => {
  try {
    const code = String(req.body?.code || "");
    if (!/^[a-f0-9]{64}$/i.test(code)) return res.status(400).json({ message: "Code de liaison invalide." });
    const entry = await MarketplaceLinkCode.findOneAndDelete({
      codeHash: crypto.createHash("sha256").update(code).digest("hex"),
      expiresAt: { $gt: new Date() },
    });
    if (!entry) return res.status(401).json({ message: "Code expiré ou déjà utilisé." });
    return res.json({ userId: String(entry.userId) });
  } catch (error) {
    console.error("PIZ marketplace link exchange failed", error.message);
    return res.status(500).json({ message: "Impossible de valider ce code PIZ." });
  }
});

router.get("/internal/marketplace/account/:userId", marketplaceAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ message: "Compte PIZ invalide." });
    const userId = new mongoose.Types.ObjectId(req.params.userId);
    if (!await WalletAccount.exists({ userId })) return res.status(404).json({ message: "Aucun portefeuille PIZ relié à ce compte." });
    const [balance, pending] = await Promise.all([
      balanceFor(userId),
      LedgerEntry.aggregate([
        { $match: { userId, kind: "withdrawal", status: "pending" } },
        { $group: { _id: null, amount: { $sum: "$amount" } } },
      ]),
    ]);
    const reservedAmount = roundPiz(pending[0]?.amount || 0);
    return res.json({ currency: "PIZ", balance, reservedAmount,
      availableBalance: roundPiz(Math.max(0, balance-reservedAmount)) });
  } catch (error) {
    console.error("PIZ marketplace account read failed", error.message);
    return res.status(500).json({ message: "Impossible de lire le compte PIZ." });
  }
});

router.post("/internal/marketplace/charge", marketplaceAuth, async (req, res) => {
  const { buyerId, sellerId, amount, orderId, listingId, title } = req.body || {};
  let buyerUserId;
  let lockAcquired = false;
  let session;
  try {
    const value = roundPiz(Number(amount));
    const requestId = String(orderId || "");
    if (!mongoose.isValidObjectId(buyerId) || !mongoose.isValidObjectId(sellerId) ||
        String(buyerId) === String(sellerId) || !validAmount(value) ||
        !/^[A-Za-z0-9_-]{12,80}$/.test(requestId)) {
      return res.status(400).json({ message: "Données d’achat PIZ invalides." });
    }
    buyerUserId = new mongoose.Types.ObjectId(buyerId);
    const sellerUserId = new mongoose.Types.ObjectId(sellerId);
    const debitKey = `marketplace:${requestId}:buyer`;
    const prior = await LedgerEntry.findOne({ userId: buyerUserId,
      source: "marketplace-purchase", idempotencyKey: debitKey }).lean();
    if (prior) {
      if (String(prior.metadata?.sellerId) !== String(sellerUserId) ||
          Number(prior.amount) !== value) return res.status(409).json({ message: "Cette référence correspond déjà à un autre achat." });
      return res.json({ message: "Achat PIZ déjà enregistré.", duplicate: true,
        balance: await balanceFor(buyerUserId), amountPiz: value });
    }
    if (!await WalletAccount.exists({ userId: sellerUserId })) return res.status(409).json({ message: "Le vendeur doit d’abord relier son portefeuille PIZ." });
    const locked = await WalletAccount.findOneAndUpdate(
      { userId: buyerUserId, $or: [{ transferLockUntil: null },
        { transferLockUntil: { $exists: false } }, { transferLockUntil: { $lte: new Date() } }] },
      { $set: { transferLockUntil: new Date(Date.now()+2*60*1000) } },
      { new: true });
    if (!locked) return res.status(409).json({ message: "Un mouvement est en cours sur ton portefeuille PIZ. Réessaie dans quelques secondes." });
    lockAcquired = true;
    const balance = await balanceFor(buyerUserId);
    const [pending] = await LedgerEntry.aggregate([
      { $match: { userId: buyerUserId, kind: "withdrawal", status: "pending" } },
      { $group: { _id: null, amount: { $sum: "$amount" } } },
    ]);
    if (value > balance-(pending?.amount || 0)) return res.status(400).json({ message: "Solde PIZ disponible insuffisant pour cet achat." });
    const feeSetting = Number(process.env.PIZ_MARKETPLACE_COMMISSION_PERCENT);
    // Les ventes réglées en PIZ sont sans commission. Les ventes XAF utilisent
    // une validation séparée et la commission de 5 % au moment du règlement.
    const feePercent = 0;
    const feePiz = roundPiz(value*feePercent/100);
    const sellerNetPiz = roundPiz(value-feePiz);
    if (sellerNetPiz <= 0) return res.status(400).json({ message: "Le prix est trop faible après commission." });
    const safeTitle = String(title || "Ressource numérique").trim().slice(0,100);
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      await LedgerEntry.create([
        { userId: buyerUserId, kind: "transfer_out", amount: value,
          source: "marketplace-purchase", idempotencyKey: debitKey,
          description: `Achat marketplace — ${safeTitle}`, status: "posted",
          metadata: { orderId: requestId, listingId: String(listingId || ""), sellerId: String(sellerUserId), feePiz, currency: "PIZ" } },
        { userId: sellerUserId, kind: "reward", amount: sellerNetPiz,
          source: "marketplace-sale", idempotencyKey: `marketplace:${requestId}:seller`,
          description: `Vente marketplace — ${safeTitle}`, status: "posted",
          metadata: { orderId: requestId, listingId: String(listingId || ""), buyerId: String(buyerUserId), feePiz } },
        ...(feePiz > 0 ? [{ userId: REVENUE_RESERVE_USER_ID, kind: "reward", amount: feePiz,
          source: "marketplace-commission", idempotencyKey: `marketplace:${requestId}:fee`,
          description: `Commission marketplace — ${safeTitle}`, status: "posted",
          metadata: { orderId: requestId, listingId: String(listingId || ""), buyerId: String(buyerUserId), sellerId: String(sellerUserId), commissionPercent: feePercent } }] : []),
      ], { session });
    });
    return res.status(201).json({ message: "Achat réglé en PIZ.", amountPiz: value,
      feePiz, sellerNetPiz, commissionPercent: feePercent,
      balance: await balanceFor(buyerUserId) });
  } catch (error) {
    if (error.code === 11000 && buyerUserId) {
      const prior = await LedgerEntry.findOne({ userId: buyerUserId,
        source: "marketplace-purchase", idempotencyKey: `marketplace:${orderId}:buyer` }).lean();
      if (prior) return res.json({ message: "Achat PIZ déjà enregistré.", duplicate: true,
        balance: await balanceFor(buyerUserId), amountPiz: prior.amount });
    }
    console.error("PIZ marketplace purchase failed", error.message);
    return res.status(error.httpStatus || 500).json({ message: error.httpStatus ? error.message : "Impossible d’enregistrer le paiement marketplace." });
  } finally {
    if (session) await session.endSession();
    if (lockAcquired) await WalletAccount.updateOne({ userId: buyerUserId },
      { $set: { transferLockUntil: null } }).catch((error) => console.error("PIZ marketplace lock release failed", error.message));
  }
});

router.get("/payment-info", auth, (_req, res) => res.json({ provider: "MTN MoMo", recipient: recipientConfigured() ? normalizePhone(recipientNumber()) : "", configured: recipientConfigured(), currency: "XAF", pizPerXaf: PIZ_PER_XAF, xafPerPiz: 1 / PIZ_PER_XAF, commissionPercent: COMMISSION_PERCENT, mode: "manual-review" }));

router.post("/deposit", auth, async (req, res) => {
  try {
    const amountXaf = Number(req.body?.amountXaf);
    const reference = String(req.body?.transactionReference || "").trim().replace(/\s+/g, "").toUpperCase();
    const payerPhone = normalizePhone(req.body?.payerPhone);
    if (!recipientConfigured()) return res.status(503).json({ message: "Les dépôts sont suspendus : configure un numéro MTN MoMo Cameroun officiel et valide dans PIZ_MTN_RECIPIENT." });
    if (!Number.isInteger(amountXaf) || amountXaf <= 0 || amountXaf > 100000000 || !/^([A-Z0-9-]){6,80}$/.test(reference)) return res.status(400).json({ message: "Montant XAF ou référence MTN invalide. Indique la référence exacte du transfert." });
    if (payerPhone && !/^(\+?237)?6[0-9]{8}$/.test(payerPhone)) return res.status(400).json({ message: "Numéro MTN expéditeur invalide." });
    const idempotencyKey = `mtn-deposit:${reference}`;
    const existing = await LedgerEntry.findOne({ source: "mtn-manual-deposit", idempotencyKey });
    if (existing) return res.status(409).json({ message: "Cette référence de transaction a déjà été soumise." });
    const grossPiz = roundPiz(amountXaf * PIZ_PER_XAF);
    const feePiz = commissionOn(grossPiz);
    const entry = await LedgerEntry.create({ userId: req.user.userId, kind: "deposit", amount: 0, source: "mtn-manual-deposit", idempotencyKey, description: "Dépôt MTN MoMo en attente de vérification", status: "pending", metadata: { amountXaf, transactionReference: reference, payerPhone, recipient: normalizePhone(recipientNumber()), currency: "XAF", commissionPercent: COMMISSION_PERCENT, grossPiz, feePiz, netPiz: roundPiz(grossPiz - feePiz) } });
    return res.status(201).json({ message: "Demande reçue. Après vérification du transfert MTN, le montant net sera crédité automatiquement au taux affiché.", estimatedGrossPiz: grossPiz, estimatedFeePiz: feePiz, estimatedNetPiz: roundPiz(grossPiz - feePiz), entry });
  } catch (error) { console.error("PIZ manual deposit request failed", error); return res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? "Cette référence a déjà été soumise." : "Impossible d’enregistrer la demande de dépôt." }); }
});

router.post("/withdraw", auth, async (req, res) => {
  const userId = new mongoose.Types.ObjectId(req.user.userId);
  let lockAcquired = false;
  try {
    const amount = Number(req.body?.amount);
    const phone = normalizePhone(req.body?.phone);
    if (!validAmount(amount)) return res.status(400).json({ message: "Montant de retrait invalide." });
    if (!/^(\+?237)?6[0-9]{8}$/.test(phone)) return res.status(400).json({ message: "Saisis un numéro MTN Cameroun valide (9 chiffres ou indicatif +237)." });
    const requestedPiz = roundPiz(amount);
    const percentageFeePiz = commissionOn(requestedPiz);
    const payoutXaf = Math.floor((roundPiz(requestedPiz - percentageFeePiz) / PIZ_PER_XAF) + 1e-9);
    const feePiz = roundPiz(requestedPiz - payoutXaf * PIZ_PER_XAF);
    if (payoutXaf < 1) return res.status(400).json({ message: "Le montant net est inférieur à 1 FCFA après conversion et commission." });
    const locked = await WalletAccount.findOneAndUpdate(
      { userId, $or: [{ transferLockUntil: null }, { transferLockUntil: { $exists: false } }, { transferLockUntil: { $lte: new Date() } }] },
      { $set: { transferLockUntil: new Date(Date.now() + 2 * 60 * 1000) } },
      { new: true }
    );
    if (!locked) {
      if (!await WalletAccount.exists({ userId })) return res.status(409).json({ message: "Relie d’abord ton compte Veloce à PIZ." });
      return res.status(409).json({ message: "Un autre mouvement est en cours sur ton portefeuille. Réessaie dans quelques secondes." });
    }
    lockAcquired = true;
    const balance = await balanceFor(userId);
    const [pending] = await LedgerEntry.aggregate([
      { $match: { userId, kind: "withdrawal", status: "pending" } },
      { $group: { _id: null, amount: { $sum: "$amount" } } }
    ]);
    if (requestedPiz > balance - (pending?.amount || 0)) return res.status(400).json({ message: "Solde disponible insuffisant après les retraits déjà en attente." });
    const entry = await LedgerEntry.create({ userId, kind: "withdrawal", amount: requestedPiz, source: "mtn-manual-withdrawal", idempotencyKey: `mtn-withdrawal:${crypto.randomUUID()}`, description: "Demande de rachat PIZ par l’administrateur — en attente", status: "pending", metadata: { phone, currency: "PIZ", commissionPercent: COMMISSION_PERCENT, feePiz, payoutXaf } });
    return res.status(201).json({ message: "Demande de retrait enregistrée. Le montant net sera envoyé manuellement après vérification.", estimatedGrossPiz: requestedPiz, estimatedFeePiz: feePiz, estimatedPayoutXaf: payoutXaf, entry });
  } catch (error) { console.error("PIZ manual withdrawal request failed", error); return res.status(500).json({ message: "Impossible d’enregistrer la demande de retrait. Réessaie dans un instant." }); }
  finally { if (lockAcquired) await WalletAccount.updateOne({ userId }, { $set: { transferLockUntil: null } }).catch((error) => console.error("PIZ withdrawal lock release failed", error.message)); }
});

router.get("/admin/pending", adminAuth, async (_req, res) => {
  try {
    const [entries, treasuryBalance, assetReserveBalance, revenueReserveBalance, pendingDeposits, pendingWithdrawals] = await Promise.all([
      LedgerEntry.find({ status: "pending", source: { $in: ["mtn-manual-deposit", "mtn-manual-withdrawal"] } }).sort({ createdAt: 1 }).limit(100).select("userId kind amount source description status metadata createdAt"),
      balanceFor(TREASURY_USER_ID),
      balanceFor(ASSET_RESERVE_USER_ID),
      balanceFor(REVENUE_RESERVE_USER_ID),
      LedgerEntry.countDocuments({ status: "pending", source: "mtn-manual-deposit" }),
      LedgerEntry.countDocuments({ status: "pending", source: "mtn-manual-withdrawal" })
    ]);
    return res.json({ entries, treasuryBalance, assetReserveBalance, revenueReserveBalance, pendingDeposits, pendingWithdrawals, commissionPercent: COMMISSION_PERCENT, transferCommissionPercent: TRANSFER_COMMISSION_PERCENT, xafPerPiz: 1 / PIZ_PER_XAF });
  } catch (error) { console.error("PIZ pending request read failed", error); return res.status(500).json({ message: "Impossible de charger les demandes." }); }
});

router.post("/admin/:entryId/review", adminAuth, async (req, res) => {
  let session;
  try {
    const decision = req.body?.decision;
    if (!["approve", "reject"].includes(decision)) return res.status(400).json({ message: "Décision invalide." });
    if (!mongoose.isValidObjectId(req.params.entryId)) return res.status(400).json({ message: "Demande invalide." });
    const pendingFilter = { _id: req.params.entryId, status: "pending", source: { $in: ["mtn-manual-deposit", "mtn-manual-withdrawal"] } };
    session = await mongoose.startSession();
    let entry;
    let feePiz = 0;
    await session.withTransaction(async () => {
      const pendingEntry = await LedgerEntry.findOne(pendingFilter).session(session);
      if (!pendingEntry) throw Object.assign(new Error("Demande déjà traitée ou introuvable."), { httpStatus: 404 });
      if (decision === "approve" && pendingEntry.kind === "withdrawal") {
        await WalletAccount.updateOne({ userId: pendingEntry.userId }, { $inc: { balanceVersion: 1 } }, { session });
      }
      const update = { $set: { status: decision === "approve" ? "posted" : "rejected", "metadata.reviewedAt": new Date(), "metadata.reviewDecision": decision } };
      if (decision === "approve" && pendingEntry.kind === "deposit") {
        const amountXaf = Number(pendingEntry.metadata?.amountXaf);
        const grossPiz = roundPiz(amountXaf * PIZ_PER_XAF);
        feePiz = Number.isFinite(pendingEntry.metadata?.feePiz) ? pendingEntry.metadata.feePiz : commissionOn(grossPiz);
        const netPiz = roundPiz(grossPiz - feePiz);
        if (!Number.isInteger(amountXaf) || amountXaf <= 0 || netPiz <= 0) throw Object.assign(new Error("Montant du dépôt invalide."), { httpStatus: 400 });
        update.$set.amount = netPiz;
        update.$set["metadata.grossPiz"] = grossPiz;
        update.$set["metadata.pizAmount"] = netPiz;
        update.$set["metadata.feePiz"] = feePiz;
        update.$set["metadata.netPiz"] = netPiz;
      }
      if (decision === "approve" && pendingEntry.kind === "withdrawal") {
        const amountXaf = Number(req.body?.amountXaf);
        const transactionReference = String(req.body?.transactionReference || "").trim().replace(/\s+/g, "").toUpperCase();
        const expectedPayoutXaf = Number(pendingEntry.metadata?.payoutXaf);
        if (!Number.isInteger(amountXaf) || amountXaf !== expectedPayoutXaf || !/^([A-Z0-9-]){6,80}$/.test(transactionReference)) throw Object.assign(new Error(`Après l’envoi MTN, confirme exactement ${expectedPayoutXaf} FCFA et sa référence de transfert.`), { httpStatus: 400 });
        const duplicateReference = await LedgerEntry.exists({ "metadata.transactionReference": transactionReference, status: "posted", source: "mtn-manual-withdrawal" }).session(session);
        if (duplicateReference) throw Object.assign(new Error("Cette référence MTN de retrait est déjà enregistrée."), { httpStatus: 409 });
        feePiz = Number(pendingEntry.metadata?.feePiz) || commissionOn(pendingEntry.amount);
        update.$set["metadata.amountXaf"] = amountXaf;
        update.$set["metadata.transactionReference"] = transactionReference;
        update.$set["metadata.feePiz"] = feePiz;
      }
      entry = await LedgerEntry.findOneAndUpdate(pendingFilter, update, { new: true, session });
      if (!entry) throw Object.assign(new Error("Demande déjà traitée ou introuvable."), { httpStatus: 404 });
      if (decision === "approve" && feePiz > 0) {
        await LedgerEntry.create([{
          userId: REVENUE_RESERVE_USER_ID,
          kind: "reward",
          amount: roundPiz(feePiz),
          source: "piz-treasury-commission",
          idempotencyKey: `operation:${entry._id}`,
          description: `Commission de ${COMMISSION_PERCENT}% — ${pendingEntry.kind === "deposit" ? "dépôt" : "retrait"} MTN`,
          status: "posted",
          metadata: { operationId: String(entry._id), customerUserId: String(entry.userId), operationKind: pendingEntry.kind, commissionPercent: pendingEntry.metadata?.commissionPercent ?? COMMISSION_PERCENT }
        }], { session });
      }
    });
    return res.json({ message: decision === "approve" ? "Demande approuvée." : "Demande refusée.", entry, balance: await balanceFor(entry.userId) });
  } catch (error) {
    console.error("PIZ manual request review failed", error.message);
    return res.status(error.httpStatus || 500).json({ message: error.httpStatus ? error.message : "Impossible de traiter cette demande." });
  } finally { if (session) await session.endSession(); }
});

router.post("/internal/rewards", async (req, res) => {
  if (!process.env.PIZ_SERVICE_KEY || req.get("x-piz-service-key") !== process.env.PIZ_SERVICE_KEY) return res.sendStatus(401);
  try {
    const { userId, amount, idempotencyKey, description = "Récompense Veloce" } = req.body || {};
    const value = Number(amount);
    if (!mongoose.isValidObjectId(userId) || !Number.isFinite(value) || value <= 0 || value > 10000) return res.status(400).json({ message: "Compte ou montant de récompense invalide." });
    if (typeof idempotencyKey !== "string" || idempotencyKey.length < 8 || idempotencyKey.length > 160) return res.status(400).json({ message: "Une clé d’idempotence valide est obligatoire." });
    let entry;
    try {
      entry = await LedgerEntry.create({ userId, kind: "reward", amount: roundPiz(value), source: "veloce", idempotencyKey, description: String(description).slice(0, 240), status: "posted" });
    } catch (error) {
      if (error.code !== 11000) throw error;
      entry = await LedgerEntry.findOne({ source: "veloce", idempotencyKey });
      return res.json({ entry, balance: await balanceFor(userId), duplicate: true });
    }
    return res.status(201).json({ entry, balance: await balanceFor(userId), duplicate: false });
  } catch (error) { console.error("PIZ reward write failed", error); return res.status(500).json({ message: "Impossible d’enregistrer la récompense." }); }
});

router.post("/internal/veloce/sync", async (req, res) => {
  const expected = Buffer.from(process.env.PIZ_SERVICE_KEY || "");
  const provided = Buffer.from(req.get("x-piz-service-key") || "");
  if (!expected.length || expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) return res.sendStatus(401);
  const { pizUserId, veloceUserId, legacyUserId, username, totalPiz } = req.body || {};
  const total = roundPiz(Number(totalPiz));
  if (!mongoose.isValidObjectId(pizUserId) || !mongoose.isValidObjectId(veloceUserId) || !mongoose.isValidObjectId(legacyUserId) || !Number.isFinite(total) || total < 0 || total > 100000000) return res.status(400).json({ message: "ID PIZ ou total Veloce invalide." });
  if (!await PizUser.exists({ _id: pizUserId, status: "active" })) return res.status(404).json({ message: "Aucun compte PIZ actif ne correspond à cet ID." });
  let session;
  try {
    const targetId = new mongoose.Types.ObjectId(pizUserId);
    const oldId = new mongoose.Types.ObjectId(legacyUserId);
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const existingWallet = await WalletAccount.findOne({ userId: targetId }).session(session);
      const existingVeloceLink = await WalletAccount.findOne({ veloceUserId: new mongoose.Types.ObjectId(veloceUserId) }).session(session);
      if (existingWallet?.veloceUserId && String(existingWallet.veloceUserId) !== String(veloceUserId)) {
        throw Object.assign(new Error("Ce compte PIZ est déjà relié à un autre compte Veloce."), { httpStatus: 409 });
      }
      if (existingVeloceLink && String(existingVeloceLink.userId) !== String(targetId)) {
        throw Object.assign(new Error("Ce compte Veloce utilise déjà un autre compte PIZ."), { httpStatus: 409 });
      }
      await WalletAccount.updateOne(
        { userId: targetId },
        { $set: { username: String(username || "PIZ").trim().slice(0,30) || "PIZ", veloceUserId: new mongoose.Types.ObjectId(veloceUserId) }, $setOnInsert: { balanceVersion: 0 } },
        { upsert: true, session }
      );
      if (String(targetId) !== String(oldId)) {
        const migrationKey = `veloce-account:${veloceUserId}`;
        const migration = await LedgerEntry.findOne({ source: "veloce-id-migration", idempotencyKey: `${migrationKey}:new` }).session(session);
        if (!migration) {
          const legacyBalance = roundPiz(await balanceFor(oldId, session));
          await LedgerEntry.create([
            { userId: oldId, kind: "transfer_out", amount: legacyBalance, source: "veloce-id-migration", idempotencyKey: `${migrationKey}:old`, description: "Migration vers le compte central PIZ", status: "posted", metadata: { targetPizUserId: String(targetId) } },
            { userId: targetId, kind: "reward", amount: legacyBalance, source: "veloce-id-migration", idempotencyKey: `${migrationKey}:new`, description: "Actifs Veloce transférés vers le compte central PIZ", status: "posted", metadata: { sourceVeloceUserId: String(veloceUserId) } },
          ], { session });
        }
      }
      const syncKey = `veloce-total:${veloceUserId}`;
      const syncFilter = { userId: targetId, source: "veloce-activity-sync", idempotencyKey: syncKey };
      const current = await LedgerEntry.findOne(syncFilter).session(session);
      if (!current) {
        const alreadyMigrated = String(targetId) !== String(oldId) && await LedgerEntry.exists({ source: "veloce-id-migration", idempotencyKey: `veloce-account:${veloceUserId}:new` }).session(session);
        await LedgerEntry.create([{ ...syncFilter, kind: "reward", amount: alreadyMigrated ? 0 : total,
          description: "Actifs Veloce synchronisés dans PIZ", status: "posted", metadata: { totalGeneratedPiz: total, syncedAt: new Date(), sourceVeloceUserId: String(veloceUserId) } }], { session });
      } else {
        const previousTotal = Number(current.metadata?.totalGeneratedPiz) || 0;
        const increase = roundPiz(Math.max(0, total - previousTotal));
        await LedgerEntry.updateOne({ _id: current._id }, { $inc: { amount: increase }, $set: { "metadata.totalGeneratedPiz": total, "metadata.syncedAt": new Date() } }, { session });
      }
      const currentBalance = await balanceFor(targetId, session);
      const [pending] = await LedgerEntry.aggregate([
        { $match: { userId: targetId, kind: "withdrawal", status: "pending" } },
        { $group: { _id: null, amount: { $sum: "$amount" } } }
      ]).session(session);
      const availableBalanceUnits = Math.max(0, Math.round((currentBalance - (pending?.amount || 0)) * 1000000));
      await WalletAccount.updateOne(
        { userId: targetId },
        { $set: { veloceSyncCheckpointUnits: availableBalanceUnits }, $inc: { balanceVersion: 1 } },
        { session }
      );
    });
    const balance = await balanceFor(targetId);
    const [pending] = await LedgerEntry.aggregate([
      { $match: { userId: targetId, kind: "withdrawal", status: "pending" } },
      { $group: { _id: null, amount: { $sum: "$amount" } } }
    ]);
    const availableBalance = roundPiz(Math.max(0, balance - (pending?.amount || 0)));
    return res.json({ pizUserId: String(targetId), synchronizedPiz: total, balance, balanceUnits: Math.round(balance * 1000000), availableBalance, availableBalanceUnits: Math.round(availableBalance * 1000000) });
  } catch (error) {
    console.error("PIZ Veloce ID sync failed", error.message);
    return res.status(error.httpStatus || 500).json({ message: error.message || "Impossible de synchroniser les actifs Veloce dans PIZ." });
  } finally { if (session) await session.endSession(); }
});

router.post("/internal/veloce/reconcile", async (req, res) => {
  const expected = Buffer.from(process.env.PIZ_SERVICE_KEY || "");
  const provided = Buffer.from(req.get("x-piz-service-key") || "");
  if (!expected.length || expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) return res.sendStatus(401);

  const { pizUserId, veloceUserId, username } = req.body || {};
  const localBalanceUnits = Number(req.body?.localBalanceUnits);
  if (!mongoose.isValidObjectId(pizUserId) || !mongoose.isValidObjectId(veloceUserId) ||
      !Number.isSafeInteger(localBalanceUnits) || localBalanceUnits < 0 || localBalanceUnits > 100000000000000) {
    return res.status(400).json({ message: "ID ou solde de synchronisation invalide." });
  }

  const userId = new mongoose.Types.ObjectId(pizUserId);
  const veloceId = new mongoose.Types.ObjectId(veloceUserId);
  let lockAcquired = false;
  let session;
  try {
    const existingWallet = await WalletAccount.findOne({ userId }).select("veloceUserId").lean();
    if (!existingWallet) return res.status(404).json({ message: "Le portefeuille PIZ n’existe pas encore." });
    if (existingWallet.veloceUserId && String(existingWallet.veloceUserId) !== String(veloceId)) {
      return res.status(409).json({ message: "Ce portefeuille PIZ est déjà associé à un autre compte Veloce." });
    }
    const otherWallet = await WalletAccount.findOne({ veloceUserId: veloceId, userId: { $ne: userId } }).select("userId").lean();
    if (otherWallet) return res.status(409).json({ message: "Ce compte Veloce est déjà associé à un autre portefeuille PIZ." });

    const locked = await WalletAccount.findOneAndUpdate(
      { userId, $or: [{ transferLockUntil: null }, { transferLockUntil: { $exists: false } }, { transferLockUntil: { $lte: new Date() } }] },
      { $set: { transferLockUntil: new Date(Date.now() + 2 * 60 * 1000), veloceUserId: veloceId } },
      { new: true }
    );
    if (!locked) return res.status(409).json({ message: "Un mouvement PIZ est en cours. La synchronisation va réessayer automatiquement." });
    lockAcquired = true;

    session = await mongoose.startSession();
    let synchronized;
    await session.withTransaction(async () => {
      const wallet = await WalletAccount.findOne({ userId }).session(session);
      if (!wallet || (wallet.veloceUserId && String(wallet.veloceUserId) !== String(veloceId))) {
        throw Object.assign(new Error("Le lien entre les deux comptes n’est plus valide."), { httpStatus: 409 });
      }
      let checkpointUnits = Number(wallet.veloceSyncCheckpointUnits);
      if (!Number.isSafeInteger(checkpointUnits) || checkpointUnits < 0) checkpointUnits = localBalanceUnits;
      const deltaUnits = localBalanceUnits - checkpointUnits;
      const nextVersion = Number(wallet.veloceSyncVersion || 0) + (deltaUnits === 0 ? 0 : 1);

      if (deltaUnits !== 0) {
        const amount = roundPiz(Math.abs(deltaUnits) / 1000000);
        if (deltaUnits < 0) {
          const balance = await balanceFor(userId, session);
          const [pending] = await LedgerEntry.aggregate([
            { $match: { userId, kind: "withdrawal", status: "pending" } },
            { $group: { _id: null, amount: { $sum: "$amount" } } }
          ]).session(session);
          if (balance - (pending?.amount || 0) < amount) {
            throw Object.assign(new Error("Le solde PIZ a changé dans une autre application. Veloce bloque cette opération pour éviter un solde incorrect."), { httpStatus: 409 });
          }
        }
        await LedgerEntry.create([{
          userId,
          kind: deltaUnits > 0 ? "reward" : "transfer_out",
          amount,
          source: "veloce-wallet-sync",
          idempotencyKey: `${veloceId}:${nextVersion}`,
          description: deltaUnits > 0 ? "Solde Veloce synchronisé dans PIZ" : "Dépenses Veloce synchronisées dans PIZ",
          status: "posted",
          metadata: { veloceUserId: String(veloceId), deltaUnits, syncVersion: nextVersion }
        }], { session });
      }

      const balance = await balanceFor(userId, session);
      const [pending] = await LedgerEntry.aggregate([
        { $match: { userId, kind: "withdrawal", status: "pending" } },
        { $group: { _id: null, amount: { $sum: "$amount" } } }
      ]).session(session);
      const availableBalance = roundPiz(Math.max(0, balance - (pending?.amount || 0)));
      const availableBalanceUnits = Math.max(0, Math.round(availableBalance * 1000000));
      await WalletAccount.updateOne(
        { userId },
        { $set: {
          username: String(username || wallet.username || "PIZ").trim().slice(0, 30) || "PIZ",
          veloceUserId: veloceId,
          veloceSyncCheckpointUnits: availableBalanceUnits,
          veloceSyncVersion: nextVersion
        }, $inc: { balanceVersion: 1 } },
        { session }
      );
      synchronized = { balance, availableBalance, availableBalanceUnits, deltaUnits };
    });
    const marketplaceToken = jwt.sign({
      userId: String(userId),
      scope: "piz-marketplace-link",
      sessionSource: "veloce",
      veloceUserId: String(veloceId)
    }, process.env.JWT_SECRET, { expiresIn: "15m" });
    return res.json({ pizUserId: String(userId), veloceUserId: String(veloceId), marketplaceToken, ...synchronized });
  } catch (error) {
    console.error("PIZ automatic Veloce sync failed:", error.message);
    return res.status(error.httpStatus || 500).json({ message: error.httpStatus ? error.message : "Impossible de synchroniser le portefeuille PIZ." });
  } finally {
    if (session) await session.endSession();
    if (lockAcquired) await WalletAccount.updateOne({ userId }, { $set: { transferLockUntil: null } }).catch((error) => console.error("PIZ sync lock release failed:", error.message));
  }
});

router.post("/internal/veloce/link-account", async (req, res) => {
  const expected = Buffer.from(process.env.PIZ_SERVICE_KEY || "");
  const provided = Buffer.from(req.get("x-piz-service-key") || "");
  if (!expected.length || expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) return res.sendStatus(401);
  try {
    const userId = String(req.body?.pizUserId || "");
    const password = String(req.body?.password || "");
    if (!mongoose.isValidObjectId(userId) || !password || password.length > 200) return res.status(400).json({ message: "ID PIZ ou mot de passe invalide." });
    const user = await PizUser.findOne({ _id: userId, status: "active" }).select("username +passwordSalt +passwordHash");
    if (!user) return res.status(401).json({ message: "ID PIZ ou mot de passe incorrect." });
    const actual = Buffer.from(user.passwordHash, "hex");
    const candidate = Buffer.from((await scrypt(password, user.passwordSalt, 64)).toString("hex"), "hex");
    if (actual.length !== candidate.length || !crypto.timingSafeEqual(actual, candidate)) return res.status(401).json({ message: "ID PIZ ou mot de passe incorrect." });
    return res.json({ userId: String(user._id), username: user.username });
  } catch (error) {
    console.error("Veloce PIZ account proof failed", error.message);
    return res.status(500).json({ message: "Impossible de vérifier le compte PIZ." });
  }
});

router.post("/internal/clan-charge", async (req, res) => {
  const expected = process.env.PIZ_SERVICE_KEY || "";
  const provided = req.get("x-piz-service-key") || "";
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  if (!expected || expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) return res.sendStatus(401);
  let session;
  const { pizUserId, legacyUserId, username, totalPiz, clanId } = req.body || {};
  const userId = pizUserId;
  const syncedTotal = roundPiz(Number(totalPiz));
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(legacyUserId) || !/^[a-f0-9]{24}$/i.test(String(clanId || "")) || !Number.isFinite(syncedTotal) || syncedTotal < 0) {
    return res.status(400).json({ message: "Données de création du clan invalides." });
  }
  if (!await PizUser.exists({ _id: userId, status: "active" })) return res.status(404).json({ message: "Compte PIZ lié introuvable. Reconnecte Veloce avec ton ID PIZ." });
  const clanCost = 0.8;
  const debitKey = `clan:${clanId}:debit`;
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      await WalletAccount.findOneAndUpdate(
        { userId },
        { $set: { username: String(username || "Veloce").trim().slice(0, 30) || "Veloce", linkedAt: new Date() }, $setOnInsert: { balanceVersion: 0 } },
        { upsert: true, new: true, setDefaultsOnInsert: true, session }
      );
      const syncKey = `veloce-total:${legacyUserId}`;
      const syncFilter = { userId, source: "veloce-activity-sync", idempotencyKey: syncKey };
      const priorSync = await LedgerEntry.findOne(syncFilter).session(session);
      if (!priorSync) {
        await LedgerEntry.create([{
          ...syncFilter,
          kind: "reward",
          amount: syncedTotal,
          description: "Total Veloce synchronisé avant création d’un clan",
          status: "posted",
          metadata: { totalGeneratedPiz: syncedTotal, syncedAt: new Date() }
        }], { session });
      } else {
        const oldTotal = Number(priorSync.metadata?.totalGeneratedPiz);
        const baseline = Number.isFinite(oldTotal) && oldTotal >= 0 ? oldTotal : syncedTotal;
        const increase = roundPiz(Math.max(0, syncedTotal - baseline));
        await LedgerEntry.updateOne(
          { _id: priorSync._id },
          { $inc: { amount: increase }, $set: { description: "Récompenses Veloce synchronisées", status: "posted", "metadata.totalGeneratedPiz": syncedTotal, "metadata.syncedAt": new Date() } },
          { session }
        );
      }
      const senderAccount = await WalletAccount.findOneAndUpdate({ userId }, { $inc: { balanceVersion: 1 } }, { new: true, session });
      if (!senderAccount) throw Object.assign(new Error("Compte PIZ introuvable."), { httpStatus: 409 });
      const available = await balanceFor(userId, session);
      const [pending] = await LedgerEntry.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(userId), kind: "withdrawal", status: "pending" } },
        { $group: { _id: null, amount: { $sum: "$amount" } } }
      ]).session(session);
      if (available - (pending?.amount || 0) < clanCost) throw Object.assign(new Error("Solde PIZ disponible insuffisant pour payer la création du clan (0,80 PIZ)."), { httpStatus: 400 });
      await LedgerEntry.create([
        { userId, kind: "transfer_out", amount: clanCost, source: "piz-clan-creation-fee", idempotencyKey: debitKey, description: "Frais de création de clan Veloce (0,80 PIZ)", status: "posted", metadata: { clanId, commissionPercent: 0 } },
        { userId: REVENUE_RESERVE_USER_ID, kind: "reward", amount: clanCost, source: "piz-clan-fee", idempotencyKey: `clan:${clanId}:treasury`, description: "Frais de création de clan Veloce", status: "posted", metadata: { clanId, customerUserId: String(userId), feePiz: clanCost } }
      ], { session });
    });
    return res.status(201).json({ message: "Frais de création débités.", amountPiz: clanCost, balance: await balanceFor(userId) });
  } catch (error) {
    if (error.code === 11000) {
      const prior = await LedgerEntry.findOne({ userId, source: "piz-clan-creation-fee", idempotencyKey: debitKey }).lean();
      if (prior) return res.json({ message: "Frais de création déjà enregistrés.", amountPiz: prior.amount, balance: await balanceFor(userId), duplicate: true });
    }
    console.error("PIZ Veloce clan charge failed", error.message);
    return res.status(error.httpStatus || 500).json({ message: error.httpStatus ? error.message : "Impossible d’enregistrer les frais du clan dans PIZ." });
  } finally { if (session) await session.endSession(); }
});

module.exports = router;
