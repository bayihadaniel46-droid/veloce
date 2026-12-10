import { useEffect, useRef, useState } from "react";
import { recordPostView } from "../services/postService";
import "./ProfileMediaTable.css";

const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || "";

function ProfileMediaRow({ post, username, token, isOwner, onView }) {
  const rowRef = useRef(null);
  const reportedRef = useRef(false);
  const [views, setViews] = useState(Number(post.viewCount || post.views || 0));

  useEffect(() => {
    if (isOwner || !token || !post._id || typeof IntersectionObserver === "undefined" || !rowRef.current) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (reportedRef.current || !entries.some((entry) => entry.isIntersecting)) return;
      reportedRef.current = true;
      void recordPostView({ postId: post._id, token }).then((result) => {
        const count = Number(result.viewCount || 0);
        setViews(count);
        onView?.(post._id, count);
      }).catch(() => { reportedRef.current = false; });
    }, { threshold: 0.3 });
    observer.observe(rowRef.current);
    return () => observer.disconnect();
  }, [isOwner, onView, post._id, token]);

  const video = (post.attachments || []).find((file) => file.mimetype?.startsWith("video/"));
  const image = (post.attachments || []).find((file) => file.mimetype?.startsWith("image/"));
  const media = video || image;
  const mediaUrl = media ? (media.url.startsWith("http") ? media.url : `${API_ORIGIN}${media.url}`) : "";
  const hasVideo = Boolean(video);
  return <tr ref={rowRef}>
    <td><span className={`profile-media-type${hasVideo ? " is-video" : ""}`}>{hasVideo ? "▶ Vidéo" : "▤ Post"}</span></td>
    <td className="profile-media-content">
      {hasVideo && <video src={mediaUrl} controls playsInline preload="metadata" aria-label={`Vidéo de ${username}`} />}
      {!hasVideo && image && <a href={mediaUrl} target="_blank" rel="noreferrer"><img src={mediaUrl} alt="Média de la publication" loading="lazy" /></a>}
      <span>{post.content?.trim() || media?.originalName || "Publication sans texte"}</span>
    </td>
    <td>{post.createdAt ? new Date(post.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
    <td><strong>{views.toLocaleString("fr-FR")}</strong></td>
    <td><span className="profile-media-reactions">♥ {Number(post.likes || 0).toLocaleString("fr-FR")} <i>·</i> 💬 {Number(post.comments || 0).toLocaleString("fr-FR")}</span></td>
  </tr>;
}

function ProfileMediaTable({ posts = [], username = "", followersCount = 0, isOwner = false, isFollowing = false, onFollow, onView, busy = false, token }) {
  return <section className="profile-media-panel">
    <header className="profile-media-heading">
      <div><span>CONTENU DU PROFIL</span><h2>Publications et vidéos</h2><p>@{username} · {Number(followersCount || 0).toLocaleString("fr-FR")} abonnés</p></div>
      {!isOwner && onFollow && <button type="button" onClick={onFollow} disabled={busy} aria-pressed={isFollowing}>{busy ? "…" : isFollowing ? "Abonné(e)" : "S’abonner"}</button>}
    </header>
    {!posts.length ? <p className="profile-media-empty">Aucune publication pour le moment.</p> : <div className="profile-media-table-wrap"><table className="profile-media-table">
      <thead><tr><th>Type</th><th>Publication</th><th>Date</th><th>Vues</th><th>Réactions</th></tr></thead>
      <tbody>{posts.map((post) => <ProfileMediaRow key={post._id} post={post} username={username} token={token} isOwner={isOwner} onView={onView} />)}</tbody>
    </table></div>}
  </section>;
}

export default ProfileMediaTable;
