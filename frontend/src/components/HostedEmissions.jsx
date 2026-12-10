import { useEffect, useState } from "react";
import { getHostedDebates, saveDebateRecording } from "../services/debateService";
import "./ProfileMediaTable.css";

function HostedEmissions({ userId, token, isOwner = false }) {
  const [debates, setDebates] = useState([]);
  const [loading, setLoading] = useState(Boolean(userId && token));
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState("");

  useEffect(() => {
    let active = true;
    if (!userId || !token) { setLoading(false); return undefined; }
    getHostedDebates({ userId, token })
      .then((result) => { if (active) setDebates(result.debates || []); })
      .catch((requestError) => { if (active) setError(requestError.message || "Impossible de charger les émissions."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, token]);

  const saveReplay = async (debateId) => {
    if (!isOwner || savingId) return;
    setSavingId(debateId); setError("");
    try {
      const result = await saveDebateRecording({ debateId, recordingUrl: drafts[debateId] || "", token });
      setDebates((current) => current.map((debate) => debate.id === debateId ? { ...debate, recordingUrl: result.recordingUrl } : debate));
    } catch (requestError) { setError(requestError.message || "Impossible d’ajouter le replay."); }
    finally { setSavingId(""); }
  };

  if (loading || (!debates.length && !error)) return loading ? <p className="profile-media-note">Chargement des émissions…</p> : null;
  return <section className="hosted-emissions-panel">
    <header><div><span>ARCHIVES DES INTERVIEWS</span><h2>Émissions organisées</h2><p>Les diffusions et leurs statistiques restent associées à ce profil.</p></div></header>
    {error && <p className="hosted-emissions-error" role="alert">{error}</p>}
    <div className="hosted-emissions-list">{debates.map((debate) => <article key={debate.id}>
      <div className="hosted-emission-meta"><strong>{debate.theme}</strong><span>{debate.status === "ended" ? "Terminée" : debate.status === "live" ? "En direct" : "À venir"} · {new Date(debate.startsAt).toLocaleDateString("fr-FR")}</span><small>{Number(debate.viewCount || 0).toLocaleString("fr-FR")} vues · ♥ {Number(debate.reactionCount || 0).toLocaleString("fr-FR")} · {Number(debate.questionCount || 0).toLocaleString("fr-FR")} questions</small></div>
      {debate.recordingUrl ? <video src={debate.recordingUrl} controls playsInline preload="metadata" aria-label={`Replay : ${debate.theme}`} /> : isOwner && debate.status === "ended" && <div className="hosted-emission-replay"><label htmlFor={`replay-${debate.id}`}>Lien HTTPS du replay vidéo</label><div><input id={`replay-${debate.id}`} type="url" value={drafts[debate.id] ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [debate.id]: event.target.value }))} placeholder="https://…" /><button type="button" onClick={() => void saveReplay(debate.id)} disabled={savingId === debate.id || !String(drafts[debate.id] || "").trim()}>{savingId === debate.id ? "Enregistrement…" : "Ajouter le replay"}</button></div><small>Le service de direct ne conserve pas automatiquement la vidéo : ajoute ici le lien du fichier enregistré.</small></div>}
    </article>)}</div>
  </section>;
}

export default HostedEmissions;
