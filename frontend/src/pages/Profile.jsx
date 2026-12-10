import {
  useEffect,
  useRef,
  useState
} from "react";

import {
  useAuth
} from "../context/authContext";
import { API_BASE_URL, API_ORIGIN } from "../config";
import ProfileMediaTable from "../components/ProfileMediaTable";
import HostedEmissions from "../components/HostedEmissions";
import { deletePizReceipt, getPizTransactions } from "../services/userService";
import "./PizWallet.css";
import "../piz-link.css";


// ============================================================
// URL API
// ============================================================

const API_URL = API_BASE_URL;


// ============================================================
// COMPOSANT
// ============================================================

function Profile({ onOpenSettings, initialView = "profile", onBack }) {

  const {
    user,
    token,
    updateUser,
    logout
  } = useAuth();


  // ==========================================================
  // ÉTATS
  // ==========================================================

  const [
    posts,
    setPosts
  ] = useState([]);

  const [stats, setStats] = useState({ followersCount: 0, followingCount: 0 });

  const [
    loading,
    setLoading
  ] = useState(true);

  const [
    error,
    setError
  ] = useState("");

  const [
    editing,
    setEditing
  ] = useState(false);

  const [
    saving,
    setSaving
  ] = useState(false);

  const [
    form,
    setForm
  ] = useState({
    username: "",
    bio: "",
    avatar: ""
  });
  const [saveMessage, setSaveMessage] = useState("");
  const [showFinance, setShowFinance] = useState(initialView === "finance");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [pizAccountId, setPizAccountId] = useState(user?.pizAccountId || "");
  const [pizPassword, setPizPassword] = useState("");
  const [pizLinkLoading, setPizLinkLoading] = useState(false);
  const userId = user?.id || user?._id;

  useEffect(() => {
    setPizAccountId(user?.pizAccountId || "");
  }, [userId]);


  // ==========================================================
  // CHARGER LES INFORMATIONS DU FORMULAIRE
  // ==========================================================

  useEffect(() => {

    if (!user) {
      return;
    }

    setForm({
      username:
        user.username || "",

      bio:
        user.bio || "",

      avatar:
        user.avatar || ""
    });

  }, [user]);


  // ==========================================================
  // CHARGER LES PUBLICATIONS
  // ==========================================================

  const loadPosts =
    async () => {

      if (!userId) {
        return;
      }

      try {

        setLoading(true);
        setError("");

        const response =
          await fetch(
            `${API_URL}/posts/user/${userId}`
          );

        const data =
          await response.json();

        if (!response.ok) {

          throw new Error(
            data.message ||
            "Impossible de charger les publications."
          );
        }

        setPosts(
          Array.isArray(data.posts)
            ? data.posts
            : []
        );

      } catch (err) {

        console.error(
          "Erreur profil :",
          err
        );

        setError(
          err.message
        );

      } finally {

        setLoading(false);
      }
    };


  useEffect(() => {
    loadPosts();
  }, [userId]);

  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/users/stats`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.json().then((data) => ({ response, data })))
      .then(({ response, data }) => { if (response.ok) { setStats(data); if (data.pizAccountId) setPizAccountId(data.pizAccountId); } })
      .catch((err) => console.error("Erreur statistiques profil :", err));
  }, [token]);


  // ==========================================================
  // MODIFIER LE FORMULAIRE
  // ==========================================================

  const handleChange =
    (event) => {

      const {
        name,
        value
      } = event.target;

      setSaveMessage("");

      setForm(
        previous => ({
          ...previous,
          [name]: value
        })
      );
    };

  const handleAvatarUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";

    if (!file.type.startsWith("image/")) {
      setError("Choisis un fichier image valide.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("La photo ne doit pas dépasser 12 Mo.");
      return;
    }

    setError("");
    const reader = new FileReader();
    reader.onerror = () => setError("Impossible de lire cette image.");
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => setError("Impossible d’ouvrir cette image.");
      image.onload = () => {
        const scale = Math.min(1, 320 / image.width, 320 / image.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          setError("Impossible de préparer cette image.");
          return;
        }

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let quality = 0.8;
        let avatar = canvas.toDataURL("image/jpeg", quality);
        while (avatar.length > 180000 && quality > 0.4) {
          quality -= 0.08;
          avatar = canvas.toDataURL("image/jpeg", quality);
        }
        if (avatar.length > 200000) {
          setError("Cette photo reste trop volumineuse après compression.");
          return;
        }
        setForm((current) => ({ ...current, avatar }));
      };
      image.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };


  // ==========================================================
  // SAUVEGARDER LE PROFIL
  // ==========================================================

  const handleSave =
    async (event) => {

      event.preventDefault();

      if (!token) {
        return;
      }

      try {

        setSaving(true);
        setError("");
        setSaveMessage("");

        const updatedProfile = {
          username: form.username.trim(),
          bio: form.bio.trim(),
          avatar: form.avatar.trim()
        };

        if (updatedProfile.avatar) {
          let avatarUrl;
          try {
            avatarUrl = new URL(updatedProfile.avatar, window.location.origin);
          } catch {
            throw new Error("L’adresse de la photo de profil n’est pas valide.");
          }
          if (!["http:", "https:"].includes(avatarUrl.protocol) && !updatedProfile.avatar.startsWith("data:image/")) {
            throw new Error("La photo doit utiliser une adresse HTTP ou HTTPS valide.");
          }
        }

        const response =
          await fetch(
            `${API_URL}/auth/profile`,
            {
              method: "PUT",

              headers: {
                "Content-Type":
                  "application/json",

                Authorization:
                  `Bearer ${token}`
              },

              body:
                JSON.stringify(updatedProfile)
            }
          );

        const data =
          await response.json();

        if (!response.ok) {

          throw new Error(
            data.message ||
            "Impossible de modifier le profil."
          );
        }

        updateUser(data.user);
        setForm({
          username: data.user.username || "",
          bio: data.user.bio || "",
          avatar: data.user.avatar || ""
        });

        setEditing(false);
        setSaveMessage("Profil mis à jour.");
        await loadPosts();

      } catch (err) {

        console.error(
          "Erreur modification profil :",
          err
        );

        setError(
          err.message
        );

      } finally {

        setSaving(false);
      }
    };


  // ==========================================================
  // ANNULER
  // ==========================================================

  const cancelEditing =
    () => {

      setForm({
        username:
          user?.username || "",

        bio:
          user?.bio || "",

        avatar:
          user?.avatar || ""
      });

      setEditing(false);
      setError("");
      setSaveMessage("");
    };


  // ==========================================================
  // PAS CONNECTÉ
  // ==========================================================

  if (!user) {

    return (
      <div className="empty-feed">

        <h2>
          Aucun utilisateur connecté
        </h2>

      </div>
    );
  }

  if (showFinance) {
    const inviteLink = `${window.location.origin}/?ref=${encodeURIComponent(stats.referralCode || "")}&join=1`;
    const copyInvite = async () => {
      try { await navigator.clipboard.writeText(inviteLink); setInviteCopied(true); setTimeout(() => setInviteCopied(false), 2500); }
      catch { setError("La copie automatique a échoué. Sélectionne le lien puis copie-le."); }
    };
    const hours = Math.floor((stats.activeSeconds || 0) / 3600);
    const minutes = Math.floor(((stats.activeSeconds || 0) % 3600) / 60);
    const connectPizAccount = async (event) => {
      event.preventDefault();
      if (!token || pizLinkLoading) return;
      const normalizedId = pizAccountId.trim();
      if (!/^[a-f0-9]{24}$/i.test(normalizedId)) {
        setError("L’ID PIZ doit contenir les 24 caractères affichés dans ton compte PIZ.");
        return;
      }
      setPizLinkLoading(true);
      setError("");
      try {
        const response = await fetch(`${API_URL}/users/piz-link`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ pizUserId: normalizedId, pizPassword }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Impossible de synchroniser le compte PIZ.");
        setPizAccountId(data.pizUserId);
        setPizPassword("");
        setStats((current) => ({ ...current, pizAccountId: data.pizUserId, pizBalance: data.balance }));
        setSaveMessage("Compte PIZ relié. Le solde se synchronise maintenant automatiquement dans Veloce et Marketplace.");
      } catch (err) {
        setError(err.message || "Impossible de synchroniser le compte PIZ.");
      } finally {
        setPizLinkLoading(false);
      }
    };
    const linkedPizId = stats.pizAccountId || "";
    return <section className="piz-page"><div className="piz-page-topline"><button className="piz-back" onClick={() => onBack ? onBack() : setShowFinance(false)}>← {onBack ? "Retour à l’accueil" : "Retour au profil"}</button></div><header className="piz-hero"><span className="piz-eyebrow">COMPTE FINANCES · PORTEFEUILLE CENTRAL</span><h1>Mon compte PIZ</h1><p>Relie ton portefeuille une seule fois. Ensuite, Veloce et Marketplace utilisent le même compte et le même solde.</p><div className="piz-balance-card"><span>Solde PIZ synchronisé</span><strong>{Number(stats.pizBalance || 0).toFixed(4)} <small>PIZ</small></strong><p>Le registre central PIZ est la référence pour tes actifs, transferts et achats.</p><div className="piz-progress"><i style={{ width: `${Math.round(((stats.pizBalance || 0) % 10) * 10)}%` }} /></div><small>{(10 - ((stats.pizBalance || 0) % 10)).toFixed(4)} PIZ jusqu’au prochain palier indicatif</small></div>
        {linkedPizId ? <div className="piz-link-code-panel piz-link-connected"><div className="piz-link-code-heading"><span className="piz-code-lock">✓</span><div><strong>Synchronisation automatique active</strong><small>Ce profil Veloce, l’application PIZ et Marketplace utilisent le même portefeuille.</small></div></div><p className="piz-link-code-hint">ID PIZ lié : <code>{linkedPizId}</code></p></div> : <form className="piz-link-code-panel" onSubmit={connectPizAccount}><div className="piz-link-code-heading"><span className="piz-code-lock">◈</span><div><strong>Liaison initiale du compte PIZ</strong><small>Cette vérification se fait une seule fois avec ton ID et ton mot de passe PIZ.</small></div></div><div className="piz-link-code-value"><input aria-label="ID personnel PIZ" value={pizAccountId} onChange={(event) => setPizAccountId(event.target.value)} placeholder="ID PIZ à 24 caractères" maxLength={24} autoComplete="off" required/><input aria-label="Mot de passe PIZ" type="password" value={pizPassword} onChange={(event) => setPizPassword(event.target.value)} placeholder="Mot de passe PIZ" autoComplete="current-password" required/><button type="submit" disabled={pizLinkLoading}>{pizLinkLoading ? "Vérification…" : "Relier mon compte"}</button></div><p className="piz-link-code-hint">Le mot de passe sert uniquement à vérifier la propriété du compte. Il n’est pas enregistré.</p></form>}
      </header>
      <div className="piz-actions"><article><span>↙</span><div><strong>Dépôt</strong><small>Fonction bientôt disponible</small></div><button disabled title="Cette fonction sera ajoutée ultérieurement">Bientôt</button></article><article><span>↗</span><div><strong>Retrait</strong><small>Fonction bientôt disponible</small></div><button disabled title="Cette fonction sera ajoutée ultérieurement">Bientôt</button></article></div>
      <PizTransactionHistory token={token} />
      <section className="piz-section"><div className="piz-section-title"><div><span>COMMENT LES POINTS ÉVOLUENT</span><h2>Ta participation</h2></div><span className="piz-live">● Mise à jour régulière</span></div><div className="piz-stats-grid"><article><span>⏱</span><strong>{hours} h {minutes} min</strong><small>Temps actif dans Veloce · 0,005 PIZ / heure</small></article><article><span>✍</span><strong>{stats.postsCount || 0}</strong><small>Publications · 0,01 PIZ chacune</small></article><article><span>♡</span><strong>{stats.likesCount || 0} · {stats.commentsCount || 0}</strong><small>J’aime · 0,0002 PIZ · commentaires · 0,002 PIZ</small></article><article><span>✉</span><strong>{stats.messagesCount || 0}</strong><small>Messages envoyés · 0,0002 PIZ chacun</small></article><article><span>♧</span><strong>{stats.clansManagedCount || 0}</strong><small>Clan créé · 1 PIZ gagné, après paiement de 0,80 PIZ</small></article><article><span>＋</span><strong>{stats.referralsCount || 0}</strong><small>Inscription par ton lien · 0,1 PIZ chacun</small></article></div><p className="piz-rules-note">Les points sont calculés selon l’activité et les clans coûtent 0,80 PIZ à créer. Une fois relié, le solde se met à jour sans synchronisation manuelle.</p></section>
      <section className="piz-section piz-invite"><div><span>FAIS GRANDIR VELOCE</span><h2>Invite tes proches</h2><p>Le lien ouvre directement la création d’un nouveau compte. Le nouvel utilisateur choisit son nom, son adresse e-mail et son mot de passe; son compte reste indépendant du tien.</p></div><div className="piz-link-row"><input readOnly value={inviteLink} aria-label="Lien d’invitation personnel" /><button onClick={copyInvite}>{inviteCopied ? "Lien copié ✓" : "Copier le lien"}</button></div><small>Code personnel : {stats.referralCode || "Préparation…"} · récompense à l’inscription : 0,1 PIZ</small></section>
    </section>;
  }


  // ==========================================================
  // INITIALE
  // ==========================================================

  const initial =
    user.username
      ?.charAt(0)
      .toUpperCase() || "?";

  if (editing) {
    return (
      <section className="profile-edit-page">
        <button type="button" className="profile-edit-back" onClick={cancelEditing} disabled={saving}>
          ← Retour au profil
        </button>
        <header className="profile-edit-heading">
          <span>COMPTE PERSONNEL</span>
          <h1>Informations du compte</h1>
          <p>Gère les informations visibles sur ton profil Veloce.</p>
        </header>

        <form className="profile-edit-form" onSubmit={handleSave}>
          <section className="profile-edit-section">
            <h2>Photo de profil</h2>
            <p>Choisis une image carrée ou portrait. Elle sera automatiquement recadrée et compressée.</p>
            <div className="profile-edit-photo-row">
              <div className="profile-edit-photo-preview">
                {form.avatar ? <img src={form.avatar} alt="Aperçu de la photo de profil" /> : <span>{form.username?.charAt(0).toUpperCase() || "?"}</span>}
              </div>
              <div className="profile-edit-photo-actions">
                <label className="profile-edit-upload" htmlFor="profile-avatar-file">Choisir une photo</label>
                <input id="profile-avatar-file" className="profile-edit-file" type="file" accept="image/*" onChange={handleAvatarUpload} />
                {form.avatar && <button type="button" className="profile-clear-avatar" onClick={() => setForm((current) => ({ ...current, avatar: "" }))}>Retirer la photo</button>}
                <small>JPG, PNG, WebP ou GIF · 12 Mo maximum</small>
              </div>
            </div>
          </section>

          <section className="profile-edit-section">
            <h2>Informations du compte</h2>
            <label htmlFor="profile-edit-username">Nom d’utilisateur</label>
            <input id="profile-edit-username" type="text" name="username" value={form.username} onChange={handleChange} minLength={3} maxLength={30} autoComplete="nickname" required />
            <label htmlFor="profile-edit-email">Adresse e-mail</label>
            <input id="profile-edit-email" type="email" value={user.email || ""} readOnly />
            <small>L’adresse e-mail ne peut pas être modifiée depuis cette page.</small>
            <label htmlFor="profile-edit-created">Membre depuis</label>
            <input id="profile-edit-created" type="text" value={user.createdAt ? new Date(user.createdAt).toLocaleDateString("fr-FR", { year: "numeric", month: "long", day: "numeric" }) : "Date indisponible"} readOnly />
            <label htmlFor="profile-edit-bio">Biographie</label>
            <textarea id="profile-edit-bio" name="bio" value={form.bio} onChange={handleChange} maxLength={160} placeholder="Parle un peu de toi…" />
            <small className="profile-edit-character-count">{form.bio.length}/160 caractères</small>
          </section>

          {error && <p className="profile-error" role="alert">{error}</p>}
          {saveMessage && <p className="profile-save-success" role="status">{saveMessage}</p>}
          <div className="profile-edit-page-actions">
            <button type="button" onClick={cancelEditing} disabled={saving}>Annuler</button>
            <button type="submit" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer les modifications"}</button>
          </div>
        </form>
      </section>
    );
  }


  // ==========================================================
  // RENDU
  // ==========================================================

  return (

    <section className="profile-page">

      {/* ====================================================
          COUVERTURE
      ==================================================== */}

      <div className="profile-cover">
      </div>


      {/* ====================================================
          INFORMATIONS PRINCIPALES
      ==================================================== */}

      <div className="profile-main">

        <div className="profile-avatar">

          {user.avatar ? (

            <img
              src={user.avatar}
              alt={user.username}
            />

          ) : (

            <span>
              {initial}
            </span>

          )}

        </div>


        <div className="profile-information">

          <h1>
            {user.username}
          </h1>

          <p className="profile-handle">
            @{user.username}
          </p>

          <p className="profile-email">
            {user.email}
          </p>

          <p className="profile-bio">

            {user.bio
              ? user.bio
              : "Aucune biographie pour le moment."
            }

          </p>

        </div>


        <div className="profile-header-actions">
          <button type="button" className="profile-edit-button" onClick={() => setEditing(true)}>
            Modifier le profil
          </button>
          <button type="button" className="profile-settings-button" onClick={onOpenSettings}>
            ⚙ Paramètres
          </button>
          <button type="button" className="profile-logout-button" onClick={logout}>
            ⇥ Déconnexion
          </button>
        </div>

      </div>


      {/* ====================================================
          STATISTIQUES
      ==================================================== */}

      <div className="profile-stats">

        <div>

          <strong>
            {posts.length}
          </strong>

          <span>
            Publications
          </span>

        </div>


        <div>

          <strong>
            {stats.followersCount}
          </strong>

          <span>
            Abonnés
          </span>

        </div>


        <div>

          <strong>
            {stats.followingCount}
          </strong>

          <span>
            Abonnements
          </span>

        </div>

      </div>


      {/* ====================================================
          ERREUR
      ==================================================== */}

      {error && (

        <div className="profile-error">
          {error}
        </div>

      )}

      {saveMessage && <p className="profile-save-success" role="status">{saveMessage}</p>}


      {/* ====================================================
          MODIFICATION
      ==================================================== */}

      {editing && (

        <div className="profile-edit-card">

          <form
            onSubmit={handleSave}
          >

            <h2>
              Modifier mon profil
            </h2>


            <label>
              Nom d'utilisateur
            </label>

            <input
              type="text"
              name="username"
              value={form.username}
              onChange={handleChange}
              minLength={3}
              maxLength={30}
              autoComplete="nickname"
              required
            />


            <label>
              Biographie
            </label>

            <textarea
              name="bio"
              value={form.bio}
              onChange={handleChange}
              maxLength={160}
              placeholder="Parle un peu de toi..."
            />


            <label>
              URL de l'avatar
            </label>

            <input
              type="text"
              name="avatar"
              value={form.avatar}
              onChange={handleChange}
              inputMode="url"
              maxLength={2048}
              placeholder="https://..."
            />

            {form.avatar && <img className="profile-edit-avatar-preview" src={form.avatar} alt="Aperçu de la photo de profil" />}
            <button type="button" className="profile-clear-avatar" onClick={() => setForm((current) => ({ ...current, avatar: "" }))}>Retirer la photo</button>


            <div className="profile-edit-actions">

              <button
                type="button"
                onClick={cancelEditing}
                disabled={saving}
              >
                Annuler
              </button>

              <button
                type="submit"
                disabled={saving}
              >
                {saving
                  ? "Enregistrement..."
                  : "Enregistrer"
                }
              </button>

            </div>

          </form>

        </div>

      )}


      {/* ====================================================
          PUBLICATIONS
      ==================================================== */}

      <div className="profile-section">

        <div className="profile-section-header">

          <h2>
            Publications
          </h2>

          <span>
            {posts.length}
          </span>

        </div>

        <HostedEmissions userId={userId} token={token} isOwner />
        <ProfileMediaTable posts={posts} username={user?.username || "membre"} followersCount={stats.followersCount || 0} isOwner token={token} />


        {loading ? (

          <div className="profile-loading">
            Chargement des publications...
          </div>

        ) : posts.length === 0 ? (

          <div className="profile-empty-posts">

            <h3>
              Aucune publication
            </h3>

            <p>
              Tes publications apparaîtront ici.
            </p>

          </div>

        ) : (

          <div className="profile-posts">

            {posts.map(
              post => (

                <article
                  className="profile-post-card"
                  key={post._id}
                >

                  <div className="profile-post-header">

                    <div className="profile-post-author">

                      <div className="profile-post-avatar">

                        {post.author?.avatar ? (

                          <img
                            src={
                              post.author.avatar
                            }
                            alt={
                              post.author.username
                            }
                          />

                        ) : (

                          <span>
                            {(
                              post.author?.username ||
                              post.username ||
                              "?"
                            )
                              .charAt(0)
                              .toUpperCase()
                            }
                          </span>

                        )}

                      </div>


                      <div>

                        <strong>
                          {
                            post.author?.username ||
                            post.username
                          }
                        </strong>

                        <small>
                          {new Date(
                            post.createdAt
                          ).toLocaleString(
                            "fr-FR"
                          )}
                        </small>

                      </div>

                    </div>

                  </div>


                  {post.content && (

                    <p className="profile-post-content">
                      {post.content}
                    </p>

                  )}


                  {Array.isArray(
                    post.attachments
                  ) &&
                    post.attachments.length > 0 && (

                      <div className="profile-post-attachments">
                        {post.attachments.map((file) => {
                          const fileUrl = file.url.startsWith("http")
                            ? file.url
                            : `${API_ORIGIN}${file.url}`;
                          const name = file.originalName || "Média";

                          if (file.mimetype?.startsWith("video/")) {
                            return (
                              <figure className="profile-attachment profile-video-attachment" key={file.fileId}>
                                <video
                                  src={fileUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  aria-label={`Vidéo publiée : ${name}`}
                                />
                                <figcaption>▶ {name}</figcaption>
                              </figure>
                            );
                          }

                          if (file.mimetype?.startsWith("image/")) {
                            return (
                              <a className="profile-attachment profile-image-attachment" href={fileUrl} target="_blank" rel="noreferrer" key={file.fileId}>
                                <img src={fileUrl} alt={name} loading="lazy" />
                                <span>{name}</span>
                              </a>
                            );
                          }

                          return (
                            <a className="profile-file" href={fileUrl} target="_blank" rel="noreferrer" key={file.fileId}>
                              <span className="profile-file-icon">↧</span>
                              <span><strong>{name}</strong><small>{file.mimetype || "Fichier joint"}</small></span>
                              <span aria-hidden="true">↗</span>
                            </a>
                          );
                        })}

                      </div>

                    )}


                  <div className="profile-post-stats">

                    <span>
                      ❤️ {post.likes || 0}
                    </span>

                    <span>
                      💬 {post.comments || 0}
                    </span>

                  </div>

                </article>

              )
            )}

          </div>

        )}

      </div>

    </section>
  );
}


function PizTransactionHistory({ token }) {
  const [entries, setEntries] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [openActionsId, setOpenActionsId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const longPressTimer = useRef(null);

  const clearLongPressTimer = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  useEffect(() => () => clearLongPressTimer(), []);

  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    getPizTransactions({ token, page })
      .then((data) => {
        if (!active) return;
        setEntries((current) => page === 1 ? data.entries || [] : [...current, ...(data.entries || [])]);
        setHasMore(Boolean(data.hasMore));
      })
      .catch((requestError) => { if (active) setError(requestError.message || "Impossible de charger l’historique Piz."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, page, historyRevision]);

  const visibleEntries = entries.filter((entry) => filter === "all" || entry.direction === filter);
  const startLongPress = (event, entryId) => {
    if (event.button !== 0 || event.target.closest("button")) return;
    clearLongPressTimer();
    longPressTimer.current = window.setTimeout(() => {
      setOpenActionsId(entryId);
      setConfirmDeleteId("");
      longPressTimer.current = null;
    }, 600);
  };
  const openReceiptActions = (event, entryId) => {
    event.preventDefault();
    clearLongPressTimer();
    setOpenActionsId(entryId);
    setConfirmDeleteId("");
  };
  const deleteReceipt = async (entryId) => {
    if (!token || deletingId) return;
    setDeletingId(entryId);
    setError("");
    setNotice("");
    try {
      await deletePizReceipt({ token, transactionId: entryId });
      setEntries((current) => current.filter((entry) => entry.id !== entryId));
      setPage(1);
      setHistoryRevision((current) => current + 1);
      setOpenActionsId("");
      setConfirmDeleteId("");
      setNotice("Reçu retiré de ton historique personnel.");
    } catch (requestError) {
      setError(requestError.message || "Impossible de supprimer ce reçu.");
    } finally {
      setDeletingId("");
    }
  };
  const typeLabel = (type) => ({
    "opening-grant": "Dotation initiale",
    "piz-purchase": "Achat de Piz",
    "full-keyboard": "Clavier complet",
    "follow": "Abonnement",
    "message": "Action de messagerie",
    "community-guide": "Guide du clan serveur",
    "carrefour-reveal": "Révélation Carrefour",
  }[type] || String(type || "Mouvement").replace(/-/g, " "));

  return <section className="piz-section piz-transaction-history">
    <div className="piz-section-title"><div><span>TRANSPARENCE DU PORTEFEUILLE</span><h2>Historique des mouvements</h2></div><span className="piz-history-count">{entries.length} affiché{entries.length === 1 ? "" : "s"}</span></div>
    <p className="piz-history-intro">Les achats, transferts et dépenses enregistrés apparaissent ici. Maintiens un reçu appuyé pour ouvrir ses actions. Les récompenses d’activité restent visibles dans les compteurs de participation.</p>
    <div className="piz-history-filters" role="group" aria-label="Filtrer les mouvements Piz">
      {[ ["all", "Tout"], ["incoming", "Entrées"], ["outgoing", "Sorties"] ].map(([value, label]) => <button type="button" key={value} className={filter === value ? "active" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
    </div>
    {error && <p className="piz-history-error" role="alert">{error}</p>}
    {notice && <p className="piz-history-notice" role="status">{notice}</p>}
    {loading && entries.length === 0 ? <p className="piz-history-empty">Chargement de tes mouvements…</p> : visibleEntries.length === 0 ? <p className="piz-history-empty">{entries.length ? "Aucun mouvement dans ce filtre." : "Aucun mouvement enregistré pour le moment."}</p> : <div className="piz-history-list">
      {visibleEntries.map((entry) => <article
        className={`piz-history-row${openActionsId === entry.id ? " is-actions-open" : ""}`}
        key={entry.id}
        tabIndex={0}
        aria-label={`${entry.description || typeLabel(entry.type)}. Maintiens appuyé pour les actions du reçu.`}
        onPointerDown={(event) => startLongPress(event, entry.id)}
        onPointerUp={clearLongPressTimer}
        onPointerLeave={clearLongPressTimer}
        onPointerCancel={clearLongPressTimer}
        onContextMenu={(event) => openReceiptActions(event, entry.id)}
        onKeyDown={(event) => {
          if (event.shiftKey && (event.key === "F10" || event.key === "ContextMenu")) openReceiptActions(event, entry.id);
          if (event.key === "Escape" && openActionsId === entry.id) {
            setOpenActionsId("");
            setConfirmDeleteId("");
          }
        }}
      >
        <div className="piz-history-row-main">
          <span className={`piz-history-direction ${entry.direction}`}>{entry.direction === "incoming" ? "↓" : entry.direction === "outgoing" ? "↑" : "·"}</span>
          <div className="piz-history-copy"><strong>{entry.description || typeLabel(entry.type)}</strong><small>{typeLabel(entry.type)}{entry.counterparty ? ` · ${entry.direction === "outgoing" ? "À" : "De"} ${entry.counterparty}` : ""}</small><time>{entry.createdAt ? new Date(entry.createdAt).toLocaleString("fr-FR") : "Date indisponible"}</time>{entry.fee > 0 && <small>Commission : {entry.fee.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} Piz</small>}</div>
          <div className="piz-history-amount"><strong className={entry.direction}>{entry.direction === "incoming" ? "+" : entry.direction === "outgoing" ? "−" : ""}{Number(entry.amount || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</strong><small>Piz · {entry.status === "completed" ? "Confirmé" : "Échoué"}</small></div>
        </div>
        {openActionsId === entry.id && <div className="piz-receipt-actions" onPointerDown={(event) => event.stopPropagation()}>
          {confirmDeleteId === entry.id ? <div className="piz-receipt-confirm" role="group" aria-label="Confirmer la suppression du reçu">
            <p>Retirer ce reçu de ton historique ? Le mouvement reste conservé dans le registre Piz.</p>
            <div><button type="button" className="danger" onClick={() => deleteReceipt(entry.id)} disabled={deletingId === entry.id}>{deletingId === entry.id ? "Suppression…" : "Confirmer"}</button><button type="button" onClick={() => setConfirmDeleteId("")}>Garder le reçu</button></div>
          </div> : <>
            <span>Actions du reçu</span>
            <button type="button" className="danger" onClick={() => setConfirmDeleteId(entry.id)}>Supprimer le reçu</button>
            <button type="button" onClick={() => setOpenActionsId("")}>Fermer</button>
          </>}
        </div>}
      </article>)}
    </div>}
    {hasMore && <button type="button" className="piz-history-more" onClick={() => setPage((current) => current + 1)} disabled={loading}>{loading ? "Chargement…" : "Charger les mouvements suivants"}</button>}
  </section>;
}

export default Profile;
