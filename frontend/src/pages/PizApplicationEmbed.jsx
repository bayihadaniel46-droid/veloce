import { useState } from "react";
import "./PizApplicationEmbed.css";

const PIZ_APP_URL = (import.meta.env.VITE_PIZ_APP_URL || "https://piz-ledger.onrender.com/").trim();

function PizApplicationEmbed() {
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const reload = () => {
    setLoaded(false);
    setFailed(false);
    setReloadKey((current) => current + 1);
  };

  return <section className="piz-application-embed" aria-label="Application PIZ intégrée" aria-busy={!loaded}>
    {!loaded && !failed && <div className="piz-application-loading" role="status">
      <span className="piz-application-spinner" aria-hidden="true" />
      <strong>Ouverture de l’espace PIZ…</strong>
      <small>Le service peut prendre quelques secondes à se réveiller.</small>
    </div>}
    {failed && <div className="piz-application-error" role="alert">
      <strong>L’espace PIZ ne répond pas pour le moment.</strong>
      <span>Vérifie ta connexion, puis réessaie.</span>
      <button type="button" onClick={reload}>Réessayer</button>
    </div>}
    <iframe
      key={reloadKey}
      className="piz-application-frame"
      src={PIZ_APP_URL}
      title="Application PIZ — portefeuille et opérations"
      loading="eager"
      referrerPolicy="strict-origin-when-cross-origin"
      allow="clipboard-write"
      onLoad={() => { setLoaded(true); setFailed(false); }}
      onError={() => { setLoaded(false); setFailed(true); }}
    />
  </section>;
}

export default PizApplicationEmbed;
