import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/authContext";
import { getCarrefour, publishAnonymousPost, publishStatus, revealCarrefourAuthor } from "../services/carrefourService";
import { submitContentReport } from "../services/userService";
import { createDebate, getDebates, joinDebate, toggleDebateReaction, updateDebateStatus } from "../services/debateService";
import DebateRoom from "../components/DebateRoom";
import "../carrefour.css";

const debateStickers = ["🎙️", "🌟", "🌿", "🔥", "💬", "🎭", "🦋", "🚀", "🎧", "✨", "🌍", "🪷"];
const localDateTimeValue = (minutesAhead = 15) => {
  const date = new Date(Date.now() + minutesAhead * 60000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

function Carrefour({ onBack }) {
  const { token, user } = useAuth();
  const [statuses, setStatuses] = useState([]);
  const [anonymousPosts, setAnonymousPosts] = useState([]);
  const [statusText, setStatusText] = useState("");
  const [anonymousText, setAnonymousText] = useState("");
  const [allowIdentityReveal, setAllowIdentityReveal] = useState(false);
  const [revealedAuthors, setRevealedAuthors] = useState({});
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reportingId, setReportingId] = useState("");
  const [canRevealIdentity, setCanRevealIdentity] = useState(false);
  const [debates, setDebates] = useState([]);
  const [showDebateForm, setShowDebateForm] = useState(false);
  const [activeDebate, setActiveDebate] = useState(null);
  const [joiningDebateId, setJoiningDebateId] = useState("");
  const [debateTheme, setDebateTheme] = useState("");
  const [debateDescription, setDebateDescription] = useState("");
  const [debateStartsAt, setDebateStartsAt] = useState(localDateTimeValue());
  const [debateDuration, setDebateDuration] = useState("60");
  const [debateFormat, setDebateFormat] = useState("video");
  const [debateTranscription, setDebateTranscription] = useState(false);
  const [debateSticker, setDebateSticker] = useState("🎙️");
  const [debateNotice, setDebateNotice] = useState("");

  const refreshDebates = useCallback(async () => {
    try {
      const result = await getDebates(token);
      setDebates(result.debates || []);
    } catch (requestError) {
      setError(requestError.message || "Impossible de charger les débats.");
    }
  }, [token]);

  const refresh = useCallback(async () => {
    try {
      const data = await getCarrefour(token);
      setStatuses(data.statuses || []);
      setAnonymousPosts(data.anonymousPosts || []);
      setCanRevealIdentity(Boolean(data.canRevealIdentity));
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Impossible de charger le Carrefour.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    void refreshDebates();
    const timer = window.setInterval(() => void refreshDebates(), 20000);
    return () => window.clearInterval(timer);
  }, [refreshDebates]);

  const submitDebate = async (event) => {
    event.preventDefault();
    if (sending || debateTheme.trim().length < 4) return;
    try {
      setSending(true); setError(""); setDebateNotice("");
      const result = await createDebate({ token, payload: {
        theme: debateTheme, description: debateDescription,
        startsAt: new Date(debateStartsAt).toISOString(),
        durationMinutes: Number(debateDuration), format: debateFormat,
        transcriptionEnabled: debateTranscription
      } });
      setDebates((current) => [result.debate, ...current.filter((item) => item.id !== result.debate.id)]);
      setDebateTheme(""); setDebateDescription(""); setDebateStartsAt(localDateTimeValue());
      setDebateDuration("60"); setDebateFormat("video"); setDebateTranscription(false);
      setShowDebateForm(false);
      setDebateNotice("Débat programmé et visible par tous les membres de Veloce.");
    } catch (requestError) { setError(requestError.message); }
    finally { setSending(false); }
  };

  const openDebate = async (debate) => {
    try {
      setJoiningDebateId(debate.id); setError(""); setDebateNotice("");
      const allowTranscription = Boolean(debate.transcriptionEnabled && window.confirm("L’hôte a autorisé les sous-titres partagés. Si tu acceptes, le texte de ta voix pourra être enregistré dans le compte-rendu public du débat. Refuser les sous-titres ne t’empêche pas d’entrer."));
      let currentDebate = debate;
      if (debate.isHost && debate.status === "scheduled" && new Date(debate.startsAt).getTime() - Date.now() <= 15 * 60 * 1000) {
        const started = await updateDebateStatus({ debateId: debate.id, action: "start", token });
        currentDebate = started.debate;
      }
      const joined = await joinDebate({ debateId: debate.id, sticker: debateSticker, allowTranscription, token });
      if (joined.debate.status !== "live") {
        setDebateNotice(`Tu es inscrit au débat « ${debate.theme} ». La salle vidéo ouvrira à l’heure prévue.`);
        await refreshDebates();
        return;
      }
      setActiveDebate({ ...currentDebate, ...joined.debate, host: debate.host, allowTranscription: joined.attendee?.allowTranscription, attendee: joined.attendee });
      await refreshDebates();
    } catch (requestError) { setError(requestError.message); }
    finally { setJoiningDebateId(""); }
  };

  const reactToDebate = async (debate) => {
    try {
      const result = await toggleDebateReaction({ debateId: debate.id, token });
      setDebates((current) => current.map((item) => item.id === debate.id ? { ...item, liked: result.liked, reactionCount: result.reactionCount } : item));
    } catch (requestError) { setError(requestError.message); }
  };

  const endDebate = async (debateId) => {
    try {
      await updateDebateStatus({ debateId, action: "end", token });
      setActiveDebate(null);
      await refreshDebates();
    } catch (requestError) { setError(requestError.message); }
  };

  const submitStatus = async (event) => {
    event.preventDefault();
    if (!statusText.trim() || sending) return;
    try {
      setSending(true); setError(""); setNotice("");
      const status = await publishStatus({ content: statusText, token });
      setStatuses((current) => [status, ...current]);
      setStatusText("");
      setNotice("Statut publié · 1 Piz débité · visible pendant 24 h.");
    } catch (requestError) { setError(requestError.message); }
    finally { setSending(false); }
  };

  const submitAnonymous = async (event) => {
    event.preventDefault();
    if (!anonymousText.trim() || sending) return;
    try {
      setSending(true); setError(""); setNotice("");
      const item = await publishAnonymousPost({ content: anonymousText, allowIdentityReveal, token });
      setAnonymousPosts((current) => [item, ...current]);
      setAnonymousText("");
      setAllowIdentityReveal(false);
      setNotice(item.allowIdentityReveal
        ? "Publication ajoutée. Tu as autorisé la révélation payante de ton identité · 1 Piz débité."
        : "Publication ajoutée en gardant ton identité privée · 1 Piz débité.");
    } catch (requestError) { setError(requestError.message); }
    finally { setSending(false); }
  };

  const reveal = async (item) => {
    if (!window.confirm("Révéler l’identité de l’auteur pour 15 Piz ? La moitié lui sera versée et l’autre moitié ira à l’administration.")) return;
    try {
      setError("");
      const result = await revealCarrefourAuthor({ itemId: item._id, token });
      setRevealedAuthors((current) => ({ ...current, [item._id]: result.author }));
      setAnonymousPosts((current) => current.map((entry) => entry._id === item._id ? { ...entry, identityRevealed: true } : entry));
    } catch (requestError) { setError(requestError.message); }
  };

  const reportItem = async (item) => {
    const category = window.prompt("Motif : harassment, hate, sexual, violence, spam, fraud, privacy ou other", "spam");
    if (!category) return;
    const normalizedCategory = category.trim().toLowerCase();
    if (!["harassment", "hate", "sexual", "violence", "spam", "fraud", "privacy", "other"].includes(normalizedCategory)) {
      setError("Choisis un motif valide dans la liste proposée.");
      return;
    }
    try {
      setReportingId(item._id);
      setError("");
      await submitContentReport({ token, contentType: "carrefour", contentId: item._id, category: normalizedCategory });
      setNotice("Signalement transmis à l’équipe de modération.");
    } catch (requestError) { setError(requestError.message || "Impossible de signaler cette publication."); }
    finally { setReportingId(""); }
  };

  return <section className="carrefour-page">
    <header className="carrefour-hero">
      <button type="button" className="carrefour-back" onClick={onBack}>← Accueil</button>
      <span className="carrefour-kicker">LE CARREFOUR VELOCE</span>
      <h1>Tout se croise ici.</h1>
      <p>Les statuts restent signés. Les messages du Carrefour sont publiés sans nom.</p>
    </header>

    <section className="debate-hub-section" aria-labelledby="debate-hub-title">
      <header className="debate-hub-heading">
        <div><span>RENDEZ-VOUS PUBLICS</span><h2 id="debate-hub-title">Les débats du Carrefour</h2><p>Choisis un thème, fixe l’heure et ouvre la discussion à toute la communauté.</p></div>
        <button type="button" className="debate-create-button" onClick={() => setShowDebateForm((current) => !current)}>{showDebateForm ? "Fermer" : "＋ Programmer un débat"}</button>
      </header>
      <div className="debate-sticker-picker" aria-label="Choisir son avatar de débat"><span>Ton avatar pour les débats</span><div>{debateStickers.map((sticker) => <button key={sticker} type="button" className={debateSticker === sticker ? "selected" : ""} onClick={() => setDebateSticker(sticker)} aria-label={`Choisir l’avatar ${sticker}`}>{sticker}</button>)}</div></div>
      {showDebateForm && <form className="debate-create-form" onSubmit={submitDebate}>
        <label>Thème du débat<input value={debateTheme} onChange={(event) => setDebateTheme(event.target.value)} maxLength={140} minLength={4} required placeholder="Ex. L’avenir du journalisme indépendant" /></label>
        <label>Présentation<textarea value={debateDescription} onChange={(event) => setDebateDescription(event.target.value)} maxLength={1000} rows={2} placeholder="Pourquoi ce débat compte et les points à aborder…" /></label>
        <div className="debate-create-options"><label>Date et heure<input type="datetime-local" value={debateStartsAt} onChange={(event) => setDebateStartsAt(event.target.value)} required /></label>
          <label>Durée<select value={debateDuration} onChange={(event) => setDebateDuration(event.target.value)}><option value="30">30 minutes</option><option value="60">1 heure</option><option value="90">1 h 30</option><option value="120">2 heures</option><option value="180">3 heures</option><option value="240">4 heures</option></select></label>
          <label>Format<select value={debateFormat} onChange={(event) => setDebateFormat(event.target.value)}><option value="video">Audio et vidéo</option><option value="audio">Audio</option></select></label></div>
        <label className="debate-transcript-option"><input type="checkbox" checked={debateTranscription} onChange={(event) => setDebateTranscription(event.target.checked)} /><span><strong>Autoriser les sous-titres partagés</strong><small>Chaque participant choisira ensuite de les activer. La salle n’est pas enregistrée.</small></span></label>
        <div className="debate-create-footer"><span>Le débat sera public pour les membres de Veloce. La salle vidéo sera fournie par Jitsi.</span><button type="submit" disabled={sending || debateTheme.trim().length < 4}>{sending ? "Programmation…" : "Programmer le débat"}</button></div>
      </form>}
      {debateNotice && <p className="carrefour-notice" role="status">{debateNotice}</p>}
      <div className="debate-event-list">
        {debates.map((debate) => <article className={`debate-event-card ${debate.status === "live" ? "is-live" : ""}`} key={debate.id}>
          <div className="debate-event-date"><strong>{new Date(debate.startsAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}</strong><span>{new Date(debate.startsAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span></div>
          <div className="debate-event-main"><div className="debate-event-tags"><span className={debate.status === "live" ? "live" : "scheduled"}>{debate.status === "live" ? "EN DIRECT" : "À VENIR"}</span><span>{debate.format === "video" ? "◉ AUDIO · VIDÉO" : "◖ AUDIO"}</span></div><h3>{debate.theme}</h3><p>{debate.description || "Discussion ouverte à toute la communauté."}</p><div className="debate-event-meta"><span>Animé par @{debate.host?.username || "membre Veloce"}</span><span>{debate.attendeeCount} présent{debate.attendeeCount === 1 ? "" : "s"}</span><span>{debate.durationMinutes} min</span></div></div>
          <div className="debate-event-actions"><button type="button" className={debate.liked ? "debate-like-button liked" : "debate-like-button"} onClick={() => void reactToDebate(debate)} aria-label={debate.liked ? "Retirer le j’aime" : "Aimer ce débat"}>♥ <span>{debate.reactionCount || 0}</span></button><button type="button" className="debate-enter-button" disabled={joiningDebateId === debate.id} onClick={() => void openDebate(debate)}>{joiningDebateId === debate.id ? "Connexion…" : debate.status === "live" ? "Rejoindre" : debate.isHost && new Date(debate.startsAt).getTime() - Date.now() <= 15 * 60 * 1000 ? "Ouvrir le direct" : "M’inscrire"}</button></div>
        </article>)}
        {!debates.length && <div className="debate-empty-state"><span>◉</span><strong>La tribune est ouverte</strong><p>Programme le premier débat ou reviens voir les prochains rendez-vous de la communauté.</p></div>}
      </div>
      <p className="debate-public-note">Tous les membres peuvent rejoindre la salle, prendre la parole, réagir ou poser une question. Les participants apparaissent avec leur avatar ou leur sticker.</p>
    </section>

    <section className="carrefour-status-section">
      <div className="carrefour-section-heading"><div><span>24 HEURES</span><h2>Statuts des utilisateurs</h2></div><small>Publication : 1 Piz</small></div>
      <form className="carrefour-composer carrefour-status-composer" onSubmit={submitStatus}>
        <span className="carrefour-user-avatar">{user?.avatar ? <img src={user.avatar} alt="" /> : user?.username?.charAt(0)?.toUpperCase()}</span>
        <input value={statusText} onChange={(event) => setStatusText(event.target.value)} maxLength={500} placeholder="Partage un statut avec ton nom…" aria-label="Écrire un statut" />
        <button type="submit" disabled={sending || !statusText.trim()}>Publier</button>
      </form>
      <div className="carrefour-status-list">
        {statuses.map((status) => <article className="carrefour-status-card" key={status._id}>
          <span className="carrefour-user-avatar">{status.author?.avatar ? <img src={status.author.avatar} alt="" /> : status.author?.username?.charAt(0)?.toUpperCase()}</span>
          <div><strong>{status.author?.username || "Utilisateur"}</strong><p>{status.content}</p><small>Expire {new Date(status.expiresAt).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</small></div>
        </article>)}
        {!loading && statuses.length === 0 && <p className="carrefour-empty-inline">Les nouveaux statuts apparaîtront ici.</p>}
      </div>
    </section>

    <section className="carrefour-anonymous-section">
      <div className="carrefour-section-heading"><div><span>ANONYME</span><h2>Le centre des informations</h2></div><small>Révéler un auteur : 15 Piz</small></div>
      <form className="carrefour-anonymous-composer" onSubmit={submitAnonymous}>
        <label htmlFor="carrefour-anonymous-text">Dépose une pensée, une question ou une information sans afficher ton nom.</label>
        <textarea id="carrefour-anonymous-text" value={anonymousText} onChange={(event) => setAnonymousText(event.target.value)} maxLength={3000} rows={3} placeholder="Écris ici… personne ne verra ton identité." />
        {canRevealIdentity ? <label className="carrefour-identity-consent">
          <input type="checkbox" checked={allowIdentityReveal} onChange={(event) => setAllowIdentityReveal(event.target.checked)} />
          <span><strong>J’autorise la révélation de mon identité</strong><small>Un lecteur pourra payer 15 Piz pour la voir. Je recevrai 7,5 Piz ; l’autre moitié ira à l’administration. Ce choix facultatif se fait maintenant, au dépôt.</small></span>
        </label> : <p className="carrefour-clan-privacy">En tant que membre d’un clan, ton identité reste protégée : la révélation payante est désactivée.</p>}
        <div><small>La publication coûte 1 Piz. Sans cette autorisation, personne ne peut payer pour révéler ton identité.</small><button type="submit" disabled={sending || !anonymousText.trim()}>{sending ? "Publication…" : "Déposer anonymement"}</button></div>
      </form>
      {notice && <p className="carrefour-notice" role="status">{notice}</p>}
      {error && <p className="carrefour-error" role="alert">{error}</p>}
      <div className="carrefour-anonymous-feed">
        {loading && <p className="carrefour-empty">Chargement du Carrefour…</p>}
        {!loading && anonymousPosts.length === 0 && <div className="carrefour-empty"><span>◈</span><strong>Le Carrefour est encore calme</strong><p>La première contribution apparaîtra ici, sans nom.</p></div>}
        {anonymousPosts.map((item) => {
          const author = revealedAuthors[item._id] || item.revealedAuthor;
          return <article className="carrefour-anonymous-card" key={item._id}>
            <div className="carrefour-anonymous-meta"><span className="carrefour-anonymous-mark">◈</span><strong>Une voix du Carrefour</strong><time>{new Date(item.createdAt).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</time></div>
            <p>{item.content}</p>
            <div className="carrefour-card-footer"><div>{author ? <div className="carrefour-revealed-author">{item.isOwner ? "Ta publication" : "Auteur révélé"} : <strong>@{author.username}</strong></div>
              : item.isOwner ? <span className="carrefour-revealed-author">{item.clanProtected ? "Identité protégée par le clan." : item.allowIdentityReveal ? "Tu as autorisé la révélation payante de ton identité." : "Tu as choisi de garder ton identité privée."}</span>
                : item.clanProtected ? <span className="carrefour-revealed-author">Identité protégée par le clan.</span>
                  : item.allowIdentityReveal ? <button type="button" className="carrefour-reveal-button" onClick={() => reveal(item)}>Révéler l’identité · 15 Piz</button>
                    : <span className="carrefour-revealed-author">L’auteur a choisi de rester anonyme.</span>}</div>
              {!item.isOwner && <button type="button" className="carrefour-report-button" disabled={reportingId === item._id} onClick={() => reportItem(item)}>{reportingId === item._id ? "…" : "⚑ Signaler"}</button>}
            </div>
          </article>;
        })}
      </div>
    </section>
    {activeDebate && <DebateRoom debate={activeDebate} attendee={activeDebate.attendee || { sticker: debateSticker }} user={user} token={token} onClose={() => setActiveDebate(null)} onEnded={() => void endDebate(activeDebate.id)} />}
  </section>;
}

export default Carrefour;
