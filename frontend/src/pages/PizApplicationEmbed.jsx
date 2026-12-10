import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/authContext";
import { API_BASE_URL } from "../config";
import "./PizApplicationEmbed.css";

function PizApplicationEmbed() {
  const { token } = useAuth();
  const frameRef = useRef(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [linkRequired, setLinkRequired] = useState(false);
  const [sessionToken, setSessionToken] = useState("");
  const [appUrl, setAppUrl] = useState("");

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    const refreshLinkedSession = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/users/piz-session`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (response.status === 409) {
          setLinkRequired(true);
          setFailed(false);
          setSessionToken("");
          setAppUrl(String(data.appUrl || "").replace(/\/$/, ""));
          return;
        }
        if (!response.ok || !data.token || !data.appUrl) throw new Error(data.message || "La session PIZ liée n’a pas pu être ouverte.");
        setLinkRequired(false);
        setFailed(false);
        setSessionToken(data.token);
        setAppUrl(String(data.appUrl).replace(/\/$/, ""));
      } catch {
        if (active) setFailed(true);
      }
    };
    void refreshLinkedSession();
    const timer = window.setInterval(refreshLinkedSession, 10 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [token]);

  useEffect(() => {
    if (!loaded || !sessionToken || !appUrl) return;
    let origin;
    try { origin = new URL(appUrl).origin; } catch { return; }
    frameRef.current?.contentWindow?.postMessage({ type: "VELOCE_PIZ_SESSION", token: sessionToken }, origin);
  }, [loaded, sessionToken, appUrl, reloadKey]);

  const reload = () => {
    setLoaded(false);
    setFailed(false);
    setReloadKey((current) => current + 1);
  };
  const createWalletUrl = (() => {
    if (!appUrl) return "";
    try {
      const url = new URL(appUrl);
      if (url.protocol !== "https:" || url.origin === window.location.origin) return "";
      url.pathname = "/";
      url.search = "?signup=1";
      url.hash = "";
      return url.toString();
    } catch {
      return "";
    }
  })();

  return <section className="piz-application-embed" aria-label="Application PIZ intégrée" aria-busy={!loaded}>
    {linkRequired ? <div className="piz-application-error" role="status">
      <strong>Relie d’abord ton portefeuille PIZ</strong>
      <span>{createWalletUrl ? "Tu n’as pas encore d’ID PIZ ? Crée ton compte PIZ ; son ID sera généré automatiquement. Ensuite, relie-le une seule fois dans Profil → Compte PIZ avec ton mot de passe PIZ." : "L’adresse de l’application PIZ n’est pas configurée correctement. Le lien de création est temporairement désactivé."}</span>
      {createWalletUrl && <a className="piz-create-wallet-link" href={createWalletUrl} target="_blank" rel="noopener noreferrer">Créer mon compte PIZ</a>}
    </div> : null}
    {!linkRequired && !loaded && !failed && <div className="piz-application-loading" role="status">
      <span className="piz-application-spinner" aria-hidden="true" />
      <strong>Ouverture de ton portefeuille PIZ…</strong>
      <small>La session du compte relié est sécurisée et temporaire.</small>
    </div>}
    {!linkRequired && failed && <div className="piz-application-error" role="alert">
      <strong>L’espace PIZ ne répond pas pour le moment.</strong>
      <span>Vérifie ta connexion, puis réessaie.</span>
      <button type="button" onClick={reload}>Réessayer</button>
    </div>}
    {!linkRequired && appUrl && <iframe
      ref={frameRef}
      key={reloadKey}
      className="piz-application-frame"
      src={`${appUrl}/?embedded=veloce`}
      title="Application PIZ — portefeuille et opérations"
      loading="eager"
      referrerPolicy="origin"
      allow="clipboard-write"
      onLoad={() => { setLoaded(true); setFailed(false); }}
      onError={() => { setLoaded(false); setFailed(true); }}
    />}
  </section>;
}

export default PizApplicationEmbed;
