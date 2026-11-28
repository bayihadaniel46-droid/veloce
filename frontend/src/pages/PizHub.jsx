import { useEffect, useState } from "react";
import Market from "./Market";
import Profile from "./Profile";
import PizApplicationEmbed from "./PizApplicationEmbed";
import "./PizHub.css";

function PizHub({ initialView = "wallet", onBack }) {
  const [section, setSection] = useState(["wallet", "trends", "application"].includes(initialView) ? initialView : "wallet");

  useEffect(() => {
    setSection(["wallet", "trends", "application"].includes(initialView) ? initialView : "wallet");
  }, [initialView]);

  return <section className="piz-hub">
    <div className="piz-hub-tabs" role="tablist" aria-label="Compte PIZ">
      <button type="button" role="tab" aria-controls="piz-hub-panel" aria-selected={section === "wallet"} className={section === "wallet" ? "is-active" : ""} onClick={() => setSection("wallet")}><span aria-hidden="true">◈</span> Portefeuille</button>
      <button type="button" role="tab" aria-controls="piz-hub-panel" aria-selected={section === "trends"} className={section === "trends" ? "is-active" : ""} onClick={() => setSection("trends")}><span aria-hidden="true">⌁</span> Tendances PIZ</button>
      <button type="button" role="tab" aria-controls="piz-hub-panel" aria-selected={section === "application"} className={section === "application" ? "is-active" : ""} onClick={() => setSection("application")}><span aria-hidden="true">↗</span> Application PIZ</button>
    </div>
    <div id="piz-hub-panel" role="tabpanel" className="piz-hub-panel">
    {section === "wallet"
      ? <Profile key="piz-wallet" initialView="finance" onBack={onBack} />
      : section === "trends"
        ? <Market onBack={onBack} />
        : <PizApplicationEmbed />}
    </div>
  </section>;
}

export default PizHub;
