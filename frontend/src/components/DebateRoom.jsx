import { useCallback, useEffect, useRef, useState } from "react";
import {
  getDebate,
  saveDebateTranscript,
  sendDebateQuestion,
  updateDebatePresence,
  answerDebateQuestion,
  sendDebateComment,
  requestDebateSpeaker,
  decideDebateSpeaker,
  toggleDebateReaction
} from "../services/debateService";
import "./DebateRoom.css";

const stickerAvatar = (sticker) => {
  const safeSticker = String(sticker || "🎙️").replace(/[<&>]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="a" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#6d75df"/><stop offset="1" stop-color="#40c7a4"/></linearGradient></defs><rect width="128" height="128" rx="64" fill="url(#a)"/><text x="64" y="81" text-anchor="middle" font-size="58">${safeSticker}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

function loadJitsiApi() {
  if (window.JitsiMeetExternalAPI) return Promise.resolve(window.JitsiMeetExternalAPI);
  return new Promise((resolve, reject) => {
    let script = document.querySelector("script[data-veloce-jitsi]");
    if (!script) {
      script = document.createElement("script");
      script.src = "https://meet.jit.si/external_api.js";
      script.async = true;
      script.dataset.veloceJitsi = "true";
      document.head.appendChild(script);
    }
    if (window.JitsiMeetExternalAPI) return resolve(window.JitsiMeetExternalAPI);
    script.addEventListener("load", () => window.JitsiMeetExternalAPI ? resolve(window.JitsiMeetExternalAPI) : reject(new Error("La salle vidéo ne s’est pas chargée.")), { once: true });
    script.addEventListener("error", () => reject(new Error("Le service de salle vidéo est momentanément indisponible.")), { once: true });
  });
}

function DebateRoom({ debate, attendee, user, token, onClose, onEnded }) {
  const meetingNode = useRef(null);
  const apiRef = useRef(null);
  const localParticipantIdRef = useRef("");
  const [roomData, setRoomData] = useState({ participants: [], questions: [], transcripts: [], comments: [], speakerRequests: [], attendee: null });
  const [speakerMap, setSpeakerMap] = useState({});
  const [dominantId, setDominantId] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [commentText, setCommentText] = useState("");
  const [speakerMessage, setSpeakerMessage] = useState("");
  const [showQuestionInbox, setShowQuestionInbox] = useState(false);
  const [roomActionBusy, setRoomActionBusy] = useState(false);
  const [onStage, setOnStage] = useState(false);
  const [roomLiked, setRoomLiked] = useState(Boolean(debate.liked));
  const [roomReactions, setRoomReactions] = useState(Number(debate.reactionCount || 0));
  const [loadingMeeting, setLoadingMeeting] = useState(true);
  const [error, setError] = useState("");
  const [transcriptOn, setTranscriptOn] = useState(false);
  const [transcriptMessage, setTranscriptMessage] = useState("");

  const refresh = useCallback(async () => {
    try {
      const result = await getDebate({ debateId: debate.id, token });
      setRoomData({ participants: result.participants || [], questions: result.questions || [], transcripts: result.transcripts || [], comments: result.comments || [], speakerRequests: result.speakerRequests || [], attendee: result.attendee || null });
      setRoomLiked(Boolean(result.debate?.liked));
      setRoomReactions(Number(result.debate?.reactionCount || 0));
    } catch (requestError) { setError(requestError.message); }
  }, [debate.id, token]);

  const speakerStatus = roomData.attendee?.speakerStatus || attendee.speakerStatus || "none";
  const canSpeak = Boolean(debate.isHost || speakerStatus === "approved");

  useEffect(() => {
    void refresh();
    const poll = window.setInterval(() => void refresh(), 8000);
    const heartbeat = window.setInterval(() => {
      void updateDebatePresence({ debateId: debate.id, sticker: attendee.sticker, token }).catch(() => {});
    }, 30000);
    return () => { window.clearInterval(poll); window.clearInterval(heartbeat); };
  }, [attendee.sticker, debate.id, refresh, token]);

  useEffect(() => {
    let mounted = true;
    let api;
    loadJitsiApi().then((JitsiMeetExternalAPI) => {
      if (!mounted || !meetingNode.current) return;
      const options = {
        roomName: debate.roomName,
        parentNode: meetingNode.current,
        width: "100%",
        height: "100%",
        lang: "fr",
        userInfo: {
          displayName: user?.username || "Membre Veloce",
          avatarURL: user?.avatar || stickerAvatar(attendee.sticker)
        },
        configOverwrite: {
          prejoinPageEnabled: false,
          disableDeepLinking: true,
          enableWelcomePage: false,
          startWithAudioMuted: !debate.isHost,
          startWithVideoMuted: debate.format === "audio" || !debate.isHost,
          startAudioOnly: debate.format === "audio",
          disableModeratorIndicator: true,
          subject: debate.theme,
          toolbarButtons: canSpeak
            ? debate.format === "audio"
              ? ["microphone", "hangup", "chat", "raisehand", "tileview"]
              : ["microphone", "camera", "hangup", "chat", "raisehand", "tileview", "fullscreen"]
            : ["hangup", "chat", "raisehand", "tileview"]
        },
        interfaceConfigOverwrite: { TILE_VIEW_MAX_COLUMNS: 4 },
        onload: () => setLoadingMeeting(false)
      };
      api = new JitsiMeetExternalAPI("meet.jit.si", options);
      apiRef.current = api;
      api.addListener("videoConferenceJoined", (event) => {
        setLoadingMeeting(false);
        localParticipantIdRef.current = event.id || "";
        setSpeakerMap((current) => ({ ...current, [event.id]: event.displayName || user?.username || "Toi" }));
      });
      api.addListener("participantJoined", (event) => {
        setSpeakerMap((current) => ({ ...current, [event.id]: event.displayName || "Participant" }));
      });
      api.addListener("participantLeft", (event) => {
        setSpeakerMap((current) => { const next = { ...current }; delete next[event.id]; return next; });
      });
      api.addListener("dominantSpeakerChanged", (event) => setDominantId(event.id || ""));
      api.addListener("transcribingStatusChanged", (event) => setTranscriptOn(Boolean(event.on)));
      api.addListener("transcriptionChunkReceived", (event) => {
        if (!debate.allowTranscription || !localParticipantIdRef.current || event.participant?.id !== localParticipantIdRef.current) return;
        const content = String(event.final || event.stable || "").trim();
        const messageId = String(event.messageID || "");
        if (!content || !messageId || !debate.transcriptionEnabled) return;
        setTranscriptMessage("Tes sous-titres consentis sont partagés avec les spectateurs.");
        void saveDebateTranscript({
          debateId: debate.id,
          transcript: { messageId, content: content.slice(0, 1200), speakerName: event.participant?.name, language: event.language },
          token
        }).then((result) => {
          if (result.transcript) setRoomData((current) => ({ ...current, transcripts: [...current.transcripts.slice(-99), result.transcript] }));
        }).catch((requestError) => setTranscriptMessage(requestError.message));
      });
    }).catch((loadError) => {
      if (mounted) { setError(loadError.message); setLoadingMeeting(false); }
    });
    return () => {
      mounted = false;
      if (api) api.dispose();
      apiRef.current = null;
    };
  }, [attendee.sticker, canSpeak, debate.allowTranscription, debate.format, debate.id, debate.isHost, debate.roomName, debate.theme, debate.transcriptionEnabled, token, user?.avatar, user?.username]);

  const toggleSubtitles = () => {
    if (!debate.transcriptionEnabled) {
      setTranscriptMessage("La personne qui a créé ce débat n’a pas activé les sous-titres partagés.");
      return;
    }
    if (!apiRef.current) return;
    apiRef.current.executeCommand("toggleSubtitles");
    setTranscriptMessage(transcriptOn ? "Sous-titres désactivés." : "Sous-titres activés si le service vidéo les prend en charge.");
  };

  const submitQuestion = async (event) => {
    event.preventDefault();
    if (questionText.trim().length < 4) return;
    try {
      const result = await sendDebateQuestion({ debateId: debate.id, content: questionText, token });
      setRoomData((current) => ({ ...current, questions: [...current.questions, result.question] }));
      setQuestionText("");
      setError("");
    } catch (requestError) { setError(requestError.message); }
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const content = commentText.trim();
    if (!content || roomActionBusy) return;
    setRoomActionBusy(true);
    try {
      const result = await sendDebateComment({ debateId: debate.id, content, token });
      setRoomData((current) => ({ ...current, comments: [...current.comments, result.comment].slice(-80) }));
      setCommentText("");
      setError("");
    } catch (requestError) { setError(requestError.message); }
    finally { setRoomActionBusy(false); }
  };

  const submitSpeakerRequest = async (event) => {
    event.preventDefault();
    if (roomActionBusy || speakerMessage.trim().length < 5) return;
    setRoomActionBusy(true);
    try {
      await requestDebateSpeaker({ debateId: debate.id, message: speakerMessage, token });
      setRoomData((current) => ({ ...current, attendee: { ...(current.attendee || {}), speakerStatus: "pending", speakerMessage } }));
      setSpeakerMessage("");
      setError("");
    } catch (requestError) { setError(requestError.message); }
    finally { setRoomActionBusy(false); }
  };

  const handleSpeakerDecision = async (attendeeId, action) => {
    if (roomActionBusy) return;
    setRoomActionBusy(true);
    try {
      await decideDebateSpeaker({ debateId: debate.id, attendeeId, action, token });
      await refresh();
      setError("");
    } catch (requestError) { setError(requestError.message); }
    finally { setRoomActionBusy(false); }
  };

  const handleAnswerQuestion = async (questionId) => {
    try {
      const result = await answerDebateQuestion({ debateId: debate.id, questionId, token });
      setRoomData((current) => ({ ...current, questions: current.questions.map((question) => question.id === questionId ? { ...question, answered: result.question.answered } : question) }));
    } catch (requestError) { setError(requestError.message); }
  };

  const handleRoomReaction = async () => {
    try {
      const result = await toggleDebateReaction({ debateId: debate.id, token });
      setRoomLiked(Boolean(result.liked));
      setRoomReactions(Number(result.reactionCount || 0));
    } catch (requestError) { setError(requestError.message); }
  };

  const enterStage = () => {
    if (!canSpeak || !apiRef.current) return;
    apiRef.current.executeCommand("toggleAudio");
    if (debate.format === "video") apiRef.current.executeCommand("toggleVideo");
    setOnStage(true);
  };

  const closeRoom = () => {
    apiRef.current?.executeCommand("hangup");
    void updateDebatePresence({ debateId: debate.id, sticker: attendee.sticker, left: true, token });
    onClose();
  };

  const dominantName = speakerMap[dominantId];
  const visibleParticipants = roomData.participants.slice(0, 24);
  const handleEndDebate = async () => {
    if (!debate.isHost || !onEnded) return;
    if (!window.confirm("Mettre fin au débat pour tous les participants ?")) return;
    apiRef.current?.executeCommand("hangup");
    await updateDebatePresence({ debateId: debate.id, sticker: attendee.sticker, left: true, token });
    await onEnded();
  };

  return <div className="debate-room-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeRoom(); }}>
    <section className="debate-room-dialog" role="dialog" aria-modal="true" aria-label={`Débat : ${debate.theme}`}>
      <header className="debate-room-header">
          <div><span className="debate-live-pill"><i /> EN DIRECT</span><h2>{debate.theme}</h2><small>Animé par @{debate.host?.username || "membre Veloce"} · {debate.viewCount || 0} vues</small></div>
        <button type="button" className="debate-room-close" onClick={closeRoom} aria-label="Fermer le débat">×</button>
      </header>
      <div className="debate-room-grid">
        <main className="debate-stage-column">
          <div className="debate-meeting-shell">
            <div className="debate-meeting-frame" ref={meetingNode} />
            {loadingMeeting && <div className="debate-meeting-loading"><span className="debate-spinner" /><strong>Préparation de la salle…</strong><small>Autorise le microphone ou la caméra dans le navigateur pour prendre la parole.</small></div>}
            {error && !loadingMeeting && <div className="debate-meeting-error"><span>⚠</span><p>{error}</p><button type="button" onClick={() => window.open(`https://meet.jit.si/${encodeURIComponent(debate.roomName)}`, "_blank", "noopener,noreferrer")}>Ouvrir la salle séparément</button></div>}
          </div>
          <div className="debate-stage-toolbar">
            <div><strong>Sur scène</strong><small>{roomData.participants.length} participant{roomData.participants.length > 1 ? "s" : ""} · vidéo en direct</small></div>
            <button type="button" className={`debate-room-like${roomLiked ? " is-liked" : ""}`} onClick={() => void handleRoomReaction()} aria-pressed={roomLiked}>♥ {roomReactions}</button>
            {debate.transcriptionEnabled && <button type="button" className={transcriptOn ? "is-active" : ""} onClick={toggleSubtitles}>{transcriptOn ? "CC Sous-titres actifs" : "CC Afficher les sous-titres"}</button>}
          </div>
          {transcriptMessage && <p className="debate-transcript-hint" role="status">{transcriptMessage}</p>}
          <div className="debate-avatars" aria-label="Participants présents">
            {visibleParticipants.map((participant) => {
              const isTalking = dominantName && dominantName.toLocaleLowerCase() === participant.username.toLocaleLowerCase();
              return <div className={`debate-avatar-chip ${isTalking ? "is-speaking" : ""}`} key={participant.id} title={isTalking ? `${participant.username} prend la parole` : participant.username}>
                <span className="debate-avatar-face">{participant.avatar ? <img src={participant.avatar} alt="" /> : participant.sticker}</span>
                <span className="debate-avatar-name">{participant.username}{participant.isHost ? " · hôte" : ""}</span>
                {isTalking && <b className="debate-speaking-dot" aria-label="Parle">●</b>}
              </div>;
            })}
            {roomData.participants.length > visibleParticipants.length && <span className="debate-avatar-overflow">+{roomData.participants.length - visibleParticipants.length}</span>}
            {!visibleParticipants.length && <span className="debate-avatar-empty">Les participants apparaîtront ici.</span>}
          </div>
          <p className="debate-media-disclosure">Le direct vidéo s’affiche dans cette fenêtre. L’hôte peut ajouter un lien de replay après l’émission.</p>
        </main>
        <aside className="debate-audience-column">
          <section className="debate-audience-section">
            <header><div><span>ÉCHANGE PUBLIC</span><h3>Questions à l’antenne</h3></div>{debate.isHost ? <button type="button" className="debate-mailbox-button" onClick={() => setShowQuestionInbox((open) => !open)} aria-expanded={showQuestionInbox} aria-label="Ouvrir la boîte aux lettres des questions">✉ <b>{roomData.questions.filter((question) => !question.answered).length}</b></button> : <span className="debate-count-chip">{roomData.questions.length}</span>}</header>
            {debate.isHost && showQuestionInbox && <div className="debate-host-inbox"><strong>Boîte aux lettres</strong><span>Les questions du public sont visibles uniquement dans l’espace de gestion de l’hôte.</span></div>}
            <div className="debate-question-list">
              {debate.isHost && !showQuestionInbox ? <p className="debate-question-empty">Ouvre la boîte aux lettres pour consulter les questions reçues.</p> : roomData.questions.map((question) => <article className="debate-question-card" key={question.id}>
                <div className="debate-question-author"><span>{question.avatar ? <img src={question.avatar} alt="" /> : question.author.slice(0, 1).toUpperCase()}</span><strong>@{question.author}</strong><time>{new Date(question.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</time></div>
                <p>{question.content}</p>{question.answered && <small>Question traitée</small>}{debate.isHost && <button type="button" className="debate-answer-button" onClick={() => void handleAnswerQuestion(question.id)}>{question.answered ? "Rouvrir" : "Marquer traitée"}</button>}
              </article>)}
              {!roomData.questions.length && (!debate.isHost || showQuestionInbox) && <p className="debate-question-empty">Pose ta première question aux intervenants.</p>}
            </div>
            <form className="debate-question-form" onSubmit={submitQuestion}>
              <textarea value={questionText} onChange={(event) => setQuestionText(event.target.value)} maxLength={500} rows={2} placeholder="Écris ta question…" aria-label="Écrire une question" />
              <button type="submit" disabled={questionText.trim().length < 4}>Envoyer</button>
            </form>
          </section>
          {!debate.isHost && <section className="debate-speaker-request">
            <header><div><span>PARTICIPATION</span><h3>{speakerStatus === "approved" ? "Tu peux intervenir" : speakerStatus === "pending" ? "Demande envoyée" : "Proposer une intervention"}</h3></div><span>{speakerStatus === "approved" ? "✓" : speakerStatus === "pending" ? "…" : "↗"}</span></header>
            {speakerStatus === "pending" ? <p>Ta demande est en attente de validation par l’hôte.</p> : speakerStatus === "rejected" ? <p>L’hôte n’a pas retenu cette demande. Tu peux en envoyer une nouvelle.</p> : speakerStatus === "approved" ? <><p>L’hôte t’a autorisé à intervenir dans la réunion.</p><button type="button" className="debate-enter-stage" onClick={enterStage} disabled={onStage}>{onStage ? "Intervention en cours" : "Rejoindre la scène"}</button></> : <form className="debate-question-form" onSubmit={submitSpeakerRequest}><textarea value={speakerMessage} onChange={(event) => setSpeakerMessage(event.target.value)} maxLength={500} rows={2} placeholder="Présente brièvement ton idée…" aria-label="Proposer une intervention" /><button type="submit" disabled={roomActionBusy || speakerMessage.trim().length < 5}>Demander</button></form>}
          </section>}
          {debate.isHost && roomData.speakerRequests.length > 0 && <section className="debate-speaker-request"><header><div><span>DEMANDES VALIDÉES PAR L’HÔTE</span><h3>Inviter à la scène</h3></div><span>{roomData.speakerRequests.length}</span></header><div className="debate-speaker-list">{roomData.speakerRequests.map((request) => <article key={request.id}><strong>@{request.username}</strong><p>{request.speakerMessage}</p><div><button type="button" onClick={() => void handleSpeakerDecision(request.id, "approve")} disabled={roomActionBusy}>Accepter</button><button type="button" onClick={() => void handleSpeakerDecision(request.id, "reject")} disabled={roomActionBusy}>Refuser</button></div></article>)}</div></section>}
          <section className="debate-comments-section">
            <header><div><span>DISCUSSION</span><h3>Commentaires</h3></div><span>{roomData.comments.length}</span></header>
            <div className="debate-comment-list">{roomData.comments.map((comment) => <article key={comment.id}><strong>@{comment.author}</strong><p>{comment.content}</p></article>)}{!roomData.comments.length && <p className="debate-question-empty">Lance la conversation autour de cette interview.</p>}</div>
            <form className="debate-question-form" onSubmit={submitComment}><textarea value={commentText} onChange={(event) => setCommentText(event.target.value)} maxLength={1000} rows={2} placeholder="Commenter l’interview…" aria-label="Commenter l’interview" /><button type="submit" disabled={roomActionBusy || !commentText.trim()}>Envoyer</button></form>
          </section>
          {debate.transcriptionEnabled && <section className="debate-transcript-section">
            <header><div><span>FACULTATIF</span><h3>Texte du débat</h3></div><span>CC</span></header>
            <div className="debate-transcript-list">
              {roomData.transcripts.map((line) => <p key={line.id}><strong>{line.speaker}</strong> {line.content}</p>)}
              {!roomData.transcripts.length && <p className="debate-question-empty">Les sous-titres partagés apparaîtront ici si le direct les prend en charge.</p>}
            </div>
          </section>}
        </aside>
      </div>
      <footer className="debate-room-footer"><span>Respecte les règles de la communauté. La vidéo est diffusée en direct par Jitsi.</span><div>{debate.isHost && <button type="button" className="debate-room-end" onClick={() => void handleEndDebate()}>Terminer le débat</button>}<button type="button" onClick={closeRoom}>Quitter la salle</button></div></footer>
    </section>
  </div>;
}

export default DebateRoom;
