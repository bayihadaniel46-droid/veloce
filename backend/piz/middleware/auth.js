const jwt = require("jsonwebtoken");

module.exports = (req, res, next) => {
  const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  if (!token) return res.status(401).json({ message: "Connexion requise." });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload.userId || payload.scope !== "piz-wallet") return res.status(401).json({ message: "Session PIZ invalide." });
    req.user = { userId: payload.userId };
    return next();
  } catch { return res.status(401).json({ message: "Session invalide ou expirée." }); }
};
