const dialog = document.querySelector("#connectDialog");
const connectError = document.querySelector("#connectError");
const connectSubmit = document.querySelector("#connectSubmit");
const tokenKey = "piz.sessionToken";
const marketplaceParams = new URLSearchParams(window.location.search);
const marketplaceReturnUrl = marketplaceParams.get("marketplace_return") || "";
const marketplaceState = marketplaceParams.get("marketplace_state") || "";
let marketplaceLinkStarted = false;
let pizAuthMode = "register";
const positiveKinds = new Set(["reward", "deposit", "transfer_in", "adjustment"]);
let transactionMode = "deposit";
let conversionTerms = { xafPerPiz: 1000, commissionPercent: 2 };
let transferRecipientId = "";
let transferRequestId = "";
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const formatAmount = (value) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 }).format(Number(value) || 0);
const formatDate = (value) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const showToast = (message) => {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.setTimeout(() => toast.classList.remove("visible"), 3200);
};
function openDialog() {
  connectError.textContent = "";
  document.querySelector("#pizUsername").value = "";
  document.querySelector("#pizEmail").value = "";
  document.querySelector("#pizPassword").value = "";
  dialog.showModal();
  document.querySelector(pizAuthMode === "register" ? "#pizUsername" : "#pizEmail").focus();
}
function setPizAuthMode(mode) {
  pizAuthMode = mode === "login" ? "login" : "register";
  const register = pizAuthMode === "register";
  document.querySelector("#pizUsernameField").classList.toggle("hidden", !register);
  document.querySelector("#pizUsername").required = register;
  document.querySelector("#pizPassword").autocomplete = register ? "new-password" : "current-password";
  document.querySelector("#pizAuthTitle").innerHTML = register ? "Ouvre ton compte<br><em>PIZ.</em>" : "Heureux de te<br><em>revoir.</em>";
  document.querySelector("#pizAuthCopy").textContent = register ? "Crée ton portefeuille central. Ton ID PIZ personnel sera généré dès l’inscription." : "Connecte-toi avec l’adresse e-mail et le mot de passe de ton compte PIZ.";
  connectSubmit.innerHTML = register ? "Créer mon compte PIZ <span>→</span>" : "Se connecter <span>→</span>";
  document.querySelectorAll("[data-piz-mode]").forEach((button) => button.classList.toggle("active", button.dataset.pizMode === pizAuthMode));
}
function setDisconnected() {
  sessionStorage.removeItem(tokenKey);
  document.querySelector("#balanceValue").textContent = "— — —";
  document.querySelector("#balanceCaption").textContent = "Créez ou ouvrez votre compte PIZ pour consulter vos actifs.";
  document.querySelector("#creditCount").textContent = "—";
  document.querySelector("#movementCount").textContent = "—";
  document.querySelector("#accountStatus").textContent = "En attente";
  document.querySelector("#accountCaption").textContent = "Compte PIZ requis";
  document.querySelector("#personalAccountId").classList.add("hidden");
  document.querySelector("#disconnect").classList.add("hidden");
  document.querySelector("#transferPanel").classList.add("hidden");
  document.querySelector("#transferSelectedId").textContent = "Aucun destinataire choisi";
  document.querySelector("#connectTop").classList.remove("hidden");
  document.querySelector("#activityContent").innerHTML = '<div class="empty-icon">↗</div><h3>Votre activité apparaîtra ici</h3><p>Créez ou ouvrez votre compte PIZ pour consulter vos mouvements.</p><button id="connectInline" class="text-button">Ouvrir mon compte <span>→</span></button>';
  document.querySelector("#connectInline").addEventListener("click", openDialog);
}
function renderEntries(entries) {
  const content = document.querySelector("#activityContent");
  if (!entries.length) {
    content.innerHTML = '<div class="empty-icon">✳</div><h3>Aucun mouvement pour le moment</h3><p>Les récompenses PIZ liées à votre activité apparaîtront ici lorsqu’elles seront activées.</p>';
    return;
  }
  const ordered = [...entries].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  content.innerHTML = `<ul class="entry-list">${ordered.map((entry) => {
    const positive = positiveKinds.has(entry.kind);
    const title = ({ reward: "Récompense", deposit: "Dépôt", withdrawal: "Retrait", transfer_in: "Transfert reçu", transfer_out: "Transfert envoyé", adjustment: "Ajustement" })[entry.kind] || "Mouvement";
    const status = ({ pending: "En attente", posted: "Confirmé", rejected: "Refusé" })[entry.status] || "";
    const fee = Number(entry.metadata?.feePiz) || 0;
    const detail = [entry.description, fee > 0 ? `Commission ${formatAmount(fee)} PIZ` : "", formatDate(entry.createdAt)].filter(Boolean).join(" · ");
    const amountSign = ["pending", "rejected"].includes(entry.status) ? "" : positive ? "+" : "−";
    const amountClass = entry.status === "pending" ? "" : positive && entry.status !== "rejected" ? "" : "negative";
    const isUnapprovedDeposit = entry.kind === "deposit" && entry.status !== "posted";
    const displayedAmount = isUnapprovedDeposit ? entry.metadata?.amountXaf : entry.amount;
    const displayedCurrency = isUnapprovedDeposit ? "XAF" : "PIZ";
    return `<li class="entry-row"><span class="entry-icon ${positive ? "" : "negative"}">${positive ? "↗" : "↘"}</span><div class="entry-detail"><strong>${title}<span class="entry-status ${entry.status || ""}">${status}</span></strong><span>${escapeHtml(detail)}</span></div><span class="entry-amount ${amountClass}">${amountSign}${formatAmount(displayedAmount)} ${displayedCurrency}</span></li>`;
  }).join("")}</ul>`;
}
async function loadWallet(token) {
  connectSubmit.disabled = true;
  connectSubmit.textContent = "Connexion en cours…";
  connectError.textContent = "";
  try {
    const response = await fetch("/api/wallet/me", { headers: { Authorization: `Bearer ${token}` } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || (response.status === 401 ? "La session PIZ a expiré. Reconnectez-vous depuis Veloce." : "Le portefeuille n’a pas pu être chargé."));
    sessionStorage.setItem(tokenKey, token);
    conversionTerms = { xafPerPiz: Number(data.xafPerPiz) || 1000, commissionPercent: Number.isFinite(Number(data.commissionPercent)) ? Number(data.commissionPercent) : 2 };
    document.querySelector("#balanceValue").textContent = formatAmount(data.availableBalance ?? data.balance);
    document.querySelector("#balanceCaption").textContent = Number(data.reservedAmount) > 0
      ? `${formatAmount(data.reservedAmount)} PIZ réservés pour un retrait en attente.`
      : "Actifs du registre central de votre compte PIZ.";
    document.querySelector("#creditCount").textContent = String((data.entries || []).filter((entry) => entry.status === "posted" && positiveKinds.has(entry.kind)).length);
    document.querySelector("#movementCount").textContent = String((data.entries || []).length);
    document.querySelector("#accountStatus").textContent = "Connecté";
    document.querySelector("#accountStatus").style.color = "var(--mint)";
    document.querySelector("#accountCaption").textContent = "Compte PIZ actif";
    document.querySelector("#personalIdValue").textContent = data.userId || "ID indisponible";
    document.querySelector("#personalAccountId").classList.toggle("hidden", !data.userId);
    document.querySelector("#disconnect").classList.remove("hidden");
    document.querySelector("#transferPanel").classList.remove("hidden");
    document.querySelector("#connectTop").classList.add("hidden");
    renderEntries(data.entries || []);
    if (dialog.open) dialog.close();
    if (marketplaceReturnUrl) await completeMarketplaceLink(token);
    showToast("Portefeuille PIZ connecté. Les récompenses Veloce ont été synchronisées.");
  } catch (error) {
    if (error.message?.includes("session PIZ a expiré")) sessionStorage.removeItem(tokenKey);
    if (!dialog.open) openDialog();
    connectError.textContent = error.message || "Connexion impossible. Réessayez.";
  } finally {
    connectSubmit.disabled = false;
    connectSubmit.innerHTML = 'Connecter mon portefeuille <span>→</span>';
  }
}

async function completeMarketplaceLink(token) {
  if (marketplaceLinkStarted || !marketplaceReturnUrl ||
      !/^[A-Za-z0-9_-]{16,100}$/.test(marketplaceState)) return;
  marketplaceLinkStarted = true;
  try {
    const response = await fetch("/api/wallet/marketplace/link-code", {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ returnUrl: marketplaceReturnUrl, state: marketplaceState }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.code) throw new Error(data.message || "La liaison marketplace PIZ a échoué.");
    const destination = new URL(marketplaceReturnUrl);
    destination.searchParams.set("pizCode", data.code);
    destination.searchParams.set("state", marketplaceState);
    window.location.assign(destination.toString());
  } catch (error) {
    marketplaceLinkStarted = false;
    showToast(error.message || "Impossible de relier le compte au marketplace.");
  }
}
document.querySelector("#connectTop").addEventListener("click", openDialog);
document.querySelector("#connectInline").addEventListener("click", openDialog);
document.querySelector("#disconnect").addEventListener("click", () => { setDisconnected(); showToast("Session PIZ déconnectée."); });
function openTransaction(mode) {
  const token = sessionStorage.getItem(tokenKey);
  if (!token) { openDialog(); showToast("Connectez d’abord votre compte Veloce."); return; }
  transactionMode = mode;
  const isDeposit = mode === "deposit";
  document.querySelector("#transactionTitle").innerHTML = isDeposit ? 'Acheter des <em>PIZ.</em>' : 'Retrait <em>en FCFA.</em>';
  document.querySelector("#transactionAmountLabel").textContent = isDeposit ? "MONTANT D’ACHAT (XAF)" : "MONTANT À RETIRER (PIZ)";
  document.querySelector("#transactionKicker").textContent = isDeposit ? "ACHAT PIZ · MTN MOMO" : "RETRAIT MTN · VALIDATION MANUELLE";
  document.querySelector("#transactionCopy").textContent = isDeposit
    ? "Achetez des PIZ en envoyant le montant choisi par MTN MoMo au numéro indiqué. Après vérification manuelle du reçu, les PIZ nets seront crédités à votre compte."
    : "Soumets une demande de rachat au trésor PIZ. Après approbation manuelle, l’administrateur enverra le montant FCFA net au numéro MTN indiqué. La commission de 2 % est affichée avant l’envoi."
  ;
  document.querySelector("#depositInstructions").classList.toggle("hidden", !isDeposit);
  document.querySelector("#depositFields").classList.toggle("hidden", !isDeposit);
  document.querySelector("#withdrawFields").classList.toggle("hidden", isDeposit);
  const amountInput = document.querySelector("#transactionAmount");
  amountInput.value = "";
  amountInput.step = isDeposit ? "1" : "0.000001";
  amountInput.min = isDeposit ? "1" : "0.000001";
  document.querySelector("#transactionReference").value = "";
  document.querySelector("#payerPhone").value = "";
  document.querySelector("#withdrawPhone").value = "";
  document.querySelector("#transferConfirmed").checked = false;
  document.querySelector("#transactionError").textContent = "";
  document.querySelector("#transactionSubmit").textContent = "Envoyer la demande →";
  document.querySelector("#transactionSubmit").disabled = false;
  document.querySelector("#transactionEstimate").textContent = "";
  dialog.close();
  document.querySelector("#transactionDialog").showModal();
  if (isDeposit || mode === "withdraw") fetch("/api/wallet/payment-info", { headers: { Authorization: `Bearer ${token}` } }).then((response) => response.ok ? response.json() : null).then((info) => {
    if (!info) return;
    conversionTerms = { xafPerPiz: Number(info.xafPerPiz) || 1000, commissionPercent: Number(info.commissionPercent) || 0 };
    updateTransactionEstimate();
    if (isDeposit) {
      document.querySelector("#recipientNumber").textContent = info.configured ? info.recipient : "Non configuré";
      document.querySelector("#recipientHelp").textContent = info.configured
        ? "Verse uniquement vers ce numéro PIZ. La référence est sur le SMS ou reçu MTN après confirmation."
        : "Dépôts suspendus : aucun numéro MTN de réception vérifié n’est configuré sur PIZ.";
      document.querySelector("#transactionSubmit").disabled = !info.configured;
    }
  }).catch(() => {});
}
document.querySelector("#buyPizButton").addEventListener("click", () => openTransaction("deposit"));
document.querySelector("#exchangeButton").addEventListener("click", () => {
  if (!sessionStorage.getItem(tokenKey)) { openDialog(); showToast("Connectez d’abord votre compte Veloce."); return; }
  document.querySelector("#exchangeDialog").showModal();
});
document.querySelector("#exchangeToUser").addEventListener("click", () => {
  document.querySelector("#exchangeDialog").close();
  document.querySelector("#transferPanel").classList.remove("hidden");
  document.querySelector("#transferPanel").scrollIntoView({ behavior: "smooth", block: "center" });
  document.querySelector("#transferSearch").focus({ preventScroll: true });
});
document.querySelector("#exchangeToTreasury").addEventListener("click", () => {
  document.querySelector("#exchangeDialog").close();
  openTransaction("withdraw");
});
document.querySelector("#copyPersonalId").addEventListener("click", async () => {
  const id = document.querySelector("#personalIdValue").textContent;
  if (!id || id === "ID indisponible") return;
  try { await navigator.clipboard.writeText(id); showToast("Votre ID personnel PIZ a été copié."); }
  catch { showToast(`Votre ID PIZ : ${id}`); }
});
document.querySelector("#copyTreasuryId").addEventListener("click", async () => {
  const id = "000000000000000000000001";
  try { await navigator.clipboard.writeText(id); showToast("L’ID public du trésor PIZ a été copié."); }
  catch { showToast(`ID public du trésor PIZ : ${id}`); }
});
function updateTransactionEstimate() {
  const amount = Number(document.querySelector("#transactionAmount").value);
  const output = document.querySelector("#transactionEstimate");
  if (!Number.isFinite(amount) || amount <= 0) { output.textContent = ""; return; }
  if (transactionMode === "deposit") {
    const grossPiz = amount / conversionTerms.xafPerPiz;
    const feePiz = grossPiz * conversionTerms.commissionPercent / 100;
    output.textContent = `Estimation : ${formatAmount(grossPiz)} PIZ brut · commission ${formatAmount(feePiz)} PIZ · crédit net ${formatAmount(grossPiz - feePiz)} PIZ.`;
  } else {
    const feeAtRate = amount * conversionTerms.commissionPercent / 100;
    const payoutXaf = Math.floor((amount - feeAtRate) * conversionTerms.xafPerPiz + 1e-9);
    const feePiz = amount - payoutXaf / conversionTerms.xafPerPiz;
    output.textContent = `Estimation : ${formatAmount(feePiz)} PIZ de commission · ${formatAmount(payoutXaf)} FCFA envoyés après validation.`;
  }
}
document.querySelector("#transactionAmount").addEventListener("input", updateTransactionEstimate);
document.querySelector("#convertButton").addEventListener("click", () => {
  const piz = Number(document.querySelector("#conversionAmount").value);
  if (!Number.isFinite(piz) || piz < 0) { document.querySelector("#conversionResult").textContent = "Saisis une valeur PIZ valide."; return; }
  const xaf = piz * conversionTerms.xafPerPiz;
  document.querySelector("#conversionResult").textContent = `${formatAmount(piz)} PIZ = ${formatAmount(xaf)} FCFA avant commission`;
});
document.querySelector("#transactionSubmit").addEventListener("click", async () => {
  const token = sessionStorage.getItem(tokenKey);
  const errorBox = document.querySelector("#transactionError");
  const button = document.querySelector("#transactionSubmit");
  const amount = Number(document.querySelector("#transactionAmount").value);
  const payload = transactionMode === "deposit"
    ? { amountXaf: amount, transactionReference: document.querySelector("#transactionReference").value.trim(), payerPhone: document.querySelector("#payerPhone").value.trim() }
    : { amount, phone: document.querySelector("#withdrawPhone").value.trim() };
  if (!Number.isFinite(amount) || amount <= 0) { errorBox.textContent = transactionMode === "deposit" ? "Saisissez un montant valide en FCFA." : "Saisissez un montant valide en PIZ."; return; }
  if (transactionMode === "deposit" && !document.querySelector("#transferConfirmed").checked) { errorBox.textContent = "Confirmez d’abord que le transfert MTN a déjà été effectué."; return; }
  errorBox.textContent = "";
  button.disabled = true;
  button.textContent = "Envoi en cours…";
  try {
    const response = await fetch(`/api/wallet/${transactionMode}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "La demande n’a pas pu être enregistrée.");
    document.querySelector("#transactionDialog").close();
    showToast(data.message || "Demande enregistrée, en attente de vérification.");
    await loadWallet(token);
  } catch (error) { errorBox.textContent = error.message; }
  finally { button.disabled = false; button.innerHTML = "Envoyer la demande <span>→</span>"; }
});

const transferSearch = document.querySelector("#transferSearch");
const transferRows = document.querySelector("#transferUserRows");
const transferAmount = document.querySelector("#transferAmount");
const transferSubmit = document.querySelector("#transferSubmit");
const transferError = document.querySelector("#transferError");
document.querySelector("#transferFind").addEventListener("click", async () => {
  const token = sessionStorage.getItem(tokenKey);
  const q = transferSearch.value.trim();
  transferError.textContent = "";
  transferRecipientId = "";
  transferRequestId = "";
  document.querySelector("#transferSelectedId").textContent = "Aucun destinataire choisi";
  transferSubmit.disabled = true;
  if (!/^[a-f\d]{24}$/i.test(q)) { transferError.textContent = "Saisis l’ID personnel PIZ complet (24 caractères)."; return; }
  try {
    const response = await fetch(`/api/wallet/transfer-users?q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Recherche impossible.");
    transferRows.innerHTML = data.users?.length ? data.users.map((user) => `<tr><td>${escapeHtml(user.username)}</td><td><button class="choose-transfer-user" type="button" data-user-id="${escapeHtml(user.id)}" data-username="${escapeHtml(user.username)}" data-account-kind="${escapeHtml(user.kind || "member")}">${user.kind === "treasury" ? "Échanger avec le trésor" : "Choisir ce destinataire"}</button></td></tr>`).join("") : '<tr><td colspan="2">Aucun portefeuille PIZ relié ne correspond à cet ID.</td></tr>';
    document.querySelector("#transferResults").classList.remove("hidden");
  } catch (error) { transferError.textContent = error.message || "Recherche impossible."; }
});
transferRows.addEventListener("click", (event) => {
  const button = event.target.closest(".choose-transfer-user");
  if (!button) return;
  transferRecipientId = button.dataset.userId;
  document.querySelector("#transferSelectedId").textContent = transferRecipientId;
  transferRequestId = "";
  if (button.dataset.accountKind === "treasury") {
    transferError.textContent = "ID du trésor reconnu. Le formulaire de retrait en FCFA va s’ouvrir.";
    document.querySelector("#transferPanel").classList.add("hidden");
    openTransaction("withdraw");
    return;
  }
  transferError.textContent = `Destinataire choisi : ${button.dataset.username}.`;
  transferRows.querySelectorAll("button").forEach((item) => { item.textContent = item === button ? "Choisi ✓" : "Choisir"; });
  transferSubmit.disabled = !(Number(transferAmount.value) > 0);
});
transferAmount.addEventListener("input", () => {
  transferRequestId = "";
  const amount = Number(transferAmount.value);
  const fee = Math.round(amount * 0.05 * 1e6) / 1e6;
  const net = Math.round((amount - fee) * 1e6) / 1e6;
  document.querySelector("#transferEstimate").textContent = Number.isFinite(amount) && amount > 0
    ? `Commission de l’entreprise (5 %) : ${formatAmount(fee)} PIZ · montant reçu : ${formatAmount(net)} PIZ.`
    : "Commission 5 % · reçu net : — PIZ";
  transferSubmit.disabled = !transferRecipientId || !(Number.isFinite(amount) && amount > 0);
});
transferSubmit.addEventListener("click", async () => {
  const token = sessionStorage.getItem(tokenKey);
  const amount = Number(transferAmount.value);
  transferError.textContent = "";
  if (!transferRecipientId || !Number.isFinite(amount) || amount <= 0) { transferError.textContent = "Choisis un destinataire et un montant valide."; return; }
  transferSubmit.disabled = true;
  transferSubmit.textContent = "Envoi sécurisé…";
  try {
    if (!transferRequestId) transferRequestId = crypto.randomUUID();
    const response = await fetch("/api/wallet/transfer", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ recipientId: transferRecipientId, amount, requestId: transferRequestId }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Le transfert n’a pas abouti.");
    transferAmount.value = "";
    transferRecipientId = "";
    document.querySelector("#transferSelectedId").textContent = "Aucun destinataire choisi";
    transferRequestId = "";
    transferRows.innerHTML = "";
    document.querySelector("#transferResults").classList.add("hidden");
    await loadWallet(token);
    showToast(`${data.message} Net reçu : ${formatAmount(data.netPiz)} PIZ.`);
  } catch (error) {
    transferError.textContent = error.message || "Le transfert n’a pas abouti.";
  } finally {
    transferSubmit.disabled = !transferRecipientId;
    transferSubmit.innerHTML = 'Envoyer le transfert <span>→</span>';
  }
});
document.querySelectorAll("[data-piz-mode]").forEach((button) => button.addEventListener("click", () => setPizAuthMode(button.dataset.pizMode)));
setPizAuthMode("register");
connectSubmit.addEventListener("click", async () => {
  connectError.textContent = "";
  connectSubmit.disabled = true;
  connectSubmit.textContent = pizAuthMode === "register" ? "Création du compte…" : "Connexion…";
  const payload = pizAuthMode === "register"
    ? { username: document.querySelector("#pizUsername").value.trim(), email: document.querySelector("#pizEmail").value.trim(), password: document.querySelector("#pizPassword").value }
    : { email: document.querySelector("#pizEmail").value.trim(), password: document.querySelector("#pizPassword").value };
  try {
    const response = await fetch(`/api/wallet/auth/${pizAuthMode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "L’authentification PIZ a échoué.");
    document.querySelector("#connectDialog").close();
    await loadWallet(data.token);
    showToast(pizAuthMode === "register" ? "Compte PIZ créé. Copie ton ID personnel pour tes autres applications." : "Bienvenue dans ton compte PIZ.");
  } catch (error) { connectError.textContent = error.message || "Connexion impossible."; }
  finally { connectSubmit.disabled = false; setPizAuthMode(pizAuthMode); }
});
const savedToken = sessionStorage.getItem(tokenKey);
if (savedToken) loadWallet(savedToken);
else if (marketplaceReturnUrl) {
  setPizAuthMode("login"); openDialog();
  connectError.textContent = "Connecte-toi à ton compte PIZ pour continuer la liaison.";
} else { openDialog(); }

window.addEventListener("message", (event) => {
  if (event.source !== window.parent || event.origin !== window.location.origin) return;
  if (event.data?.type !== "VELOCE_PIZ_SESSION" || typeof event.data.token !== "string") return;
  loadWallet(event.data.token);
});
