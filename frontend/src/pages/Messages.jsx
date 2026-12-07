import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import "./MessagesClanHub.css";

import { useAuth } from "../context/authContext";
import {
  submitContentReport,
  getBlockedUsers,
  blockUser,
  unblockUser,
  reportUserProfile,
  warnUser,
  getTemporaryAccessInvitations,
  createTemporaryAccessInvitation,
  respondToTemporaryAccessInvitation
} from "../services/userService";

import {
  getConversations,
  getMessages,
  sendMessage,
  deleteMessage as deleteMessageRequest,
  getClans,
  createClan,
  getClanMessages,
  openClanEnvelope,
  revealClanSender,
  sendClanEnvelope,
  addClanMembers, getClanVotes, createClanVote, castClanVote,
  discoverClans, requestToJoinClan, updateClanSettings, assignClanRole,
  getClanMembershipRequests, reviewClanMembershipRequest, rateClan,
  getClanKnowledge, createClanKnowledge, purchaseClanKnowledge,
  getClanAssistantKnowledge, publishClanAssistantKnowledge,
  contributeToClan, distributeClanRevenue,
  getIncomingCalls, startAudioCall, startVideoCall, getAudioCall,
  updateAudioCall, sendAudioCallEvent
} from "../services/messageService";
import { API_BASE_URL } from "../config";
import { playUiSound } from "../services/soundService";
import CommunityRoom from "../components/CommunityRoom";
import "./Messages.css";
import "./MessagesGroups.css";
import "./Messages.css";

const coreEmojiLibrary = [
  { words: ["amour", "aimer", "je t'aime", "jtm"], emoji: "❤️", label: "Amour" },
  { words: ["bonjour", "salut", "coucou"], emoji: "👋", label: "Salutations" },
  { words: ["merci", "remerciement"], emoji: "🙏", label: "Merci" },
  { words: ["rire", "drôle", "mdr", "haha"], emoji: "😂", label: "Rire" },
  { words: ["triste", "pleurer", "chagrin"], emoji: "😢", label: "Tristesse" },
  { words: ["joie", "heureux", "heureuse", "content"], emoji: "😊", label: "Joie" },
  { words: ["oui", "d'accord", "ok"], emoji: "✅", label: "Oui" },
  { words: ["non", "refus"], emoji: "🙅", label: "Non" },
  { words: ["feu", "bravo", "incroyable"], emoji: "🔥", label: "Super" },
  { words: ["musique", "chanter"], emoji: "🎵", label: "Musique" },
  { words: ["maison", "chez moi"], emoji: "🏠", label: "Maison" },
  { words: ["manger", "repas", "faim"], emoji: "🍽️", label: "Repas" },
  { words: ["dormir", "bonne nuit", "fatigué"], emoji: "😴", label: "Sommeil" },
  { words: ["cœur", "coeur"], emoji: "💖", label: "Cœur" },
  { words: ["anniversaire", "fête"], emoji: "🎉", label: "Fête" },
  { words: ["argent", "rune", "payer"], emoji: "💰", label: "Argent" },
  { words: ["danger", "attention"], emoji: "⚠️", label: "Attention" },
  { words: ["force", "courage"], emoji: "💪", label: "Force" },
  { words: ["soleil", "beau temps"], emoji: "☀️", label: "Soleil" },
  { words: ["pluie", "pleuvoir"], emoji: "🌧️", label: "Pluie" },
];
const makeEmojiEntries = (category, entries) => entries.map(([emoji, label, ...words]) => ({ emoji, label, category, words }));
const EMOJI_LIBRARY = [
  ...coreEmojiLibrary.map((entry) => ({ ...entry, category: "Essentiels" })),
  ...makeEmojiEntries("Émotions", [
    ["🤣", "Fou rire", "éclater de rire", "hilarant", "mort de rire"], ["😆", "Grand sourire", "super content", "ravi"], ["🥹", "Ému", "touché", "émotion", "reconnaissant"], ["🥺", "S’il te plaît", "pitié", "suppliant"], ["😔", "Déçu", "déception", "mélancolie"], ["😤", "Frustré", "agacé", "énervé"], ["😱", "Choqué", "surpris", "effrayé"], ["🤯", "Impressionné", "incroyable", "époustouflé"], ["🤩", "Émerveillé", "fan", "admiratif"], ["😇", "Innocent", "ange", "sage"], ["🤭", "Oups", "gêné", "rire discret"], ["🫣", "Timide", "caché", "je regarde"], ["😏", "Malicieux", "taquin", "clin d’œil"], ["😴", "Somnolent", "sieste", "je dors"], ["🥱", "Bâillement", "fatigue", "épuisé"], ["🤒", "Malade", "fièvre", "pas en forme"], ["🤧", "Rhume", "éternuer", "allergie"], ["🤮", "Dégoûté", "beurk", "écœuré"], ["🤫", "Secret", "silence", "chut"], ["🤐", "Bouche cousue", "je ne dis rien", "motus"], ["😬", "Mal à l’aise", "gênant", "oops"], ["🙃", "Ironie", "à l’envers", "second degré"], ["😵‍💫", "Étourdi", "perdu", "confus"], ["🥳", "Célébrer", "félicitations", "on fête"], ["🤗", "Câlin", "tendresse", "je t’embrasse"], ["🫶", "Avec amour", "main cœur", "je t’aime fort"], ["💌", "Lettre d’amour", "message tendre", "mot doux"], ["💋", "Bisou", "baiser", "bisous"], ["💞", "Amour partagé", "couple", "cœurs"], ["🫂", "Réconfort", "câlin", "je suis là"],
  ]),
  ...makeEmojiEntries("Personnes", [
    ["👋", "Salut", "au revoir", "coucou", "hello"], ["🫡", "Bien reçu", "respect", "à vos ordres"], ["🙋", "Moi", "j’ai une question", "présent"], ["🙌", "Hourra", "victoire", "youpi"], ["👏", "Applaudir", "bravo", "bien joué"], ["🤝", "Accord", "poignée de main", "marché conclu"], ["🫰", "Petit cœur", "love", "mini cœur"], ["🤞", "Bonne chance", "je croise les doigts", "espoir"], ["🤟", "Je t’aime", "rock", "amour"], ["✌️", "Paix", "victoire", "peace"], ["🤘", "Rock", "concert", "metal"], ["👌", "Parfait", "ça marche", "ok"], ["🤌", "Mais oui", "italien", "expressif"], ["🫵", "Toi", "c’est toi", "toi-même"], ["👉", "À droite", "par ici", "regarde"], ["👈", "À gauche", "de ce côté", "ici"], ["☝️", "Un instant", "important", "une chose"], ["👇", "En bas", "ci-dessous", "descends"], ["💁", "À ton service", "voilà", "je t’explique"], ["🙇", "Pardon", "excuses", "respect"], ["🧑‍🎓", "Étudiant", "études", "diplôme"], ["🧑‍🍳", "Cuisinier", "chef", "cuisine"], ["🧑‍💻", "Informatique", "ordinateur", "développeur"], ["🧑‍🚀", "Astronaute", "espace", "exploration"], ["🧑‍⚕️", "Médecin", "soin", "santé"], ["👮", "Police", "sécurité", "agent"], ["🕵️", "Enquête", "détective", "mystère"], ["🧙", "Magie", "sorcier", "fantaisie"], ["👑", "Roi", "reine", "couronne"], ["🧚", "Fée", "magique", "féerie"],
  ]),
  ...makeEmojiEntries("Animaux & nature", [
    ["🐶", "Chien", "chien", "chiot", "toutou"], ["🐱", "Chat", "chat", "chaton", "minou"], ["🐭", "Souris", "petit rongeur"], ["🐰", "Lapin", "lapin", "Pâques"], ["🦊", "Renard", "rusé", "forêt"], ["🐻", "Ours", "ours", "nounours"], ["🐼", "Panda", "bambou", "mignon"], ["🐨", "Koala", "Australie", "eucalyptus"], ["🐯", "Tigre", "félin", "sauvage"], ["🦁", "Lion", "courage", "roi de la jungle"], ["🐸", "Grenouille", "mare", "kermit"], ["🐵", "Singe", "rigolo", "banane"], ["🐧", "Pingouin", "froid", "glace"], ["🦉", "Hibou", "nuit", "sagesse"], ["🦄", "Licorne", "rêve", "fantastique"], ["🐝", "Abeille", "miel", "travail"], ["🦋", "Papillon", "beauté", "changement"], ["🐢", "Tortue", "lentement", "patience"], ["🐬", "Dauphin", "océan", "intelligent"], ["🦈", "Requin", "mer", "prédateur"], ["🐙", "Poulpe", "pieuvre", "mer"], ["🦜", "Perroquet", "oiseau", "parler"], ["🌸", "Fleur", "fleur", "printemps", "beauté"], ["🌹", "Rose", "rose", "romantique", "amour"], ["🌻", "Tournesol", "soleil", "été"], ["🌴", "Palmier", "vacances", "tropiques"], ["🍀", "Chance", "trèfle", "bonne chance"], ["🌈", "Arc-en-ciel", "espoir", "couleurs"], ["🌊", "Vague", "mer", "océan"], ["🌙", "Lune", "nuit", "bonne nuit"], ["⭐", "Étoile", "étoile", "briller", "rêve"], ["⚡", "Éclair", "énergie", "rapide"], ["❄️", "Neige", "hiver", "froid"], ["🔥", "Flamme", "chaud", "passion"], ["🌍", "Terre", "monde", "planète"],
  ]),
  ...makeEmojiEntries("Repas & boissons", [
    ["🍎", "Pomme", "pomme", "fruit", "santé"], ["🍓", "Fraise", "fraise", "fruit rouge"], ["🍉", "Pastèque", "été", "fruit"], ["🍌", "Banane", "banane", "fruit"], ["🥑", "Avocat", "avocat", "repas"], ["🥕", "Carotte", "légume", "lapin"], ["🌽", "Maïs", "champ", "épi"], ["🍞", "Pain", "pain", "boulangerie"], ["🥐", "Croissant", "petit déjeuner", "viennoiserie"], ["🧀", "Fromage", "fromage", "souris"], ["🍕", "Pizza", "pizza", "soirée"], ["🍔", "Burger", "hamburger", "fast food"], ["🍟", "Frites", "frites", "croustillant"], ["🍗", "Poulet", "poulet", "repas"], ["🍣", "Sushi", "japonais", "sushi"], ["🍜", "Nouilles", "ramen", "soupe"], ["🍰", "Gâteau", "gâteau", "dessert", "anniversaire"], ["🍫", "Chocolat", "chocolat", "gourmand"], ["🍦", "Glace", "glace", "frais"], ["☕", "Café", "café", "pause"], ["🫖", "Thé", "thé", "boisson chaude"], ["🥤", "Boisson", "jus", "soda"], ["🧃", "Jus", "fruit", "boire"], ["🍷", "Vin", "soirée", "toast"], ["🍻", "Santé", "bière", "trinquer"], ["🥂", "Toast", "champagne", "célébrer"], ["🍽️", "À table", "manger", "dîner"], ["🥡", "À emporter", "livraison", "repas"],
  ]),
  ...makeEmojiEntries("Voyages & lieux", [
    ["🚗", "Voiture", "voiture", "route", "conduire"], ["🚕", "Taxi", "taxi", "chauffeur"], ["🚌", "Bus", "bus", "transport"], ["🚲", "Vélo", "vélo", "sport"], ["🏍️", "Moto", "moto", "rapide"], ["🚆", "Train", "train", "voyage"], ["✈️", "Avion", "avion", "décollage", "vacances"], ["🚀", "Décollage", "fusée", "vite", "espace"], ["⛵", "Voilier", "bateau", "mer"], ["🛳️", "Croisière", "navire", "voyage"], ["🏖️", "Plage", "vacances", "sable", "mer"], ["🏝️", "Île", "île", "paradis"], ["🏔️", "Montagne", "montagne", "randonnée"], ["⛺", "Camping", "camping", "nature"], ["🏕️", "Camp", "feu de camp", "bivouac"], ["🏠", "Maison", "maison", "chez moi", "foyer"], ["🏢", "Bureau", "travail", "entreprise"], ["🏫", "École", "école", "classe"], ["🏥", "Hôpital", "soins", "médecin"], ["🏰", "Château", "château", "histoire", "roi"], ["🗼", "Monument", "tour", "Paris"], ["🗽", "Liberté", "statue", "New York"], ["⛪", "Église", "religion", "prière"], ["🕌", "Mosquée", "religion", "prière"], ["🌆", "Ville le soir", "ville", "coucher de soleil"], ["🌃", "Nuit en ville", "nuit", "ville"], ["🗺️", "Carte", "carte", "itinéraire"], ["🧭", "Direction", "boussole", "orientation"],
  ]),
  ...makeEmojiEntries("Activités & loisirs", [
    ["⚽", "Football", "football", "match", "but"], ["🏀", "Basket", "basket", "basketball"], ["🏈", "Rugby", "rugby", "sport"], ["🎾", "Tennis", "tennis", "raquette"], ["🏐", "Volley", "volley", "sport"], ["🏆", "Trophée", "victoire", "gagné", "champion"], ["🥇", "Médaille d’or", "premier", "gagnant"], ["🏋️", "Musculation", "salle", "entraînement"], ["🏃", "Course", "courir", "jogging"], ["🚴", "Cyclisme", "vélo", "course"], ["🧘", "Méditation", "zen", "calme"], ["🎮", "Jeu vidéo", "gaming", "jouer"], ["🎲", "Jeu de dés", "jeu", "hasard"], ["🎯", "Objectif", "cible", "précis"], ["🎨", "Art", "dessin", "peinture"], ["🎬", "Cinéma", "film", "action"], ["🎭", "Théâtre", "spectacle", "masque"], ["🎤", "Chanter", "micro", "karaoké"], ["🎧", "Écouter", "casque", "musique"], ["🎹", "Piano", "musique", "instrument"], ["🎸", "Guitare", "concert", "rock"], ["📚", "Lecture", "livre", "étudier"], ["✍️", "Écrire", "rédiger", "stylo"], ["📸", "Photo", "photographie", "souvenir"], ["🧩", "Puzzle", "casse-tête", "solution"], ["🪄", "Magie", "sort", "abracadabra"], ["🧵", "Couture", "fil", "artisanat"], ["♟️", "Échecs", "stratégie", "roi"],
  ]),
  ...makeEmojiEntries("Objets & symboles", [
    ["📱", "Téléphone", "portable", "appeler", "mobile"], ["💻", "Ordinateur", "pc", "ordinateur", "travail"], ["⌚", "Montre", "heure", "temps"], ["🔋", "Batterie", "charge", "énergie"], ["💡", "Idée", "ampoule", "solution", "inspiration"], ["🔑", "Clé", "clé", "ouvrir"], ["🔒", "Verrouillé", "secret", "sécurité"], ["🛠️", "Réparer", "outil", "travaux"], ["⚙️", "Réglages", "paramètres", "configuration"], ["📦", "Colis", "paquet", "livraison"], ["🎁", "Cadeau", "surprise", "offrir"], ["🛍️", "Shopping", "acheter", "magasin"], ["💳", "Paiement", "carte bancaire", "payer"], ["💸", "Dépense", "argent qui part", "coût"], ["💎", "Précieux", "diamant", "valeur"], ["🪙", "Pièce", "monnaie", "rune"], ["📈", "En hausse", "progrès", "croissance"], ["📉", "En baisse", "chute", "diminution"], ["📅", "Calendrier", "date", "rendez-vous"], ["⏰", "Réveil", "alarme", "bientôt"], ["📝", "Note", "liste", "écrire"], ["📍", "Position", "localisation", "lieu"], ["🔔", "Notification", "alerte", "sonnerie"], ["🔕", "Silence", "pas de notification", "muet"], ["❤️", "Cœur rouge", "amour", "passion"], ["💚", "Cœur vert", "nature", "amitié"], ["💙", "Cœur bleu", "confiance", "paix"], ["💜", "Cœur violet", "tendresse", "affection"], ["🖤", "Cœur noir", "tristesse", "style"], ["💯", "Cent pour cent", "totalement", "parfait"], ["♾️", "Infini", "toujours", "sans limite"], ["❓", "Question", "pourquoi", "comment"], ["❗", "Important", "attention", "urgent"], ["✅", "Validé", "fait", "terminé", "oui"], ["❌", "Annulé", "non", "erreur"], ["♻️", "Recycler", "écologie", "réutiliser"], ["☮️", "Paix", "calme", "sans conflit"], ["🆘", "Aide", "urgence", "au secours"],
  ]),
];
const EMOJI_CATEGORIES = ["Tout", "Favoris", "Essentiels", "Émotions", "Personnes", "Animaux & nature", "Repas & boissons", "Voyages & lieux", "Activités & loisirs", "Objets & symboles"];
function contactSettingsFor(person) {
  try { return JSON.parse(localStorage.getItem(`veloce_contact_settings_${person?._id || person?.id}`) || "{}"); }
  catch { return {}; }
}

function contactDisplayName(person) {
  return contactSettingsFor(person).nickname?.trim() || person?.username || "Contact";
}
const MESSAGE_EMOJIS = ["😀", "😂", "🥰", "😍", "😘", "😊", "😎", "😭", "😢", "😡", "🤔", "🙏", "👏", "👍", "👎", "❤️", "💖", "💔", "🔥", "✨", "🎉", "👋", "💪", "🤝", "✅", "❌", "⚠️", "💰", "🏠", "🎵", "🍽️", "☀️"];
const MESSAGE_LETTERS = "abcdefghijklmnopqrstuvwxyzàâçéèêëîïôùûüÿœæ'!?.,".split("");

const MESSAGE_CELEBRATION_EMOJIS = ["🎉", "🥳", "🎊", "✨", "👏", "💫", "🌟", "🎈"];

function messageHasEmoji(value) {
  return Array.from(value || "").some((character) => {
    const point = character.codePointAt(0);
    return (point >= 0x1f000 && point <= 0x1faff) || (point >= 0x2600 && point <= 0x27ff);
  });
}

function CallGlyph({ video = false }) {
  return video ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 10.5 21 7v10l-6-3.5v-3ZM3 6.5h12v11H3z" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.8 9.4 7l-1.8 2.3a15.4 15.4 0 0 0 7.1 7.1l2.3-1.8 3.2 2.8-.8 3.2a2 2 0 0 1-2.1 1.4A18.9 18.9 0 0 1 2 4.7a2 2 0 0 1 1.4-2.1l3.2-.8Z" /></svg>;
}

import {
  searchUsers,
  toggleFollow as toggleUserFollow
} from "../services/userService";


function Messages({ initialUser = null, onInitialUserHandled, initialClanId = null, onInitialClanHandled, onComposerStateChange = () => {} }) {
  const { token, user } =
    useAuth();

  const [
    conversations,
    setConversations
  ] = useState([]);
  const [contactSettingsRevision, setContactSettingsRevision] = useState(0);

  const [
    selectedUser,
    setSelectedUser
  ] = useState(null);
  const [clans, setClans] = useState([]);
  const [temporaryInvitations, setTemporaryInvitations] = useState([]);
  const [temporaryInviteBusyId, setTemporaryInviteBusyId] = useState("");
  const [temporaryInviteError, setTemporaryInviteError] = useState("");
  const [selectedClan, setSelectedClan] = useState(null);
  const [showCommunity, setShowCommunity] = useState(false);
  const [serverClanBadge, setServerClanBadge] = useState(() => {
    const accountId = user?.id || user?._id;
    return Boolean(accountId && localStorage.getItem(`veloce_server_clan_intro_seen_${accountId}`) !== "true");
  });
  const [showNewMenu, setShowNewMenu] = useState(false);
  const [showCreateClan, setShowCreateClan] = useState(false);
  const [showClanDiscovery, setShowClanDiscovery] = useState(false);
  const [showEmojiLibrary, setShowEmojiLibrary] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState("");
  const [emojiCategory, setEmojiCategory] = useState("Tout");
  const emojiFavoritesKey = `veloce_emoji_favorites_${user?.id || user?._id || "guest"}`;
  const [favoriteEmojis, setFavoriteEmojis] = useState(() => {
    try { return JSON.parse(localStorage.getItem(emojiFavoritesKey) || "[]"); }
    catch { return []; }
  });
  const [showEmojiKeyboard, setShowEmojiKeyboard] = useState(false);
  const [emojiKeyboardMode, setEmojiKeyboardMode] = useState("emoji");
  const activeConversationId = useRef("");
  const messageListRef = useRef(null);
  const composerRef = useRef(null);
  const longPressTimer = useRef(null);
  const pullStartY = useRef(null);
  const skipAutoScroll = useRef(false);

  const [
    messages,
    setMessages
  ] = useState([]);
  const previousMessageIds = useRef(null);
  const celebrationTimer = useRef(null);
  const [celebrationMessageId, setCelebrationMessageId] = useState("");

  const [
    content,
    setContent
  ] = useState("");

  const [
    search,
    setSearch
  ] = useState("");

  const [
    searchResults,
    setSearchResults
  ] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [
    loading,
    setLoading
  ] = useState(true);
  const [conversationError, setConversationError] = useState("");

  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [sendError, setSendError] = useState("");
  const [messageFiles, setMessageFiles] = useState([]);
  const [activeMessage, setActiveMessage] = useState(null);
  const [replyTarget, setReplyTarget] = useState(null);
  const [forwardTarget, setForwardTarget] = useState(null);
  const [showChatProfile, setShowChatProfile] = useState(false);
  const [chatWallpaper, setChatWallpaper] = useState("night");
  const [chatTheme, setChatTheme] = useState("violet");
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [incomingCall, setIncomingCall] = useState(null);
  const [audioCall, setAudioCall] = useState(null);
  const [callError, setCallError] = useState("");
  const [callTalkers, setCallTalkers] = useState({ local: false, remote: false });
  const [callMediaControls, setCallMediaControls] = useState({ microphoneMuted: false, cameraOff: false });
  const [remoteMediaStream, setRemoteMediaStream] = useState(null);
  const audioCallRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const localAudioStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const callEventSequenceRef = useRef(0);
  const pendingRemoteIceRef = useRef([]);
  const audioContextRef = useRef(null);
  const audioAnalyserRef = useRef({});
  const audioFrameRef = useRef({});
  const callPollingRef = useRef(false);
  const incomingCallRef = useRef(null);

  const refreshTemporaryInvitations = useCallback(async () => {
    if (!token) return;
    try {
      const data = await getTemporaryAccessInvitations(token);
      setTemporaryInvitations(Array.isArray(data?.invitations) ? data.invitations : []);
      setTemporaryInviteError("");
    } catch (error) {
      setTemporaryInviteError(error.message || "Impossible de charger les invitations.");
    }
  }, [token]);

  useEffect(() => {
    void refreshTemporaryInvitations();
    const timer = window.setInterval(() => void refreshTemporaryInvitations(), 30000);
    return () => window.clearInterval(timer);
  }, [refreshTemporaryInvitations]);

  useEffect(() => {
    const handleContactSettingsChange = () => {
      setContactSettingsRevision((revision) => revision + 1);
    };
    window.addEventListener("veloce:contact-settings", handleContactSettingsChange);
    return () => window.removeEventListener("veloce:contact-settings", handleContactSettingsChange);
  }, []);

  const addComposerText = (text) => {
    setContent((current) => `${current}${text}`);
    onComposerStateChange(true);
    window.setTimeout(() => composerRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!messages.length) return;
    const ids = new Set(messages.map((message) => String(message._id)));
    if (!previousMessageIds.current) {
      previousMessageIds.current = ids;
      return;
    }
    const arriving = messages.find((message) => {
      const id = String(message._id);
      return !previousMessageIds.current.has(id) && !message.pending && message.content && messageHasEmoji(message.content);
    });
    previousMessageIds.current = ids;
    if (!arriving) return;
    setCelebrationMessageId(String(arriving._id));
    window.clearTimeout(celebrationTimer.current);
    celebrationTimer.current = window.setTimeout(() => setCelebrationMessageId(""), 1500);
  }, [messages]);

  useEffect(() => () => window.clearTimeout(celebrationTimer.current), []);

  const matchingEmojis = EMOJI_LIBRARY.filter((entry) => {
    const query = emojiSearch.trim().toLocaleLowerCase("fr");
    const matchesCategory = emojiCategory === "Tout"
      || (emojiCategory === "Favoris" ? favoriteEmojis.includes(entry.emoji) : entry.category === emojiCategory);
    const matchesSearch = !query || entry.words.some((word) => word.toLocaleLowerCase("fr").includes(query)) || entry.label.toLocaleLowerCase("fr").includes(query);
    return matchesCategory && matchesSearch;
  });

  useEffect(() => {
    try { localStorage.setItem(emojiFavoritesKey, JSON.stringify(favoriteEmojis)); }
    catch { /* Les favoris de la bibliothèque restent utilisables si le stockage local est indisponible. */ }
  }, [emojiFavoritesKey, favoriteEmojis]);

  const openEmojiLibrary = () => {
    setEmojiSearch("");
    setEmojiCategory("Tout");
    setShowEmojiLibrary(true);
  };

  useEffect(() => { audioCallRef.current = audioCall; }, [audioCall]);
  useEffect(() => { incomingCallRef.current = incomingCall; }, [incomingCall]);
  useEffect(() => {
    if (audioCall?.role !== "caller" || audioCall.state !== "ringing") return undefined;
    const timer = window.setTimeout(() => {
      if (audioCallRef.current?.id === audioCall.id && audioCallRef.current.state === "ringing") {
        setCallError("Pas de réponse. L’appel a été terminé.");
        void endCall(true);
      }
    }, 45000);
    return () => window.clearTimeout(timer);
  }, [audioCall?.id, audioCall?.role, audioCall?.state]);

  useEffect(() => () => {
    const current = audioCallRef.current;
    if (current?.id) void updateAudioCall({ callId: current.id, action: "end", token }).catch(() => {});
    releaseCallMedia();
  }, []);

  const watchCallVoice = (stream, side) => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass || !stream?.getAudioTracks?.().length) return;
    try {
      audioContextRef.current ||= new AudioContextClass();
      const context = audioContextRef.current;
      void context.resume();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      audioAnalyserRef.current[side] = analyser;
      const samples = new Uint8Array(analyser.fftSize);
      const sampleVoice = () => {
        if (audioAnalyserRef.current[side] !== analyser) return;
        analyser.getByteTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) { const amplitude = (sample - 128) / 128; energy += amplitude * amplitude; }
        const speaking = Math.sqrt(energy / samples.length) > 0.035;
        setCallTalkers((current) => current[side] === speaking ? current : { ...current, [side]: speaking });
        audioFrameRef.current[side] = requestAnimationFrame(sampleVoice);
      };
      audioFrameRef.current[side] = requestAnimationFrame(sampleVoice);
    } catch (error) {
      console.warn("Détection de la voix désactivée :", error);
    }
  };

  const createCallPeer = (callId) => {
    const peer = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });
    peerConnectionRef.current = peer;
    for (const track of localAudioStreamRef.current?.getTracks?.() || []) peer.addTrack(track, localAudioStreamRef.current);
    peer.onicecandidate = (event) => {
      if (event.candidate) void sendAudioCallEvent({ callId, type: "ice", payload: event.candidate.toJSON(), token }).catch((error) => console.warn("ICE non transmis :", error.message));
    };
    peer.ontrack = (event) => {
      const stream = event.streams?.[0];
      if (!stream) return;
      setRemoteMediaStream(new MediaStream(stream.getTracks()));
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = stream;
        void remoteAudioRef.current.play().catch(() => setCallError("Autorise la lecture audio de Veloce dans ton navigateur."));
      }
      if (event.track.kind === "audio") watchCallVoice(stream, "remote");
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") setAudioCall((current) => current?.id === callId ? { ...current, state: "active" } : current);
      if (["failed", "disconnected"].includes(peer.connectionState)) setCallError("La connexion est interrompue. Vérifie le réseau puis réessaie.");
    };
    return peer;
  };

  const releaseCallMedia = () => {
    for (const frame of Object.values(audioFrameRef.current)) cancelAnimationFrame(frame);
    audioFrameRef.current = {};
    audioAnalyserRef.current = {};
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;
    localAudioStreamRef.current?.getTracks?.().forEach((track) => track.stop());
    localAudioStreamRef.current = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setRemoteMediaStream(null);
    if (audioContextRef.current) void audioContextRef.current.close().catch(() => {});
    audioContextRef.current = null;
    callEventSequenceRef.current = 0;
    pendingRemoteIceRef.current = [];
    callPollingRef.current = false;
    setCallTalkers({ local: false, remote: false });
  };

  const requestCallMedia = async (mode = "audio") => {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Les appels nécessitent une connexion sécurisée (HTTPS) et un navigateur compatible.");
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: mode === "video" ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      });
    } catch (error) {
      if (mode === "video" && ["NotFoundError", "OverconstrainedError"].includes(error.name)) {
        throw new Error("Aucune caméra compatible n’a été trouvée sur cet appareil.");
      }
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        throw new Error(mode === "video" ? "Autorise l’accès au micro et à la caméra pour lancer l’appel vidéo." : "Autorise l’accès au micro pour lancer l’appel.");
      }
      throw error;
    }
  };

  const startCall = async (mode = "audio") => {
    if (!selectedUser || audioCallRef.current) return;
    setCallError("");
    setCallMediaControls({ microphoneMuted: false, cameraOff: false });
    let createdCall = null;
    try {
      localAudioStreamRef.current = await requestCallMedia(mode);
      watchCallVoice(localAudioStreamRef.current, "local");
      const createCall = mode === "video" ? startVideoCall : startAudioCall;
      createdCall = await createCall({ recipientId: selectedUser._id, token });
      const peer = createCallPeer(createdCall.id);
      setAudioCall({ ...createdCall, mode, person: selectedUser, role: "caller", state: "ringing" });
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await sendAudioCallEvent({ callId: createdCall.id, type: "offer", payload: peer.localDescription.toJSON(), token });
    } catch (error) {
      if (createdCall?.id) void updateAudioCall({ callId: createdCall.id, action: "end", token }).catch(() => {});
      releaseCallMedia();
      setAudioCall(null);
      setCallError(error.message || `Impossible de démarrer l’appel ${mode === "video" ? "vidéo" : "audio"}.`);
    }
  };

  const acceptCall = async () => {
    if (!incomingCall) return;
    const call = incomingCall;
    setCallError("");
    try {
      const mode = call.mode === "video" ? "video" : "audio";
      setCallMediaControls({ microphoneMuted: false, cameraOff: false });
      localAudioStreamRef.current = await requestCallMedia(mode);
      watchCallVoice(localAudioStreamRef.current, "local");
      createCallPeer(call.id);
      await updateAudioCall({ callId: call.id, action: "accept", token });
      const callerProfile = { ...call.caller, _id: call.caller.id };
      void openConversation(callerProfile);
      setIncomingCall(null);
      setAudioCall({ ...call, mode, person: callerProfile, role: "callee", state: "connecting" });
    } catch (error) {
      void updateAudioCall({ callId: call.id, action: "end", token }).catch(() => {});
      releaseCallMedia();
      setIncomingCall(null);
      setCallError(error.message || "Impossible d’accepter l’appel.");
    }
  };

  const declineCall = async () => {
    if (!incomingCall) return;
    try { await updateAudioCall({ callId: incomingCall.id, action: "decline", token }); }
    catch (error) { setCallError(error.message || "Impossible de refuser cet appel."); }
    setIncomingCall(null);
  };

  const endCall = async (notifyServer = true) => {
    const current = audioCallRef.current;
    if (notifyServer && current?.id) {
      try { await updateAudioCall({ callId: current.id, action: "end", token }); }
      catch (error) { console.warn("Fin d’appel non synchronisée :", error.message); }
    }
    releaseCallMedia();
    setAudioCall(null);
  };

  const toggleCallMicrophone = () => {
    const microphoneMuted = !callMediaControls.microphoneMuted;
    for (const track of localAudioStreamRef.current?.getAudioTracks?.() || []) track.enabled = !microphoneMuted;
    setCallMediaControls((current) => ({ ...current, microphoneMuted }));
  };

  const toggleCallCamera = () => {
    const cameraOff = !callMediaControls.cameraOff;
    for (const track of localAudioStreamRef.current?.getVideoTracks?.() || []) track.enabled = !cameraOff;
    setCallMediaControls((current) => ({ ...current, cameraOff }));
  };

  useEffect(() => () => onComposerStateChange(false), [onComposerStateChange]);

  useEffect(() => {
    if (!selectedUser?._id) return;
    const key = `veloce_chat_wallpaper_${selectedUser._id}`;
    setChatWallpaper(localStorage.getItem(key) || "night");
    setChatTheme(contactSettingsFor(selectedUser).theme || "violet");
  }, [selectedUser?._id]);

  useEffect(() => {
    const accountId = user?.id || user?._id;
    setServerClanBadge(Boolean(accountId && localStorage.getItem(`veloce_server_clan_intro_seen_${accountId}`) !== "true"));
  }, [user?.id, user?._id]);

  useEffect(() => {
    if (!showCommunity) return;
    const accountId = user?.id || user?._id;
    if (accountId) localStorage.setItem(`veloce_server_clan_intro_seen_${accountId}`, "true");
    setServerClanBadge(false);
  }, [showCommunity, user?.id, user?._id]);

  const updateWallpaper = (value) => {
    setChatWallpaper(value);
    if (selectedUser?._id) {
      localStorage.setItem(`veloce_chat_wallpaper_${selectedUser._id}`, value);
    }
  };

  const updateChatTheme = (value) => {
    setChatTheme(value);
    if (selectedUser?._id) {
      const key = `veloce_contact_settings_${selectedUser._id}`;
      localStorage.setItem(key, JSON.stringify({ ...contactSettingsFor(selectedUser), theme: value }));
      window.dispatchEvent(new Event("veloce:contact-settings"));
    }
  };

  useEffect(() => {
    const list = messageListRef.current;
    if (!list) return;
    if (skipAutoScroll.current) {
      skipAutoScroll.current = false;
      return;
    }
    list.scrollTop = list.scrollHeight;
  }, [messages, selectedUser]);


  const loadConversations =
    async () => {
      try {
        const data =
          await getConversations(
            token
          );

        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.conversations)
            ? data.conversations
            : [];
        setConversations(list);
        setConversationError("");

      } catch (error) {
        console.error(error);
        setConversationError(error.message || "Impossible de charger tes conversations.");
      } finally {
        setLoading(false);
      }
    };

  const refreshMessagesPage = async () => {
    playUiSound("refresh");
    setIsRefreshing(true);
    try {
      await Promise.all([
        loadConversations(),
        getClans(token).then(setClans),
        refreshTemporaryInvitations(),
      ]);
      if (selectedUser?._id) {
        const data = await getMessages({ userId: selectedUser._id, token });
        skipAutoScroll.current = true;
        setMessages(data);
      } else if (selectedClan || showCommunity) {
        window.location.reload();
        return;
      }
    } catch (error) {
      console.error("Actualisation des messages :", error);
    } finally {
      setIsRefreshing(false);
      setPullDistance(0);
    }
  };

  const handlePullStart = (event) => {
    if (event.touches.length !== 1) return;
    const scroller = event.target.closest?.(".message-list, .conversation-list, .clan-envelope-list, .messages-sidebar");
    const atTop = scroller ? scroller.scrollTop <= 0 : window.scrollY <= 0;
    pullStartY.current = atTop ? event.touches[0].clientY : null;
  };

  const handlePullMove = (event) => {
    if (pullStartY.current === null || isRefreshing) return;
    const distance = event.touches[0].clientY - pullStartY.current;
    if (distance > 0) setPullDistance(Math.min(82, distance * 0.55));
    else setPullDistance(0);
  };

  const handlePullEnd = () => {
    pullStartY.current = null;
    if (pullDistance >= 58) void refreshMessagesPage();
    else setPullDistance(0);
  };


  useEffect(() => {
    loadConversations();
  }, [token]);

  useEffect(() => {
    getClans(token).then(setClans).catch((error) => console.error("Chargement clans :", error));
  }, [token]);

  useEffect(() => {
    const updateSettings = () => setContactSettingsRevision((revision) => revision + 1);
    window.addEventListener("veloce:contact-settings", updateSettings);
    return () => window.removeEventListener("veloce:contact-settings", updateSettings);
  }, []);

  useEffect(() => {
    let disposed = false;
    const checkIncoming = async () => {
      if (disposed || audioCallRef.current || incomingCallRef.current) return;
      try {
        const calls = await getIncomingCalls(token);
        if (!disposed && !audioCallRef.current && !incomingCallRef.current && calls.length) setIncomingCall(calls[0]);
      } catch (error) {
        if (!disposed) console.warn("Vérification d’appel entrant :", error.message);
      }
    };
    void checkIncoming();
    const timer = window.setInterval(checkIncoming, 2200);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [token]);

  useEffect(() => {
    if (!audioCall?.id) return undefined;
    let disposed = false;
    const pollCall = async () => {
      if (disposed || callPollingRef.current) return;
      callPollingRef.current = true;
      try {
        const snapshot = await getAudioCall({ callId: audioCall.id, after: callEventSequenceRef.current, token });
        if (snapshot.status === "declined" || snapshot.status === "ended") {
          setCallError(snapshot.status === "declined" ? "L’appel a été refusé." : "L’appel est terminé.");
          window.setTimeout(() => { if (!disposed) void endCall(false); }, 1100);
          return;
        }
        if (snapshot.status === "active") setAudioCall((current) => current?.id === audioCall.id ? { ...current, state: "active" } : current);
        for (const event of snapshot.events || []) {
          callEventSequenceRef.current = Math.max(callEventSequenceRef.current, event.sequence);
          if (String(event.sender) === String(user?.id || user?._id)) continue;
          const peer = peerConnectionRef.current;
          if (!peer) continue;
          if (event.type === "offer" && audioCall.role === "callee" && !peer.remoteDescription) {
            await peer.setRemoteDescription(new RTCSessionDescription(event.payload));
            for (const candidate of pendingRemoteIceRef.current.splice(0)) await peer.addIceCandidate(new RTCIceCandidate(candidate));
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);
            await sendAudioCallEvent({ callId: audioCall.id, type: "answer", payload: peer.localDescription.toJSON(), token });
          } else if (event.type === "answer" && audioCall.role === "caller" && !peer.remoteDescription) {
            await peer.setRemoteDescription(new RTCSessionDescription(event.payload));
            for (const candidate of pendingRemoteIceRef.current.splice(0)) await peer.addIceCandidate(new RTCIceCandidate(candidate));
          } else if (event.type === "ice") {
            if (peer.remoteDescription) await peer.addIceCandidate(new RTCIceCandidate(event.payload));
            else pendingRemoteIceRef.current.push(event.payload);
          }
        }
      } catch (error) {
        if (!disposed) console.warn("Synchronisation de l’appel :", error.message);
      } finally {
        callPollingRef.current = false;
      }
    };
    void pollCall();
    const timer = window.setInterval(pollCall, 850);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [audioCall?.id, token, user?.id, user?._id]);


  const openConversation = useCallback(
    async (person) => {
      const personId = person._id || person.id;
      activeConversationId.current = personId;
      setShowCommunity(false);
      setSelectedClan(null);
      setSelectedUser({ ...person, _id: personId });
      setShowChatProfile(false);
      setReplyTarget(null);
      setActiveMessage(null);
      onComposerStateChange(false);
      previousMessageIds.current = null;
      setMessages([]);
      setSendError("");
      setLoading(false);
      try {
        const data =
          await getMessages({
            userId: personId,
            token
          });

        if (activeConversationId.current === personId) {
          setMessages(data);
        }

      } catch (error) {
        console.error(error);
        setSendError(error.message || "Impossible d’ouvrir cette conversation.");
      }
    },
    [token]
  );

  useEffect(() => {
    if (!initialUser) return;
    void openConversation(initialUser);
    onInitialUserHandled?.(null);
  }, [initialUser, openConversation, onInitialUserHandled]);

  useEffect(() => {
    const contact = selectedUser;
    const contactId = contact?._id || contact?.id;
    if (!contactId || !token) return undefined;

    let disposed = false;
    let requesting = false;
    let initialized = false;
    const seenIds = new Set();
    const pollMessages = async () => {
      if (disposed || requesting) return;
      requesting = true;
      try {
        const data = await getMessages({ userId: contactId, token });
        if (disposed || !Array.isArray(data)) return;

        const myId = String(user?.id || user?._id || "");
        const incoming = initialized ? data.filter((message) => {
          const id = String(message._id || "");
          const senderId = String(message.sender?._id || message.sender || "");
          return id && !seenIds.has(id) && senderId !== myId;
        }) : [];
        for (const message of data) if (message._id) seenIds.add(String(message._id));
        initialized = true;

        if (incoming.length && !contactSettingsFor(contact).muted) {
          playUiSound("message");
        }
        if (incoming.length && document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
          const registration = await navigator.serviceWorker?.getRegistration?.();
          for (const message of incoming) {
            const sender = message.sender?.username || contact.username || "Contact";
            const query = new URLSearchParams({ page: "messages", contact: String(contactId), username: sender });
            const options = {
              body: message.content?.trim()?.slice(0, 140) || "T’a envoyé une pièce jointe.",
              icon: "/veloce-mark.svg",
              tag: `message-${message._id}`,
              renotify: true,
              data: { url: `/?${query.toString()}` },
            };
            try {
              if (registration) await registration.showNotification(`@${sender} t’a envoyé un message`, options);
              else new Notification(`@${sender} t’a envoyé un message`, options);
            } catch {
              // L’actualisation du fil continue même si le navigateur bloque l’alerte locale.
            }
          }
        }

        setMessages((current) => {
          const pending = current.filter((message) => message.pending);
          const currentServerMessages = current.filter((message) => !message.pending);
          const unchanged = currentServerMessages.length === data.length
            && data.every((message, index) => String(message._id) === String(currentServerMessages[index]?._id)
              && Boolean(message.read) === Boolean(currentServerMessages[index]?.read));
          if (unchanged && !pending.length) return current;
          return [...data, ...pending];
        });
      } catch (error) {
        if (error.message?.includes("accès temporaire")) {
          setMessages([]);
          setSendError(error.message);
        }
        // La messagerie conserve son dernier état lors d’une panne réseau passagère.
      } finally {
        requesting = false;
      }
    };

    void pollMessages();
    const timer = window.setInterval(pollMessages, 5000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [selectedUser?._id, selectedUser?.id, token, user?.id, user?._id]);

  useEffect(() => {
    if ((selectedUser?._id || selectedUser?.id) || !token) return undefined;
    let disposed = false;
    let requesting = false;
    let initialized = false;
    let previousUnread = 0;

    const pollConversationList = async () => {
      if (disposed || requesting) return;
      requesting = true;
      try {
        const data = await getConversations(token);
        if (disposed || !Array.isArray(data)) return;
        const unread = data.reduce((sum, conversation) => sum + (Number(conversation.unread) || 0), 0);
        if (initialized && unread > previousUnread && data.some((conversation) => conversation.unread > 0 && !contactSettingsFor(conversation.user).muted)) {
          playUiSound("message");
        }
        initialized = true;
        previousUnread = unread;
        setConversations(data);
      } catch {
        // Garde la dernière liste de conversations si le serveur est momentanément inaccessible.
      } finally {
        requesting = false;
      }
    };

    void pollConversationList();
    const timer = window.setInterval(pollConversationList, 6000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [selectedUser?._id, selectedUser?.id, token]);


  useEffect(() => {
    const query = search.trim();
    if (!query) {
      setSearchResults([]);
      setSearchError("");
      setSearchLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      setSearchError("");
      try {
        const data = await searchUsers({ q: query, token, signal: controller.signal });
        setSearchResults(data);
      } catch (error) {
        if (error.name !== "AbortError") setSearchError(error.message || "La recherche a échoué.");
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search, token]);


  const handleSend =
    async () => {
      if (
        (!content.trim() && !messageFiles.length) ||
        !selectedUser ||
        sendingMessage
      ) {
        return;
      }

      const quotedText = replyTarget?.content?.trim();
      const replyPrefix = replyTarget
        ? `↪ ${replyTarget.sender?.username || selectedUser.username}: ${(quotedText || "Pièce jointe").slice(0, 240)}\n`
        : "";
      const messageContent = `${replyPrefix}${content.trim()}`.trim();
      const filesToSend = [...messageFiles];
      const recipientId = selectedUser._id;
      const temporaryId = `pending-${Date.now()}`;
      const optimisticMessage = {
        _id: temporaryId,
        sender: { _id: user?.id || user?._id },
        recipient: { _id: recipientId },
        content: messageContent,
        createdAt: new Date().toISOString(),
        pending: true
      };

      setSendError("");
      setSendingMessage(true);
      setMessages((previous) => [...previous, optimisticMessage]);
      setContent("");

      try {
        const message =
          await sendMessage({
            userId: recipientId,
            content: messageContent,
            files: filesToSend,
            token
          });

        if (activeConversationId.current === recipientId) {
          setMessages((previous) => previous.map((item) =>
            item._id === temporaryId ? message : item
          ));
        }

        void loadConversations();
        setMessageFiles([]);
        setReplyTarget(null);
        onComposerStateChange(false);

      } catch (error) {
        console.error(error);
        if (activeConversationId.current === recipientId) {
          setMessages((previous) => previous.filter((item) => item._id !== temporaryId));
          setContent((previous) => previous || messageContent);
          setMessageFiles((previous) => previous.length ? previous : filesToSend);
          onComposerStateChange(Boolean(messageContent));
          setSendError(error.message || "Impossible d'envoyer le message.");
        }
      } finally {
        setSendingMessage(false);
      }
    };

  const closeConversation = () => {
    activeConversationId.current = "";
    setShowCommunity(false);
    setSelectedUser(null);
    setSelectedClan(null);
  };

  const openCommunity = () => {
    activeConversationId.current = "server-community";
    setSelectedUser(null);
    setSelectedClan(null);
    setShowCommunity(true);
    setSendError("");
  };

  const openClan = (clan) => {
    activeConversationId.current = clan._id;
    setShowCommunity(false);
    setSelectedUser(null);
    setSelectedClan(clan);
    setSendError("");
  };

  const handleTemporaryInviteResponse = async (invitation, decision) => {
    const invitationId = String(invitation?._id || "");
    if (!invitationId || temporaryInviteBusyId) return;
    try {
      setTemporaryInviteBusyId(invitationId);
      setTemporaryInviteError("");
      const result = await respondToTemporaryAccessInvitation({ token, invitationId, decision });
      setTemporaryInvitations((items) => items.filter((item) => String(item._id) !== invitationId));
      if (decision !== "accept") return;
      if (invitation.type === "clan") {
        const updatedClans = await getClans(token);
        setClans(updatedClans);
        const clan = updatedClans.find((item) => String(item._id) === String(invitation.clan?._id || invitation.clan));
        if (clan) openClan(clan);
      } else if (invitation.sender) {
        await openConversation(invitation.sender);
      }
    } catch (error) {
      setTemporaryInviteError(error.message || "Impossible de traiter cette invitation.");
      if (error.message?.includes("expiré")) setTemporaryInvitations((items) => items.filter((item) => String(item._id) !== invitationId));
    } finally {
      setTemporaryInviteBusyId("");
    }
  };

  useEffect(() => {
    if (!initialClanId || !clans.length) return;
    const clan = clans.find((item) => String(item._id) === String(initialClanId));
    if (clan) openClan(clan);
    onInitialClanHandled?.(null);
  }, [initialClanId, clans, onInitialClanHandled]);

  const handleClanCreated = (clan) => {
    const readyClan = { ...clan, memberCount: clan.members?.length || 1 };
    setClans((current) => [readyClan, ...current.filter((item) => item._id !== readyClan._id)]);
    setShowCreateClan(false);
    setShowNewMenu(false);
    openClan(readyClan);
  };

  const handleDeleteMessage = async (messageId) => {
    if (!window.confirm("Supprimer ce message de votre boîte ?")) return;
    try {
      setDeletingMessageId(messageId);
      setDeleteError("");
      await deleteMessageRequest({ messageId, token });
      setMessages((current) => current.filter((message) => message._id !== messageId));
      await loadConversations();
    } catch (error) {
      setDeleteError(error.message || "Impossible de supprimer ce message.");
    } finally {
      setDeletingMessageId("");
    }
  };

  const performMessageAction = async (action) => {
    const target = activeMessage;
    setActiveMessage(null);
    if (!target) return;
    if (action === "report") {
      const category = window.prompt("Motif : harassment, hate, sexual, violence, spam, fraud, privacy ou other", "harassment");
      if (!category) return;
      const normalizedCategory = category.trim().toLowerCase();
      if (!["harassment", "hate", "sexual", "violence", "spam", "fraud", "privacy", "other"].includes(normalizedCategory)) {
        setConversationError("Choisis un motif valide dans la liste proposée.");
        return;
      }
      try {
        await submitContentReport({ token, contentType: "message", contentId: target._id, category: normalizedCategory });
        setConversationError("Signalement transmis à l’équipe de modération.");
      } catch (error) {
        setConversationError(error.message || "Impossible de signaler ce message.");
      }
      return;
    }
    if (action === "delete") return handleDeleteMessage(target._id);
    if (action === "reply") {
      setReplyTarget(target);
      onComposerStateChange(true);
      window.setTimeout(() => composerRef.current?.focus(), 0);
      return;
    }
    if (action === "forward") {
      setForwardTarget(target);
      return;
    }
    if (action === "copy") {
      try {
        await navigator.clipboard.writeText(target.content || "");
      } catch {
        setSendError("La copie dans le presse-papiers a échoué.");
      }
    }
  };

  const forwardMessageTo = async (person) => {
    if (!forwardTarget) return;
    const summary = forwardTarget.content?.trim() || (forwardTarget.attachments || [])
      .map((file) => `📎 ${file.originalName}`)
      .join("\n");
    if (!summary) return;
    try {
      await sendMessage({
        userId: person._id || person.id,
        content: `↗ Message transféré de ${selectedUser?.username || "un contact"}\n${summary}`,
        token,
      });
      setForwardTarget(null);
      await loadConversations();
    } catch (error) {
      setSendError(error.message || "Impossible de transférer ce message.");
      setForwardTarget(null);
    }
  };


  const orderedConversations = [...conversations].sort((left, right) =>
    Number(Boolean(contactSettingsFor(right.user).pinned)) - Number(Boolean(contactSettingsFor(left.user).pinned))
  );
  const favoriteConversations = orderedConversations.filter((conversation) => contactSettingsFor(conversation.user).favorite);
  const directConversations = orderedConversations.filter((conversation) => !contactSettingsFor(conversation.user).favorite);
  void contactSettingsRevision;

  if (loading) {
    return (
      <div className="empty-feed">
        Chargement des messages...
      </div>
    );
  }


  return (
    <section
      className="messages-page"
      onTouchStart={handlePullStart}
      onTouchMove={handlePullMove}
      onTouchEnd={handlePullEnd}
      onTouchCancel={handlePullEnd}
    >
      {(pullDistance > 0 || isRefreshing) && (
        <div className={`messages-pull-indicator${isRefreshing ? " refreshing" : ""}`} style={{ top: `${Math.max(8, pullDistance)}px` }} aria-live="polite">
          <span>{isRefreshing ? "↻" : "↓"}</span>{isRefreshing ? "Actualisation…" : "Relâche pour actualiser"}
        </div>
      )}

      <div className={`messages-layout ${selectedUser || selectedClan || showCommunity ? "conversation-open" : ""}`}>

        {/* ==================================================
            LISTE DES CONVERSATIONS
        ================================================== */}

        <div className="messages-sidebar">

          <div className="messages-title">
            <button type="button" className="messages-return-home" onClick={() => window.dispatchEvent(new Event("veloce:navigate-home"))} aria-label="Retour à l’accueil" title="Retour à l’accueil">⌂</button>
            <div><span className="messages-eyebrow">VÉLOCE</span><h1>Messages</h1></div>
            <div className="messages-new-wrap">
              <button type="button" className="messages-emoji-library-button" aria-label="Ouvrir la bibliothèque d’emojis" title="Bibliothèque d’emojis" onClick={openEmojiLibrary}>😊</button>
              <button type="button" className="messages-new-button" aria-label="Créer un message ou un clan" aria-expanded={showNewMenu} onClick={() => setShowNewMenu((value) => !value)}>+</button>
              {showNewMenu && <div className="messages-new-menu"><button type="button" onClick={() => { setSearch(""); setShowNewMenu(false); document.querySelector(".messages-search")?.focus(); }}>Nouveau message privé</button><button type="button" onClick={() => { setShowCreateClan(true); setShowNewMenu(false); }}>Créer un clan</button></div>}
            </div>
          </div>


          <input
            className="messages-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher une personne..."
          />

          <div className="conversation-list">

            <details className="messages-list-group temporary-invitations-group" open={temporaryInvitations.length > 0}>
              <summary><span>Invitations temporaires</span><b>{temporaryInvitations.length}</b></summary>
              {temporaryInviteError && <p className="temporary-invitation-error" role="alert">{temporaryInviteError}</p>}
              {temporaryInvitations.length === 0
                ? <p className="messages-empty">Aucune invitation en attente.</p>
                : temporaryInvitations.map((invitation) => <article className="temporary-invitation-card" key={invitation._id}>
                  <div className="temporary-invitation-avatar">{invitation.type === "clan" ? "✉" : (invitation.sender?.username || "M").charAt(0).toUpperCase()}</div>
                  <div className="temporary-invitation-copy"><strong>{invitation.type === "clan" ? invitation.clan?.name || "Clan" : `@${invitation.sender?.username || "Contact"}`}</strong><span>{invitation.type === "clan" ? "Accès temporaire au clan" : "Conversation privée temporaire"}</span><small>{invitation.durationHours} h après acceptation · à accepter sous 72 h</small></div>
                  <div className="temporary-invitation-actions"><button type="button" disabled={Boolean(temporaryInviteBusyId)} onClick={() => void handleTemporaryInviteResponse(invitation, "accept")}>{temporaryInviteBusyId === String(invitation._id) ? "…" : "Accepter"}</button><button type="button" disabled={Boolean(temporaryInviteBusyId)} onClick={() => void handleTemporaryInviteResponse(invitation, "decline")}>Refuser</button></div>
                </article>)}
            </details>

            <details className="messages-list-group" open>
              <summary><span>Clan serveur</span><b>OUVERT</b></summary>

            <button type="button" className={`conversation-card server-community-card ${showCommunity ? "conversation-active" : ""} ${serverClanBadge ? "needs-attention" : ""}`} onClick={openCommunity}>
              <div className="server-community-icon" aria-hidden="true">🌐</div>
              <div className="conversation-info"><strong>Clan serveur</strong><span>Questions, nouveautés et aide</span>{serverClanBadge && <small className="server-community-badge">À DÉCOUVRIR</small>}</div>
              <span className="server-community-label">TOUS</span>
            </button>
            </details>


          {(search.trim() || searchError) && (
            <div className="message-search-results">
              {searchLoading && <p>Recherche en cours…</p>}
              {searchError && <p role="alert">{searchError}</p>}
              {!searchLoading && !searchError && search.trim() && searchResults.length === 0 && <p>Aucun compte trouvé.</p>}
              {searchResults.map(
                person => (
                  <button
                    key={person.id}
                    className="message-person"
                    onClick={() =>
                      openConversation(
                        person
                      )
                    }
                  >
                    <div className="message-avatar">
                      {person.avatar ? (
                        <img
                          src={person.avatar}
                          alt=""
                        />
                      ) : (
                        person.username
                          ?.charAt(0)
                          .toUpperCase()
                      )}
                    </div>

                    <strong>
                      {person.username}
                    </strong>
                  </button>
                )
              )}

            </div>
          )}

          {conversationError && <div className="messages-load-error" role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, margin: "12px 10px", padding: "12px 14px", border: "1px solid #f0c4cc", borderRadius: 14, background: "#fff2f4", color: "#762d3b", fontSize: 12 }}>
            <span>{conversationError}</span>
            <button type="button" onClick={() => void loadConversations()} style={{ border: 0, borderRadius: 10, padding: "8px 12px", background: "#762d3b", color: "#fff", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>Réessayer</button>
          </div>}

            <details className="messages-list-group" open>
              <summary><span>Clans privés</span><b>{clans.length}</b></summary>
            <button type="button" className="clan-discover-launch" onClick={() => setShowClanDiscovery(true)}>✧ Découvrir et noter des clans</button>
            {clans.length > 0 && <div className="conversation-group-label">TES CLANS</div>}
            {clans.map((clan) => {
              const accountId = String(user?.id || user?._id || "");
              const assignment = (clan.rankAssignments || []).find((item) => String(item.user?._id || item.user) === accountId)?.role;
              const temporaryAccess = (clan.temporaryMembers || []).find((entry) => String(entry.user?._id || entry.user) === accountId);
              const role = temporaryAccess ? "Accès temporaire" : String(clan.owner?._id || clan.owner) === accountId ? "Chef" : assignment === "subchief" ? "Sous-chef" : assignment === "secretary" ? "Secrétaire" : assignment === "envoy" ? "Envoyé spécial" : (clan.administrators || []).some((id) => String(id?._id || id) === accountId) ? "Administrateur" : (clan.moderators || []).some((id) => String(id?._id || id) === accountId) ? "Modérateur" : "Membre";
              return <button key={clan._id} type="button" className={`conversation-card clan-conversation-card ${selectedClan?._id === clan._id ? "conversation-active" : ""}`} onClick={() => openClan(clan)}>
                <div className="clan-avatar">✉</div><div className="conversation-info"><strong>{clan.name}</strong><span>{clan.description || "Espace de discussion privé"}</span><small className="clan-card-meta"><b>{role}</b><i />{temporaryAccess ? `Jusqu’au ${new Date(temporaryAccess.expiresAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : `${Number(clan.memberCount || clan.members?.length || 1).toLocaleString("fr-FR")} membres`}</small></div>
              </button>;
            })}
            </details>
            <details className="messages-list-group">
              <summary><span>Favoris</span><b>{favoriteConversations.length}</b></summary>
              {favoriteConversations.length === 0
                ? <p className="messages-empty">Ajoute une conversation aux favoris depuis le profil du contact.</p>
                : favoriteConversations.map((conversation) => <button key={conversation.user._id} className={"conversation-card " + (selectedUser?._id === conversation.user._id ? "conversation-active" : "")} onClick={() => openConversation(conversation.user)}>
                  <div className="message-avatar">{conversation.user.avatar ? <img src={conversation.user.avatar} alt="" /> : conversation.user.username?.charAt(0).toUpperCase()}</div>
                  <div className="conversation-info"><strong>{contactDisplayName(conversation.user)}</strong><span>{conversation.lastMessage}</span></div>
                  {conversation.unread > 0 && !contactSettingsFor(conversation.user).muted && <b>{conversation.unread}</b>}
                </button>)}
            </details>
            <details className="messages-list-group" open>
              <summary><span>Messages privés</span><b>{directConversations.length}</b></summary>
          <div className="conversation-group-label">CONVERSATIONS</div>

            {directConversations.length === 0 ? (
              <p className="messages-empty">
                Aucune conversation.
              </p>
            ) : (
              directConversations.map(
                conversation => (
                  <button
                    key={
                      conversation.user._id
                    }
                    className={
                      `conversation-card ${
                        selectedUser?._id ===
                        conversation.user._id
                          ? "conversation-active"
                          : ""
                      }`
                    }
                    onClick={() =>
                      openConversation(
                        conversation.user
                      )
                    }
                  >

                    <div className="message-avatar">
                      {conversation.user.avatar ? (
                        <img
                          src={
                            conversation.user.avatar
                          }
                          alt=""
                        />
                      ) : (
                        conversation.user.username
                          ?.charAt(0)
                          .toUpperCase()
                      )}
                    </div>

                    <div className="conversation-info">

                      <strong>
                        {
                          contactDisplayName(conversation.user)
                        }
                      </strong>

                      <span>
                        {
                          conversation.lastMessage
                        }
                      </span>

                    </div>

                    {conversation.unread > 0 && !contactSettingsFor(conversation.user).muted && (
                      <b>
                        {conversation.unread}
                      </b>
                    )}

                  </button>
                )
              )
            )}

            </details>
          </div>

        </div>


        {/* ==================================================
            CONVERSATION
        ================================================== */}

        <div className={`messages-conversation chat-theme-${chatTheme}`} data-chat-wallpaper={chatWallpaper}>

          {showCommunity ? <CommunityRoom token={token} user={user} onBack={closeConversation} /> : selectedClan ? <ClanRoom clan={selectedClan} token={token} user={user} onBack={closeConversation} onClanUpdated={(updated) => { setSelectedClan(updated); setClans((current) => current.map((item) => item._id === updated._id ? { ...item, ...updated, memberCount: updated.members?.length || item.memberCount } : item)); }} /> : !selectedUser ? (
            <div className="messages-placeholder">

              <h2>
                Tes messages
              </h2>

              <p>
                Sélectionne une conversation
                pour commencer à échanger.
              </p>

            </div>
          ) : (

            <>
              <div className="conversation-header">
                <button type="button" className="mobile-conversation-back" onClick={closeConversation} aria-label="Retour à la liste des messages">←</button>
                <button
                  type="button"
                  className="conversation-person-button"
                  onClick={() => setShowChatProfile(true)}
                  aria-label={`Options de conversation avec ${contactDisplayName(selectedUser)}`}
                >
                  <span className="message-avatar">
                    {selectedUser.avatar ? <img src={selectedUser.avatar} alt="" /> : selectedUser.username?.charAt(0).toUpperCase()}
                  </span>
                  <span><strong>{contactDisplayName(selectedUser)}</strong><small>Profil et paramètres</small></span>
                  <span className="conversation-profile-chevron">⌄</span>
                </button>
                <div className="conversation-call-actions" aria-label="Options d’appel">
                  <button type="button" aria-label="Appel audio" title="Appel audio" onClick={() => void startCall("audio")} disabled={Boolean(audioCall || incomingCall)}><CallGlyph /><span>Appel</span></button>
                  <button type="button" aria-label="Appel vidéo" title="Appel vidéo" onClick={() => void startCall("video")} disabled={Boolean(audioCall || incomingCall)}><CallGlyph video /><span>Vidéo</span></button>
                </div>
              </div>


              <div className={`message-list wallpaper-${chatWallpaper}`} ref={messageListRef}>

                {deleteError && <p className="message-delete-error" role="alert">{deleteError}</p>}

                {messages.length === 0 && <p className="messages-empty">Aucun message dans cette conversation.</p>}

                {messages.map(
                  message => {

                    const mine =
                      String(message.sender?._id || message.sender) ===
                      String(user?.id || user?._id);

                    return (
                      <div
                        key={
                          message._id
                        }
                        className={
                          `message-bubble-row ${
                            mine
                              ? "message-mine"
                              : "message-theirs"
                          }`
                        }
                        onContextMenu={(event) => {
                          event.preventDefault();
                          if (!message.pending) setActiveMessage(message);
                        }}
                        onPointerDown={() => {
                          if (message.pending) return;
                          window.clearTimeout(longPressTimer.current);
                          longPressTimer.current = window.setTimeout(() => setActiveMessage(message), 520);
                        }}
                        onPointerUp={() => window.clearTimeout(longPressTimer.current)}
                        onPointerCancel={() => window.clearTimeout(longPressTimer.current)}
                        onPointerLeave={() => window.clearTimeout(longPressTimer.current)}
                      >

                        <div className={`message-bubble${celebrationMessageId === String(message._id) ? " has-celebration" : ""}`}>
                          {message.content && <p>{message.content}</p>}
                          {message.attachments?.map((file) => <PrivateAttachment key={file.fileId} attachment={file} token={token} />)}
                          {message.pending && <small className="message-pending">Envoi…</small>}
                          {celebrationMessageId === String(message._id) && <div className="message-emoji-celebration" aria-hidden="true">{MESSAGE_CELEBRATION_EMOJIS.map((emoji, index) => <span key={`${emoji}-${index}`} style={{ "--burst-index": index, animationDelay: `${index * 18}ms` }}>{emoji}</span>)}</div>}
                        </div>

                      </div>
                    );
                  }
                )}

              </div>


              {sendError && <p className="message-send-error" role="alert">{sendError}</p>}
              <form className="message-input-area" onSubmit={(event) => { event.preventDefault(); handleSend(); }}>
                <button type="button" className="message-emoji-keyboard-toggle" aria-label="Ouvrir le clavier Veloce" title="Clavier Veloce" onClick={() => setShowEmojiKeyboard((visible) => !visible)}>😊</button>
                <button type="button" className="message-emoji-library-toggle" aria-label="Rechercher un emoji par mot" title="Bibliothèque d’emojis" onClick={openEmojiLibrary}>📚</button>
                <label className="message-attach-button" title="Joindre des photos ou des fichiers">＋<input type="file" multiple hidden accept="image/*,.pdf,.doc,.docx,.txt,.zip" onChange={(event) => { const chosen = Array.from(event.target.files || []); if (chosen.length + messageFiles.length > 4 || chosen.some((file) => file.size > 8 * 1024 * 1024)) { setSendError("Maximum 4 fichiers, 8 Mo chacun."); return; } setMessageFiles((current) => [...current, ...chosen]); event.target.value = ""; }} /></label>
                <div className="message-input-stack">
                {replyTarget && <div className="message-reply-preview"><span>Réponse à {replyTarget.sender?.username || selectedUser.username}</span><small>{replyTarget.content || "Pièce jointe"}</small><button type="button" onClick={() => setReplyTarget(null)} aria-label="Annuler la réponse">×</button></div>}
                {messageFiles.length > 0 && <div className="message-file-chips">{messageFiles.map((file, index) => <button type="button" key={`${file.name}-${index}`} onClick={() => setMessageFiles((current) => current.filter((_, i) => i !== index))}>📎 {file.name} ×</button>)}</div>}

                <textarea
                  ref={composerRef}
                  value={content}
                  onFocus={() => onComposerStateChange(true)}
                  onBlur={() => { if (!content.trim()) onComposerStateChange(false); }}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setContent(nextValue);
                    onComposerStateChange(Boolean(nextValue.trim()) || Boolean(replyTarget));
                  }}
                  onKeyDown={event => {
                    if (
                      event.key ===
                        "Enter" &&
                      !event.shiftKey
                    ) {
                      event.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Écris ton message…"
                />

                </div>
                <button
                  type="submit"
                  disabled={
                    (!content.trim() && !messageFiles.length) || sendingMessage
                  }
                >
                  {sendingMessage ? "Envoi…" : "Envoyer"}
                </button>

              </form>

              {showEmojiKeyboard && <div className="veloce-emoji-keyboard" aria-label="Clavier Veloce">
                <div className="veloce-emoji-keyboard-head"><strong>{emojiKeyboardMode === "emoji" ? "Clavier emoji" : "Clavier alphabétique"}</strong><button type="button" onClick={() => setEmojiKeyboardMode((mode) => mode === "emoji" ? "letters" : "emoji")}>{emojiKeyboardMode === "emoji" ? "ABC" : "😊"}</button><button type="button" onClick={() => setShowEmojiKeyboard(false)} aria-label="Fermer le clavier">×</button></div>
                <div className="veloce-emoji-keyboard-grid">{(emojiKeyboardMode === "emoji" ? MESSAGE_EMOJIS : MESSAGE_LETTERS).map((key) => <button type="button" key={key} onClick={() => addComposerText(key)}>{key}</button>)}</div>
                <div className="veloce-emoji-keyboard-foot"><button type="button" onClick={() => { setContent((current) => Array.from(current).slice(0, -1).join("")); composerRef.current?.focus(); }}>⌫ Effacer</button><button type="button" onClick={() => addComposerText(" ")}>Espace</button></div>
              </div>}

              {showChatProfile && <ChatProfileDialog person={selectedUser} currentUser={user} clans={clans} wallpaper={chatWallpaper} onWallpaperChange={updateWallpaper} theme={chatTheme} onThemeChange={updateChatTheme} onClose={() => setShowChatProfile(false)} onBlocked={() => { setShowChatProfile(false); setSelectedUser(null); setMessages([]); void loadConversations(); }} token={token} />}
              {activeMessage && <MessageActionsSheet message={activeMessage} canReport={String(activeMessage.sender?._id || activeMessage.sender) !== String(user?.id || user?._id)} onSelect={performMessageAction} onClose={() => setActiveMessage(null)} />}
              {forwardTarget && <ForwardMessageDialog conversations={conversations} onSelect={forwardMessageTo} onClose={() => setForwardTarget(null)} />}

            </>

          )}

        </div>

      </div>

      <audio ref={remoteAudioRef} autoPlay playsInline hidden />
      {audioCall?.mode === "video" && <VideoCallStage call={audioCall} self={user} localStream={localAudioStreamRef.current} remoteStream={remoteMediaStream} remoteVideoRef={remoteVideoRef} controls={callMediaControls} onToggleMicrophone={toggleCallMicrophone} onToggleCamera={toggleCallCamera} onEnd={() => void endCall(true)} error={callError} />}
      {audioCall && audioCall.mode !== "video" && <AudioCallStage call={audioCall} self={user} talkers={callTalkers} error={callError} onEnd={() => void endCall(true)} />}
      {incomingCall && !audioCall && <IncomingCallStage call={incomingCall} self={user} error={callError} onAccept={() => void acceptCall()} onDecline={() => void declineCall()} />}
      {!audioCall && !incomingCall && callError && <div className="call-error-toast" role="alert"><span>{callError}</span><button type="button" onClick={() => setCallError("")}>×</button></div>}
      {showCreateClan && <ClanCreateDialog token={token} onClose={() => setShowCreateClan(false)} onCreated={handleClanCreated} />}
      {showClanDiscovery && <ClanDiscoveryDialog token={token} onClose={() => setShowClanDiscovery(false)} onOpen={(clan) => { setShowClanDiscovery(false); openClan(clan); }} onJoined={() => getClans(token).then(setClans).catch(() => {})} />}
      {showEmojiLibrary && <div className="veloce-emoji-library-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowEmojiLibrary(false); }}><section className="veloce-emoji-library" role="dialog" aria-modal="true" aria-labelledby="emoji-library-title"><header><div><span>PLUS DE 200 IDÉES À EXPLORER</span><h2 id="emoji-library-title">Bibliothèque d’emojis</h2></div><button type="button" onClick={() => setShowEmojiLibrary(false)} aria-label="Fermer">×</button></header><label className="veloce-emoji-search">Trouver une idée<input autoFocus value={emojiSearch} onChange={(event) => setEmojiSearch(event.target.value)} placeholder="Écris un mot : amour, merci, rire…" /></label><div className="emoji-library-categories" role="tablist" aria-label="Catégories d’emojis">{EMOJI_CATEGORIES.map((category) => <button key={category} type="button" role="tab" aria-selected={emojiCategory === category} className={emojiCategory === category ? "active" : ""} onClick={() => setEmojiCategory(category)}>{category}</button>)}</div><div className="veloce-emoji-library-results">{matchingEmojis.map((entry) => <article className="emoji-library-result" key={`${entry.category}-${entry.label}`}><button type="button" className="emoji-library-insert" aria-label={`Insérer ${entry.label}`} onClick={() => { addComposerText(entry.emoji); setShowEmojiLibrary(false); }}><span>{entry.emoji}</span><strong>{entry.label}</strong><small>{entry.words.slice(0, 3).join(" · ")}</small></button><button type="button" className={`emoji-library-favorite${favoriteEmojis.includes(entry.emoji) ? " active" : ""}`} aria-label={favoriteEmojis.includes(entry.emoji) ? `Retirer ${entry.label} des favoris` : `Ajouter ${entry.label} aux favoris`} aria-pressed={favoriteEmojis.includes(entry.emoji)} onClick={() => setFavoriteEmojis((current) => current.includes(entry.emoji) ? current.filter((emoji) => emoji !== entry.emoji) : [...current, entry.emoji])}>★</button></article>)}{matchingEmojis.length === 0 && <p>Aucun emoji trouvé. Essaie un autre mot.</p>}</div></section></div>}

    </section>
  );
}

const CHAT_WALLPAPERS = [
  { id: "night", label: "Brume", swatch: "#eef1f2" },
  { id: "violet", label: "Sauge", swatch: "#edf4ef" },
  { id: "ocean", label: "Ardoise", swatch: "#edf1f4" },
  { id: "rose", label: "Lin", swatch: "#f4f1e9" },
];
const CHAT_THEMES = [
  { id: "violet", label: "Sauge", swatch: "linear-gradient(135deg,#18222d,#6e9380)" },
  { id: "ocean", label: "Ardoise", swatch: "linear-gradient(135deg,#24313d,#8292a0)" },
  { id: "rose", label: "Lin", swatch: "linear-gradient(135deg,#766b58,#c6b895)" },
  { id: "jade", label: "Forêt", swatch: "linear-gradient(135deg,#27483b,#8bb49c)" },
];

const CALL_EMOJIS = ["😀", "😎", "🥰", "😂", "😌", "🤗", "🦊", "🐼", "🐯", "🐨", "🦁", "🐸", "🐙", "🦋", "🐧", "🦄"];
const emojiForPerson = (person) => {
  const name = person?.username || person?.id || person?._id || "Veloce";
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return person?.emoji || person?.profileEmoji || CALL_EMOJIS[hash % CALL_EMOJIS.length];
};

function CallParticipant({ person, self = false, speaking = false, state = "" }) {
  return <div className={`audio-call-participant${speaking ? " is-speaking" : ""}`}>
    <div className="audio-call-emoji-wrap"><span className="audio-call-emoji" aria-label={`Emoji de ${person?.username || "participant"}`}>{emojiForPerson(person)}</span><span className="audio-call-reaction">{speaking ? "🎙️" : self ? "🎧" : "💬"}</span></div>
    <strong>{self ? `${person?.username || "Moi"} · toi` : (person?.username || "Contact")}</strong>
    <small>{state || (speaking ? "Parle maintenant" : "À l’écoute")}</small>
  </div>;
}

function AudioCallStage({ call, self, talkers, error, onEnd }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (call.state !== "active") return undefined;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [call.state]);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const label = call.state === "ringing" ? "Appel en cours…" : call.state === "active" ? clock : "Connexion audio…";
  return <div className="audio-call-overlay"><section className="audio-call-stage" role="dialog" aria-modal="true" aria-label={`Appel audio avec ${call.person?.username || "un contact"}`}>
    <header><span>APPEL AUDIO VELOCE</span><button type="button" onClick={onEnd} aria-label="Terminer l’appel">×</button></header>
    <div className="audio-call-status"><i className={call.state === "active" ? "connected" : ""} />{label}</div>
    <div className="audio-call-participants"><CallParticipant person={self} self speaking={talkers.local} state={talkers.local ? "Ta voix réagit" : "Ton micro est prêt"} /><span className="audio-call-link">↔</span><CallParticipant person={call.person} speaking={talkers.remote} state={talkers.remote ? "Sa voix réagit" : call.state === "ringing" ? "Ça sonne chez cette personne" : "En attente de sa voix"} /></div>
    {error && <p className="audio-call-error" role="alert">{error}</p>}
    <div className="audio-call-controls"><button className="audio-call-end" type="button" onClick={onEnd}><CallGlyph /> Raccrocher</button></div>
    <p className="audio-call-note">Les deux emojis s’animent au rythme des voix détectées par le micro.</p>
  </section></div>;
}

function VideoCallStage({ call, self, localStream, remoteStream, remoteVideoRef, controls, onToggleMicrophone, onToggleCamera, onEnd, error }) {
  const localVideoRef = useRef(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!localVideoRef.current) return;
    localVideoRef.current.srcObject = localStream || null;
    if (localStream) void localVideoRef.current.play().catch(() => {});
  }, [localStream]);
  useEffect(() => {
    if (!remoteVideoRef.current) return;
    remoteVideoRef.current.srcObject = remoteStream || null;
    if (remoteStream) void remoteVideoRef.current.play().catch(() => {});
  }, [remoteStream, remoteVideoRef]);
  useEffect(() => {
    if (call.state !== "active") return undefined;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [call.state]);

  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const label = call.state === "ringing" ? "Appel en cours…" : call.state === "active" ? clock : "Connexion vidéo…";
  const remoteHasVideo = remoteStream?.getVideoTracks?.().some((track) => track.readyState === "live");
  const remoteName = call.person?.username || "Contact";
  return <div className="audio-call-overlay video-call-overlay">
    <section className="video-call-stage" role="dialog" aria-modal="true" aria-label={`Appel vidéo avec ${remoteName}`}>
      <div className="video-call-remote">
        <video ref={remoteVideoRef} autoPlay playsInline muted aria-label={`Vidéo de ${remoteName}`} />
        {!remoteHasVideo && <div className="video-call-waiting"><span>{emojiForPerson(call.person)}</span><strong>{remoteName}</strong><small>{call.state === "ringing" ? "Sonnerie chez ton contact" : "En attente de l’image…"}</small></div>}
        <header className="video-call-topbar"><div><span>VELOCE · APPEL VIDÉO</span><strong>{remoteName}</strong></div><span className={`video-call-clock${call.state === "active" ? " connected" : ""}`}><i />{label}</span><button type="button" onClick={onEnd} aria-label="Terminer l’appel">×</button></header>
        <div className="video-call-local">
          <video ref={localVideoRef} autoPlay playsInline muted aria-label="Aperçu de ta caméra" />
          {controls.cameraOff && <div className="video-call-camera-off"><span>{emojiForPerson(self)}</span><small>Caméra coupée</small></div>}
          <strong>{self?.username || "Toi"}</strong>
        </div>
      </div>
      {error && <p className="video-call-error" role="alert">{error}</p>}
      <div className="video-call-controls">
        <button type="button" className={controls.microphoneMuted ? "is-off" : ""} aria-pressed={controls.microphoneMuted} onClick={onToggleMicrophone}><span>{controls.microphoneMuted ? "🔇" : "🎙️"}</span>{controls.microphoneMuted ? "Réactiver le micro" : "Couper le micro"}</button>
        <button type="button" className={controls.cameraOff ? "is-off" : ""} aria-pressed={controls.cameraOff} onClick={onToggleCamera}><span>{controls.cameraOff ? "🚫" : "📷"}</span>{controls.cameraOff ? "Réactiver la caméra" : "Couper la caméra"}</button>
        <button type="button" className="video-call-hangup" onClick={onEnd}><CallGlyph />Raccrocher</button>
      </div>
      <p className="video-call-note">Ton navigateur doit avoir l’autorisation d’utiliser le micro et la caméra.</p>
    </section>
  </div>;
}

function IncomingCallStage({ call, self, error, onAccept, onDecline }) {
  const isVideo = call.mode === "video";
  return <div className="audio-call-overlay"><section className={`audio-call-stage incoming${isVideo ? " incoming-video" : ""}`} role="dialog" aria-modal="true" aria-label={`Appel ${isVideo ? "vidéo" : "audio"} entrant de ${call.caller?.username || "un contact"}`}>
    <header><span>APPEL {isVideo ? "VIDÉO" : "AUDIO"} ENTRANT</span></header>
    <div className="audio-call-status"><i />Ça sonne dans ta messagerie</div>
    <div className="audio-call-participants"><CallParticipant person={self} self state="Tu reçois l’appel" /><span className="audio-call-link">↔</span><CallParticipant person={call.caller} state="T’appelle" /></div>
    {error && <p className="audio-call-error" role="alert">{error}</p>}
    <div className="audio-call-controls"><button className="audio-call-accept" type="button" onClick={onAccept}><CallGlyph /> Répondre</button><button className="audio-call-end" type="button" onClick={onDecline}>Refuser</button></div>
    <p className="audio-call-note">En répondant, ton navigateur demandera l’accès au {isVideo ? "micro et à la caméra" : "micro"}.</p>
  </section></div>;
}

function ChatProfileDialog({ person, currentUser, clans = [], wallpaper, onWallpaperChange, theme, onThemeChange, onClose, onBlocked, token }) {
  const [activeTab, setActiveTab] = useState("profil");
  const [profile, setProfile] = useState(person);
  const [relationship, setRelationship] = useState(() => localStorage.getItem(`veloce_contact_relation_${person._id}`) || "Ami(e)");
  const [chatSettings, setChatSettings] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`veloce_contact_settings_${person._id}`) || "{}"); }
    catch { return {}; }
  });
  const [copied, setCopied] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [followNotice, setFollowNotice] = useState("");
  const [following, setFollowing] = useState(false);
  const [followSaving, setFollowSaving] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityNotice, setSecurityNotice] = useState("");
  const [reportCategory, setReportCategory] = useState("harassment");
  const [reportDetails, setReportDetails] = useState("");
  const [temporaryType, setTemporaryType] = useState("conversation");
  const [temporaryDuration, setTemporaryDuration] = useState(24);
  const [temporaryClanId, setTemporaryClanId] = useState("");
  const manageableClans = clans.filter((clan) => {
    const currentId = String(currentUser?._id || currentUser?.id || "");
    const idOf = (value) => String(value?._id || value || "");
    return idOf(clan.owner) === currentId
      || (clan.administrators || []).some((item) => idOf(item) === currentId)
      || (clan.moderators || []).some((item) => idOf(item) === currentId)
      || (clan.rankAssignments || []).some((item) => idOf(item.user) === currentId && ["subchief", "envoy"].includes(item.role));
  });

  useEffect(() => {
    if (!temporaryClanId && manageableClans.length) setTemporaryClanId(String(manageableClans[0]._id));
  }, [manageableClans, temporaryClanId]);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/users/${person._id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.message || "Profil indisponible."); return data; })
      .then((data) => { if (active) { setProfile({ ...person, ...(data.user || data), stats: data.stats || data.user?.stats }); setFollowing(Boolean(data.isFollowing)); } })
      .catch((error) => { if (active) setProfileError(error.message); });
    return () => { active = false; };
  }, [person, token]);

  useEffect(() => {
    let active = true;
    getBlockedUsers(token).then((data) => {
      if (active) setIsBlocked((data.users || []).some((item) => String(item._id || item.id) === String(person._id || person.id)));
    }).catch(() => {});
    return () => { active = false; };
  }, [person._id, person.id, token]);

  const changeRelationship = (value) => {
    setRelationship(value);
    localStorage.setItem(`veloce_contact_relation_${person._id}`, value);
  };
  const changeSetting = (key, value) => {
    setChatSettings((current) => {
      const next = { ...current, [key]: value };
      localStorage.setItem(`veloce_contact_settings_${person._id}`, JSON.stringify(next));
      window.dispatchEvent(new Event("veloce:contact-settings"));
      return next;
    });
  };
  const copyProfileLink = async () => {
    const url = `${window.location.origin}/?profile=${encodeURIComponent(person._id)}`;
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setProfileError("Impossible de copier le lien sur cet appareil."); }
  };
  const changeFollow = async () => {
    try {
      setFollowSaving(true); setProfileError(""); setFollowNotice("");
      const result = await toggleUserFollow({ userId: person._id || person.id, token });
      setFollowing(Boolean(result.following));
      setProfile((current) => ({ ...current, stats: { ...current.stats, followersCount: Math.max(0, Number(current.stats?.followersCount || 0) + (result.following ? 1 : -1)) } }));
      setFollowNotice(result.following ? "Abonnement effectué · 0,5 Piz versé à cette personne." : "Tu ne suis plus cette personne.");
    } catch (error) {
      setProfileError(error.message || "Impossible de modifier cet abonnement.");
    } finally {
      setFollowSaving(false);
    }
  };

  const toggleBlock = async () => {
    if (!isBlocked && !window.confirm(`Bloquer @${profile.username || person.username} ? Cette personne ne pourra plus t’envoyer de messages.`)) return;
    try {
      setSecurityBusy(true); setProfileError(""); setSecurityNotice("");
      if (isBlocked) {
        await unblockUser({ token, userId: person._id || person.id });
        setIsBlocked(false);
        setSecurityNotice("Compte débloqué.");
      } else {
        await blockUser({ token, userId: person._id || person.id });
        setIsBlocked(true);
        setSecurityNotice("Compte bloqué. La conversation est fermée.");
        onBlocked?.();
      }
    } catch (error) {
      setProfileError(error.message || "Impossible de modifier le blocage.");
    } finally { setSecurityBusy(false); }
  };

  const sendWarning = async () => {
    if (!window.confirm(`Envoyer un rappel de respect à @${profile.username || person.username} ?`)) return;
    try {
      setSecurityBusy(true); setProfileError(""); setSecurityNotice("");
      await warnUser({ token, userId: person._id || person.id });
      setSecurityNotice("Avertissement envoyé. Tu peux en envoyer un par jour à cette personne.");
    } catch (error) { setProfileError(error.message || "Impossible d’envoyer cet avertissement."); }
    finally { setSecurityBusy(false); }
  };

  const submitProfileReport = async (event) => {
    event.preventDefault();
    try {
      setSecurityBusy(true); setProfileError(""); setSecurityNotice("");
      await reportUserProfile({ token, userId: person._id || person.id, category: reportCategory, details: reportDetails });
      setReportDetails("");
      setSecurityNotice("Signalement transmis à l’équipe de modération.");
    } catch (error) { setProfileError(error.message || "Impossible de transmettre ce signalement."); }
    finally { setSecurityBusy(false); }
  };

  const sendTemporaryInvitation = async (event) => {
    event.preventDefault();
    try {
      setSecurityBusy(true); setProfileError(""); setSecurityNotice("");
      await createTemporaryAccessInvitation({ token, userId: person._id || person.id, type: temporaryType, durationHours: Number(temporaryDuration), clanId: temporaryType === "clan" ? temporaryClanId : undefined });
      setSecurityNotice(`Invitation envoyée. Elle reste valable 72 h ; après acceptation, l’accès durera ${temporaryDuration} h.`);
    } catch (error) { setProfileError(error.message || "Impossible d’envoyer cette invitation."); }
    finally { setSecurityBusy(false); }
  };

  return (
    <div className="chat-profile-overlay chat-profile-overlay-page" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="chat-profile-dialog chat-profile-page" role="dialog" aria-modal="true" aria-label={`Profil de ${person.username}`}>
        <header><div><span>ESPACE CONTACT</span><h2>{profile.username || person.username}</h2></div><button type="button" onClick={onClose} aria-label="Fermer">×</button></header>
        <nav className="chat-profile-tabs" aria-label="Rubriques du contact">{[["profil", "Profil"], ["conversation", "Conversation"], ["securite", "Sécurité"], ["parametres", "Paramètres"]].map(([key, label]) => <button key={key} type="button" className={activeTab === key ? "active" : ""} onClick={() => setActiveTab(key)}>{label}</button>)}</nav>
        <div className="chat-profile-quick-actions" aria-label="Accès rapides du contact">
          <button type="button" onClick={() => setActiveTab("conversation")}><span aria-hidden="true">🎨</span> Fond et thème</button>
          <button type="button" onClick={() => setActiveTab("securite")}><span aria-hidden="true">🛡️</span> Bloquer / signaler</button>
        </div>
        {profileError && <p className="chat-profile-error" role="alert">{profileError}</p>}
        <label className="chat-favorite-toggle"><span>☆ Ajouter cette conversation aux favoris</span><input type="checkbox" checked={Boolean(chatSettings.favorite)} onChange={(event) => changeSetting("favorite", event.target.checked)} /></label>
        {activeTab === "profil" && <div className="chat-profile-content"><div className="chat-profile-hero"><span className="chat-profile-avatar">{profile.avatar ? <img src={profile.avatar} alt="" /> : emojiForPerson(profile)}</span><div><h3>{profile.username || person.username}</h3><small>@{profile.username || person.username}</small><p>{profile.bio || "Aucune biographie renseignée."}</p></div></div><div className="chat-profile-stats"><div><strong>{profile.stats?.followersCount ?? "—"}</strong><span>Abonnés</span></div><div><strong>{profile.stats?.followingCount ?? "—"}</strong><span>Abonnements</span></div><div><strong>{relationship}</strong><span>Ton lien</span></div></div><button type="button" className={`chat-follow-button ${following ? "following" : ""}`} onClick={() => void changeFollow()} disabled={followSaving}>{followSaving ? "Mise à jour…" : following ? "✓ Abonné(e) · Se désabonner" : "＋ S’abonner · 0,5 Piz"}</button>{followNotice && <p className="chat-follow-notice" role="status">{followNotice}</p>}<label className="chat-relation-field">Le lien qui vous unit<select value={relationship} onChange={(event) => changeRelationship(event.target.value)}>{["Ami(e)", "Famille", "Collègue", "Partenaire", "Connaissance", "Autre"].map((value) => <option key={value}>{value}</option>)}</select></label><button className="chat-copy-profile-link" type="button" onClick={copyProfileLink}>🔗 {copied ? "Lien copié" : "Copier le lien du profil"}</button></div>}
        {activeTab === "conversation" && <div className="chat-profile-content"><h3>Apparence de la conversation</h3><p>Le thème et le fond sont enregistrés sur cet appareil.</p><div className="chat-theme-options">{CHAT_THEMES.map((option) => <button key={option.id} type="button" className={theme === option.id ? "selected" : ""} onClick={() => onThemeChange(option.id)}><span style={{ background: option.swatch }} />{option.label}</button>)}</div><div className="chat-wallpaper-options">{CHAT_WALLPAPERS.map((option) => <button key={option.id} type="button" className={wallpaper === option.id ? "selected" : ""} onClick={() => onWallpaperChange(option.id)}><span style={{ background: option.swatch }} />Fond · {option.label}</button>)}</div><label className="chat-relation-field">Nom affiché dans ta messagerie<input value={chatSettings.nickname ?? profile.username ?? person.username ?? ""} onChange={(event) => changeSetting("nickname", event.target.value)} /></label><p className="chat-profile-hint">Le nom personnalisé et le fond restent privés sur cet appareil.</p></div>}
        {activeTab === "parametres" && <div className="chat-profile-content"><h3>Paramètres de ce contact</h3><label className="chat-setting-row"><span><strong>Mettre en sourdine</strong><small>Masquer les alertes de cette conversation</small></span><input type="checkbox" checked={Boolean(chatSettings.muted)} onChange={(event) => changeSetting("muted", event.target.checked)} /></label><label className="chat-setting-row"><span><strong>Épingler la conversation</strong><small>La garder en haut de ta liste</small></span><input type="checkbox" checked={Boolean(chatSettings.pinned)} onChange={(event) => changeSetting("pinned", event.target.checked)} /></label><label className="chat-relation-field">Relation<select value={relationship} onChange={(event) => changeRelationship(event.target.value)}>{["Ami(e)", "Famille", "Collègue", "Partenaire", "Connaissance", "Autre"].map((value) => <option key={value}>{value}</option>)}</select></label><p className="chat-profile-hint">Ces préférences sont locales à ton appareil.</p></div>}
        {activeTab === "securite" && <div className="chat-profile-content chat-security-content">
          <h3>Sécurité et accès temporaires</h3>
          <p>Bloque un compte, envoie un rappel ou transmets un signalement à l’équipe Veloce.</p>
          <div className="chat-security-actions"><button type="button" className={isBlocked ? "is-blocked" : ""} onClick={() => void toggleBlock()} disabled={securityBusy}>{isBlocked ? "Débloquer ce compte" : "Bloquer ce compte"}</button><button type="button" onClick={() => void sendWarning()} disabled={securityBusy || isBlocked}>Envoyer un avertissement</button></div>
          <form className="chat-report-form" onSubmit={submitProfileReport}><label>Signaler ce compte<select value={reportCategory} onChange={(event) => setReportCategory(event.target.value)}>{[["harassment", "Harcèlement"], ["spam", "Spam"], ["impersonation", "Usurpation d’identité"], ["inappropriate", "Comportement inapproprié"], ["other", "Autre"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={800} placeholder="Ajoute des détails utiles à la modération (facultatif)…" /><button type="submit" disabled={securityBusy || isBlocked}>Transmettre le signalement</button></form>
          <form className="temporary-access-form" onSubmit={sendTemporaryInvitation}><div><span>INVITATION À DURÉE LIMITÉE</span><h4>Proposer un accès temporaire</h4><p>L’invitation expire après 72 h si elle n’est pas acceptée. La durée d’accès commence à l’acceptation.</p></div><label>Type d’accès<select value={temporaryType} onChange={(event) => setTemporaryType(event.target.value)}><option value="conversation">Conversation privée</option><option value="clan" disabled={!manageableClans.length}>Accès à un clan {!manageableClans.length ? "(aucun clan administré)" : ""}</option></select></label>{temporaryType === "clan" && <label>Clan<select value={temporaryClanId} onChange={(event) => setTemporaryClanId(event.target.value)} required>{manageableClans.map((clan) => <option key={clan._id} value={clan._id}>{clan.name}</option>)}</select></label>}<label>Durée après acceptation<select value={temporaryDuration} onChange={(event) => setTemporaryDuration(Number(event.target.value))}>{[[1, "1 heure"], [6, "6 heures"], [24, "24 heures"], [72, "3 jours"], [168, "7 jours"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button type="submit" disabled={securityBusy || isBlocked || temporaryType === "clan" && !temporaryClanId}>{securityBusy ? "Traitement…" : "Envoyer l’invitation"}</button></form>
          {securityNotice && <p className="chat-security-notice" role="status">{securityNotice}</p>}
        </div>}
        <footer><button type="button" onClick={onClose}>Fermer</button></footer>
      </section>
    </div>
  );
}

function MessageActionsSheet({ message, canReport, onSelect, onClose }) {
  return (
    <div className="message-actions-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="message-actions-sheet" role="menu" aria-label="Actions du message">
        <div className="message-actions-grabber" />
        <p>{message.content || "Pièce jointe"}</p>
        <button type="button" role="menuitem" onClick={() => onSelect("reply")}>↩ <span>Répondre</span></button>
        <button type="button" role="menuitem" onClick={() => onSelect("copy")} disabled={!message.content}>▢ <span>Copier</span></button>
        <button type="button" role="menuitem" onClick={() => onSelect("forward")}>➤ <span>Envoyer à une personne</span></button>
        {canReport && <button type="button" role="menuitem" onClick={() => onSelect("report")}>⚑ <span>Signaler à la modération</span></button>}
        <button type="button" role="menuitem" className="message-action-delete" onClick={() => onSelect("delete")}>⌫ <span>Supprimer de ma boîte</span></button>
      </section>
    </div>
  );
}

function ForwardMessageDialog({ conversations, onSelect, onClose }) {
  return (
    <div className="chat-profile-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="chat-profile-dialog forward-message-dialog" role="dialog" aria-modal="true" aria-label="Envoyer le message">
        <header><div><span>PARTAGER</span><h2>Envoyer à…</h2></div><button type="button" onClick={onClose} aria-label="Fermer">×</button></header>
        <div className="forward-contact-list">{conversations.map(({ user: person }) => (
          <button key={person._id} type="button" onClick={() => onSelect(person)}>
            <span className="message-avatar">{person.avatar ? <img src={person.avatar} alt="" /> : person.username?.charAt(0).toUpperCase()}</span>
            <strong>{person.username}</strong><span>Envoyer</span>
          </button>
        ))}{conversations.length === 0 && <p>Aucune autre conversation disponible.</p>}</div>
      </section>
    </div>
  );
}


function ClanCreateDialog({ token, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const value = query.trim();
    if (!value) { setResults([]); return undefined; }
    let active = true;
    const timer = setTimeout(() => searchUsers({ q: value, token }).then((items) => { if (active) setResults(items); }).catch((requestError) => { if (active) setError(requestError.message); }), 300);
    return () => { active = false; clearTimeout(timer); };
  }, [query, token]);

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true); setError("");
      const clan = await createClan({ name, description, memberIds: selected, token });
      onCreated(clan);
    } catch (requestError) { setError(requestError.message || "Impossible de créer le clan."); }
    finally { setSaving(false); }
  };

  const visibleIds = results.map((person) => String(person.id || person._id)).filter(Boolean);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id));
  const toggleAllVisible = () => {
    setError("");
    if (!allVisibleSelected && new Set([...selected, ...visibleIds]).size > 99) {
      setError("Un clan peut compter au maximum 100 membres, chef compris. Retire d’abord des membres déjà sélectionnés.");
      return;
    }
    setSelected((current) => {
      if (allVisibleSelected) return current.filter((id) => !visibleIds.includes(id));
      return [...new Set([...current, ...visibleIds])].slice(0, 99);
    });
  };
  const toggleClanMember = (id) => {
    const memberId = String(id);
    setError("");
    if (selected.includes(memberId)) { setSelected((current) => current.filter((item) => item !== memberId)); return; }
    if (selected.length >= 99) { setError("Un clan peut compter au maximum 100 membres, chef compris."); return; }
    setSelected((current) => [...current, memberId]);
  };

  return <div className="clan-modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="clan-modal" onSubmit={submit}>
      <header><div><span>NOUVEL ESPACE PRIVÉ</span><h2>Créer un clan</h2></div><button type="button" onClick={onClose} aria-label="Fermer">×</button></header>
      <label>Nom du clan<input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Ex. Cercle de lecture" required /></label>
      <label>Description <small>(facultative)</small><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} placeholder="De quoi parle ce clan ?" /></label>
      <label>Inviter des membres<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un nom d’utilisateur" /></label>
      <div className="clan-selection-toolbar"><span>{selected.length} membre{selected.length === 1 ? "" : "s"} sélectionné{selected.length === 1 ? "" : "s"} · {selected.length + 1}/100 places</span>{visibleIds.length > 0 && <button type="button" onClick={toggleAllVisible}>{allVisibleSelected ? "Désélectionner les résultats" : `Tout cocher · ${visibleIds.length} résultats`}</button>}</div>
      <div className="clan-user-results">{results.map((person) => { const id = String(person.id || person._id); return <label key={id} className={`clan-user-option ${selected.includes(id) ? "selected" : ""}`}><input type="checkbox" checked={selected.includes(id)} onChange={() => toggleClanMember(id)} /><span className="message-avatar">{person.avatar ? <img src={person.avatar} alt="" /> : person.username?.charAt(0).toUpperCase()}</span><span><strong>{person.username}</strong><small>{person.bio || "Membre de Veloce"}</small></span></label>; })}{query.trim() && results.length === 0 && <p className="clan-search-empty">Aucun membre ne correspond à cette recherche.</p>}</div>
      {error && <p className="clan-form-error" role="alert">{error}</p>}
      <p className="clan-modal-note">Les messages du clan sont des enveloppes : seuls les destinataires choisis pourront les ouvrir.</p>
      <footer><button type="button" onClick={onClose}>Annuler</button><button type="submit" disabled={saving || !name.trim()}>{saving ? "Création…" : "Créer le clan"}</button></footer>
    </form>
  </div>;
}

function ClanRoom({ clan, token, user, onBack, onClanUpdated }) {
  const [memberSearch, setMemberSearch] = useState("");
  const [membersOpen, setMembersOpen] = useState(false);
  const [envelopes, setEnvelopes] = useState([]);
  const [loadingClan, setLoadingClan] = useState(true);
  const [text, setText] = useState("");
  const [recipientIds, setRecipientIds] = useState([]);
  const [signed, setSigned] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState([]);
  const [governanceOpen, setGovernanceOpen] = useState(false);
  const [clanHubOpen, setClanHubOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem(`veloce_clan_dark_${clan._id}`) === "true");
  const envelopeListRef = useRef(null);
  const myId = String(user?.id || user?._id || "");
  const members = (clan.members || []).filter((member) => String(member._id || member.id) !== myId);

  const refresh = async () => {
    try { setEnvelopes(await getClanMessages({ clanId: clan._id, token })); }
    catch (requestError) { setError(requestError.message || "Impossible de charger le clan."); }
    finally { setLoadingClan(false); }
  };
  useEffect(() => { refresh(); }, [clan._id, token]);
  useEffect(() => { localStorage.setItem(`veloce_clan_dark_${clan._id}`, String(darkMode)); }, [clan._id, darkMode]);
  useEffect(() => { if (envelopeListRef.current) envelopeListRef.current.scrollTop = envelopeListRef.current.scrollHeight; }, [envelopes]);

  const chooseReply = (envelope) => {
    const targets = envelope.replyTargets || [];
    setReplyTo(envelope);
    setRecipientIds(targets.length ? [String(targets[0]._id)] : []);
    setError("");
  };

  const openEnvelope = async (messageId) => {
    try {
      const opened = await openClanEnvelope({ clanId: clan._id, messageId, token });
      setEnvelopes((current) => current.map((item) => item._id === messageId ? opened : item));
    } catch (requestError) { setError(requestError.message || "Impossible d'ouvrir cette enveloppe."); }
  };

  const revealEnvelopeSender = async (messageId) => {
    try {
      const updated = await revealClanSender({ clanId: clan._id, messageId, token });
      setEnvelopes((current) => current.map((item) => item._id === messageId ? updated : item));
    } catch (requestError) {
      setError(requestError.message || "Impossible de révéler l’expéditeur.");
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if ((!text.trim() && !files.length) || !recipientIds.length) return;
    try {
      setSending(true); setError("");
      const sent = await sendClanEnvelope({ clanId: clan._id, content: text, files, recipientIds, signed, replyTo: replyTo?._id, token });
      setEnvelopes((current) => [...current, sent]);
      setText(""); setFiles([]); setRecipientIds([]); setReplyTo(null); setSigned(false);
    } catch (requestError) { setError(requestError.message || "Impossible d'envoyer l'enveloppe."); }
    finally { setSending(false); }
  };

  const selectableMembers = replyTo ? (replyTo.replyTargets || []).map((target) => ({ ...target, id: target._id })) : members;
  const selectableIds = selectableMembers.map((member) => String(member.id || member._id));
  const filteredSelectableMembers = selectableMembers.filter((member) => String(member.username || "").toLocaleLowerCase().includes(memberSearch.trim().toLocaleLowerCase()));
  const visibleSelectableMembers = filteredSelectableMembers.slice(0, 24);
  const everyoneSelected = selectableIds.length > 0 && selectableIds.every((id) => recipientIds.includes(id));
  const toggleAllRecipients = () => setRecipientIds((current) => everyoneSelected ? current.filter((id) => !selectableIds.includes(id)) : [...new Set([...current.filter((id) => selectableIds.includes(id)), ...selectableIds])]);
  const toggleRecipient = (id) => setRecipientIds((current) => current.includes(String(id)) ? current.filter((value) => value !== String(id)) : [...current, String(id)]);

  return <div className={`clan-room ${darkMode ? "clan-room-dark" : ""}`}>
    <header className="conversation-header clan-room-header"><button type="button" className="mobile-conversation-back" onClick={onBack} aria-label="Retour aux conversations">←</button><div className="clan-avatar">✉</div><div className="clan-room-title"><strong>{clan.name}</strong><small>Enveloppes privées · espace de coordination</small></div><button type="button" className="clan-member-count" onClick={() => setMembersOpen(true)} aria-label={`Voir les ${clan.memberCount || members.length} membres du clan`}><span>♙</span><strong>{Number(clan.memberCount || members.length || 1).toLocaleString("fr-FR")}</strong><small>membres</small></button><button className="clan-theme-toggle" type="button" onClick={() => setDarkMode((current) => !current)} aria-label={darkMode ? "Activer le mode clair" : "Activer le mode sombre"}>{darkMode ? "☀️" : "🌙"}</button><button className="clan-governance-open" type="button" onClick={() => setGovernanceOpen(true)}>⚖ Votes</button><button className="clan-hub-open" type="button" onClick={() => setClanHubOpen(true)}>✦ Gestion</button></header>
    <div className="clan-envelope-list" ref={envelopeListRef}>
      {loadingClan && <p className="messages-empty">Chargement des enveloppes…</p>}
      {!loadingClan && envelopes.length === 0 && <div className="clan-empty-state"><span>✉</span><strong>Un message privé au milieu du clan</strong><p>Écris à certains membres. Les autres ne verront qu’une enveloppe verrouillée.</p></div>}
      {envelopes.map((envelope) => <article className={`clan-envelope ${envelope.isOwn ? "clan-envelope-own" : ""} ${envelope.replyTo ? "clan-envelope-reply" : ""}`} key={envelope._id}>
        {envelope.replyTo && <small className="clan-reply-context">↳ Réponse à une enveloppe</small>}
        {(envelope.signed || envelope.senderRevealed) && envelope.sender?.username && <span className="clan-signature">{envelope.signed ? `Signé par ${envelope.sender.username}` : `Expéditeur révélé : @${envelope.sender.username}`}</span>}
        {envelope.opened ? <div className="clan-open-content"><span className="clan-open-stamp">✉</span>{envelope.content && <p>{envelope.content}</p>}{envelope.attachments?.map((file) => <PrivateAttachment key={file.fileId} attachment={file} token={token} />)}</div> : envelope.canOpen ? <button type="button" className="clan-open-button" onClick={() => openEnvelope(envelope._id)}><span>✉</span><strong>Ouvrir mon enveloppe</strong><small>Ce message t’a été adressé</small></button> : <div className="clan-locked-envelope" aria-label="Enveloppe verrouillée, non destinée à ce membre"><span>🔒</span><strong>Enveloppe verrouillée</strong><small>Le contenu est réservé à ses destinataires.</small></div>}
        <time>{new Date(envelope.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</time>
        {envelope.canRevealSender && <button type="button" className="clan-reply-button" onClick={() => revealEnvelopeSender(envelope._id)}>Révéler l’expéditeur · 5 Piz</button>}
        {envelope.canReply && <button type="button" className="clan-reply-button" onClick={() => chooseReply(envelope)}>Répondre dans une enveloppe</button>}
      </article>)}
    </div>
    {error && <p className="message-send-error" role="alert">{error}</p>}
    <form className="clan-composer" onSubmit={submit}>
      {replyTo && <div className="clan-replying"><span>Réponse à une enveloppe</span><button type="button" onClick={() => { setReplyTo(null); setRecipientIds([]); }}>Annuler</button></div>}
      <details className="clan-recipient-picker"><summary><span><strong>Choisir les destinataires</strong><small>{recipientIds.filter((id) => selectableIds.includes(id)).length} sélectionné{recipientIds.length === 1 ? "" : "s"} · {selectableMembers.length.toLocaleString("fr-FR")} membres</small></span><b>Afficher</b></summary>{selectableMembers.length > 0 ? <><div className="clan-recipient-controls"><input type="search" value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder="Rechercher un membre" aria-label="Rechercher un membre du clan" /><button type="button" className="clan-select-all" onClick={toggleAllRecipients}>{everyoneSelected ? "Tout désélectionner" : `Tout cocher · ${selectableMembers.length.toLocaleString("fr-FR")}`}</button></div><div className="clan-recipient-list">{visibleSelectableMembers.map((member) => { const id = String(member.id || member._id); return <label key={id}><input type="checkbox" checked={recipientIds.includes(id)} onChange={() => toggleRecipient(id)} />{member.avatar ? <img src={member.avatar} alt="" /> : <span className="clan-recipient-initial">{member.username?.charAt(0)?.toUpperCase() || "M"}</span>}<span>{member.username || "Membre"}</span></label>; })}{filteredSelectableMembers.length > visibleSelectableMembers.length && <small>{visibleSelectableMembers.length} affichés sur {filteredSelectableMembers.length}. Affine la recherche pour trouver la suite.</small>}{filteredSelectableMembers.length === 0 && <small>Aucun membre ne correspond à cette recherche.</small>}</div></> : <small>Ouvre une enveloppe pour pouvoir y répondre.</small>}</details>
      <label className="clan-attach-button">＋ Photo ou fichier<input type="file" multiple hidden accept="image/*,.pdf,.doc,.docx,.txt,.zip" onChange={(event) => { const chosen = Array.from(event.target.files || []); if (chosen.length + files.length > 4 || chosen.some((file) => file.size > 8 * 1024 * 1024)) { setError("Maximum 4 fichiers, 8 Mo chacun."); return; } setFiles((current) => [...current, ...chosen]); event.target.value = ""; }} /></label>
      {files.length > 0 && <div className="message-file-chips">{files.map((file, index) => <button type="button" key={`${file.name}-${index}`} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}>📎 {file.name} ×</button>)}</div>}
      <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={5000} placeholder="Écris un message à placer dans une enveloppe…" />
      <div className="clan-composer-footer"><label><input type="checkbox" checked={signed} onChange={(event) => setSigned(event.target.checked)} />Signer avec mon nom</label><button type="submit" disabled={sending || (!text.trim() && !files.length) || !recipientIds.length}>{sending ? "Envoi…" : "Placer dans une enveloppe"}</button></div>
    </form>
    {governanceOpen && <ClanGovernance clan={clan} token={token} user={user} darkMode={darkMode} onClanUpdated={onClanUpdated} onClose={() => setGovernanceOpen(false)} />}
    {clanHubOpen && <ClanManagementDialog clan={clan} token={token} user={user} onClanUpdated={onClanUpdated} onClose={() => setClanHubOpen(false)} />}
    {membersOpen && <ClanMemberDirectory clan={clan} members={members} onClose={() => setMembersOpen(false)} />}
  </div>;
}

function ClanMemberDirectory({ clan, members, onClose }) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const filtered = members.filter((member) => String(member.username || "").toLocaleLowerCase().includes(normalized));
  const shown = filtered.slice(0, 50);
  return <div className="clan-hub-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="clan-hub-dialog clan-member-directory" role="dialog" aria-modal="true" aria-label={`Membres de ${clan.name}`}>
    <header className="clan-hub-title"><div><span>COMMUNAUTÉ</span><h2>{clan.name}</h2><p>{Number(clan.memberCount || members.length || 1).toLocaleString("fr-FR")} membres · liste consultable sans encombrer la conversation</p></div><button type="button" onClick={onClose} aria-label="Fermer">×</button></header>
    <label className="clan-directory-search">⌕<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un membre" autoFocus /></label>
    <div className="clan-directory-list">{shown.map((member) => <article className="clan-directory-row" key={member._id || member.id}><span className="clan-directory-avatar">{member.avatar ? <img src={member.avatar} alt="" /> : String(member.username || "M").slice(0, 1).toUpperCase()}</span><strong>{member.username || "Membre"}</strong></article>)}{!shown.length && <p className="clan-hub-empty">Aucun membre trouvé.</p>}</div>
    {filtered.length > shown.length && <small className="clan-directory-count">{shown.length} membres affichés sur {filtered.length}. Précise la recherche pour affiner.</small>}
    <footer><button type="button" onClick={onClose}>Fermer</button></footer>
  </section></div>;
}

function ClanGovernance({ clan, token, user, darkMode, onClose, onClanUpdated }) {
  const [votes, setVotes] = useState([]); const [kind, setKind] = useState("leader"); const [title, setTitle] = useState(""); const [target, setTarget] = useState(""); const [candidates, setCandidates] = useState([]); const [inviteeIds, setInviteeIds] = useState([]); const [query, setQuery] = useState(""); const [results, setResults] = useState([]); const [error, setError] = useState(""); const [stakeAmount, setStakeAmount] = useState("1");
  const [localMembers, setLocalMembers] = useState(clan.members || []);
  const [localClan, setLocalClan] = useState(clan);
  const myId = String(user?.id || user?._id); const members = localMembers.filter((person) => String(person._id || person.id) !== myId);
  const chief = String(localClan.owner?._id || localClan.owner) === myId;
  const admins = localClan.administrators || [];
  const moderators = localClan.moderators || [];
  const knownMembers = new Set(localMembers.map((person) => String(person._id || person.id)));
  const inviteResults = results.filter((person) => {
    const id = String(person.id || person._id);
    return id !== myId && !knownMembers.has(id);
  });
  const inviteResultIds = inviteResults.map((person) => String(person.id || person._id));
  const allInviteesSelected = inviteResultIds.length > 0 && inviteResultIds.every((id) => inviteeIds.includes(id));
  const toggleAllInvitees = () => setInviteeIds((current) => allInviteesSelected
    ? current.filter((id) => !inviteResultIds.includes(id))
    : [...new Set([...current, ...inviteResultIds])]);
  const canInvite = chief || admins.some((id) => String(id?._id || id) === myId) || moderators.some((id) => String(id?._id || id) === myId);
  const memberRole = (person) => {
    const id = String(person._id || person.id);
    if (id === String(localClan.owner?._id || localClan.owner)) return "Chef";
    if (admins.some((item) => String(item?._id || item) === id)) return "Administrateur";
    if (moderators.some((item) => String(item?._id || item) === id)) return "Modérateur";
    return "Membre";
  };
  const memberSections = ["Chef", "Administrateur", "Modérateur", "Membre"].map((role) => ({
    role,
    members: localMembers.filter((person) => memberRole(person) === role).sort((a, b) => String(a.username || "").localeCompare(String(b.username || ""), "fr"))
  })).filter((section) => section.members.length);
  const refresh = () => Promise.all([getClanVotes({ clanId: clan._id, token }), getClans(token)]).then(([items, currentClans]) => { setVotes(items); const current = currentClans.find((item) => String(item._id) === String(clan._id)); if (current) { setLocalClan(current); setLocalMembers(current.members || []); onClanUpdated?.(current); } }).catch((e) => setError(e.message));
  useEffect(() => { refresh(); }, [clan._id, token]);
  useEffect(() => { const timer = setInterval(refresh, 30000); return () => clearInterval(timer); }, [clan._id, token]);
  useEffect(() => { const q = query.trim(); if (!q) { setResults([]); return; } const timer = setTimeout(() => searchUsers({ q, token }).then(setResults).catch(() => {}), 250); return () => clearTimeout(timer); }, [query, token]);
  const invite = async () => { try { const chosen = inviteResults.filter((person) => inviteeIds.includes(String(person.id || person._id))); if (!chosen.length) return; const updated = await addClanMembers({ clanId: clan._id, memberIds: chosen.map((p) => p.id || p._id), token }); setLocalMembers(updated.members || localMembers); setLocalClan(updated); onClanUpdated?.(updated); setInviteeIds([]); setQuery(""); setResults([]); setError("Les membres sélectionnés ont été ajoutés au clan."); } catch (e) { setError(e.message); } };
  const startVote = async (event) => { event.preventDefault(); try { const payload = kind === "leader" ? { title, kind, options: candidates.map((id) => { const person = localMembers.find((m) => String(m._id || m.id) === id); return { key: id, label: person?.username || "Membre" }; }) } : { title, kind, target }; await createClanVote({ clanId: clan._id, payload, token }); setTitle(""); setCandidates([]); await refresh(); } catch (e) { setError(e.message); } };
  const toggle = (id) => setCandidates((list) => list.includes(String(id)) ? list.filter((item) => item !== String(id)) : [...list, String(id)]);
  const toggleInvitee = (id) => setInviteeIds((list) => list.includes(String(id)) ? list.filter((item) => item !== String(id)) : [...list, String(id)]);
  return <div className={`clan-modal-overlay ${darkMode ? "clan-dark-modal-overlay" : ""}`}><section className={`clan-modal clan-governance-modal ${darkMode ? "clan-governance-dark" : ""}`}><header><div><span>DÉCISIONS COLLECTIVES</span><h2>Gouvernance du clan</h2></div><button type="button" onClick={onClose}>×</button></header>
    <div className="clan-rank-list"><div className="clan-member-roster-heading"><strong>Membres du clan</strong><span>{localMembers.length}/100</span></div><small>Les rôles sont regroupés pour retrouver rapidement les responsables et les membres.</small>{memberSections.map((section) => <section className="clan-member-section" key={section.role}><header><strong>{section.role}</strong><span>{section.members.length}</span></header>{section.members.map((person) => { const id = String(person._id || person.id); return <div className="clan-member-row" key={id}><span className="clan-member-avatar">{person.avatar ? <img src={person.avatar} alt="" /> : person.username?.charAt(0)?.toUpperCase() || "M"}</span><span className="clan-member-name">{person.username || "Membre"}</span>{id === myId && <small>Toi</small>}</div>; })}</section>)}</div>
    {canInvite && <div className="clan-invite-controls"><strong>Inviter des membres</strong><p>Recherche un nom, puis sélectionne une personne ou tout le résultat.</p><input placeholder="Rechercher un membre à ajouter" value={query} onChange={(e) => setQuery(e.target.value)} />{inviteResults.length > 0 && <div className="clan-invite-select-all"><span>{inviteeIds.filter((id) => inviteResultIds.includes(id)).length}/{inviteResults.length} sélectionnés</span><button type="button" onClick={toggleAllInvitees}>{allInviteesSelected ? "Tout désélectionner" : `Tout cocher · ${inviteResults.length}`}</button></div>}{inviteResults.map((p) => <label className="clan-invite-result" key={p.id || p._id}><input type="checkbox" checked={inviteeIds.includes(String(p.id || p._id))} onChange={() => toggleInvitee(p.id || p._id)} /><span className="clan-member-avatar">{p.avatar ? <img src={p.avatar} alt="" /> : p.username?.charAt(0)?.toUpperCase() || "M"}</span>{p.username}</label>)}{query.trim() && inviteResults.length === 0 && <small>Aucun nouveau membre à ajouter dans ces résultats.</small>}<button type="button" onClick={invite} disabled={!inviteResults.some((p) => inviteeIds.includes(String(p.id || p._id)))}>Ajouter les membres sélectionnés</button></div>}
    <form className="clan-vote-form" onSubmit={startVote}><strong>Proposer un vote anonyme</strong><input required maxLength={140} placeholder="Objet du vote" value={title} onChange={(e) => setTitle(e.target.value)} /><select value={kind} onChange={(e) => { setKind(e.target.value); setCandidates([]); }}><option value="leader">Élire un nouveau chef</option><option value="rank">Modifier le rang d’un membre</option></select>{kind === "rank" ? <select required value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Membre concerné</option>{members.filter((m) => String(m._id || m.id) !== String(clan.owner?._id || clan.owner)).map((m) => <option key={m._id || m.id} value={m._id || m.id}>{m.username}</option>)}</select> : <div className="clan-candidate-list">{localMembers.map((m) => <label key={m._id || m.id}><input type="checkbox" checked={candidates.includes(String(m._id || m.id))} onChange={() => toggle(m._id || m.id)} />{m.username}</label>)}</div>}<button disabled={!title.trim() || (kind === "leader" && candidates.length < 2) || (kind === "rank" && !target)}>Lancer le vote (72 h)</button></form>
    <div className="clan-vote-list"><strong>Votes anonymes pondérés par Piz</strong>{votes.map((vote) => <article key={vote._id}><h3>{vote.title}</h3>{vote.status === "open" && !vote.hasVoted && <label className="clan-vote-stake">Piz déployés · 1 Piz = 1 voix<input type="number" min="0.01" max="100000" step="0.01" value={stakeAmount} onChange={(event) => setStakeAmount(event.target.value)} /></label>}{vote.options.map((option) => <div className="clan-vote-option" key={option.key}><span>{option.label} · {Number(option.votes).toLocaleString("fr-FR")} Piz de poids</span>{vote.status === "open" && !vote.hasVoted && <button onClick={() => castClanVote({ clanId: clan._id, voteId: vote._id, option: option.key, amount: Number(stakeAmount), token }).then(refresh).catch((e) => setError(e.message))}>Déployer</button>}</div>)}<small>{vote.status === "open" ? `Ouvert jusqu’au ${new Date(vote.closesAt).toLocaleString("fr-FR")}` : vote.result === "no-majority" ? "Clos : aucun candidat élu, les Piz ont été rendus" : `Résultat validé · ${Number(vote.totalPizStaked).toLocaleString("fr-FR")} Piz engagés`}</small>{vote.status === "open" && vote.hasVoted && <small>Ton poids de vote est enregistré. Le choix individuel reste privé.</small>}</article>)}</div>
    {error && <p className="clan-form-error">{error}</p>}<footer><button type="button" onClick={onClose}>Fermer</button></footer></section></div>;
}

function ClanDiscoveryDialog({ token, onClose, onOpen, onJoined }) {
  const [clans, setClans] = useState([]); const [docs, setDocs] = useState([]); const [tab, setTab] = useState("clans"); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const refresh = () => Promise.all([discoverClans(token), getClanKnowledge(token)]).then(([found, knowledge]) => { setClans(found); setDocs(knowledge); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  useEffect(() => { void refresh(); }, [token]);
  const join = async (clan) => { try { const result = await requestToJoinClan({ clanId: clan._id, token }); setError(result.message || "Demande envoyée."); onJoined?.(); await refresh(); } catch (e) { setError(e.message); } };
  const buy = async (doc) => { try { const unlocked = await purchaseClanKnowledge({ documentId: doc._id, token }); setDocs((current) => current.map((item) => item._id === doc._id ? unlocked : item)); setError("Document débloqué."); } catch (e) { setError(e.message); } };
  return <div className="clan-hub-backdrop"><section className="clan-hub-dialog clan-discovery-dialog" role="dialog" aria-modal="true" aria-label="Découvrir les clans">
    <header className="clan-hub-title"><div><span>COMMUNAUTÉS VELOCE</span><h2>Découvrir un clan</h2><p>Les clans sont proposés selon leurs notes, leur activité récente et les connaissances partagées.</p></div><button type="button" onClick={onClose} aria-label="Fermer">×</button></header>
    <nav className="clan-hub-tabs"><button type="button" className={tab === "clans" ? "active" : ""} onClick={() => setTab("clans")}>Clans à rejoindre</button><button type="button" className={tab === "savoirs" ? "active" : ""} onClick={() => setTab("savoirs")}>Savoirs des clans · {docs.length}</button></nav>
    {loading ? <p className="clan-hub-empty">Chargement…</p> : tab === "clans" ? <div className="clan-discovery-list">{clans.map((clan) => <article className="clan-discovery-card" key={clan._id}>
      <div className="clan-discovery-mark">✦</div><div className="clan-discovery-main"><div className="clan-discovery-name"><h3>{clan.name}</h3><span>★ {clan.rating ? clan.rating.toFixed(1) : "Nouveau"}{clan.ratingCount ? ` · ${clan.ratingCount} notes` : ""}</span></div><p>{clan.description || "Ce clan n’a pas encore ajouté de présentation."}</p><div className="clan-discovery-stats"><span>♙ {clan.memberCount} membres</span><span>↗ {clan.activity30Days} actions / 30 j</span><span>▣ {clan.knowledgeCount} savoirs · {clan.knowledgePurchases} accès</span><span>{clan.membershipPolicy === "open" ? "Adhésion ouverte" : "Sur autorisation"}</span></div></div>
      <div className="clan-discovery-actions">{clan.isMember ? <button type="button" onClick={() => onOpen?.(clan)}>Ouvrir</button> : clan.hasPendingRequest ? <button type="button" disabled>Demande envoyée</button> : <button type="button" onClick={() => void join(clan)}>{clan.membershipPolicy === "open" ? "Rejoindre" : "Demander l’accès"}</button>}<small>Indice {clan.recommendationScore}</small></div>
    </article>)}{!clans.length && <p className="clan-hub-empty">Aucun clan à proposer pour le moment.</p>}</div> : <div className="clan-discovery-list">{docs.map((doc) => <article className="clan-hub-document" key={doc._id}><div><b>{doc.title}</b><small>{doc.clan?.name} · {doc.summary}</small><small>{Number(doc.price).toLocaleString("fr-FR")} Piz · {doc.purchaseCount} accès</small></div>{doc.unlocked ? <details><summary>Lire le document</summary><p>{doc.content}</p></details> : <button type="button" onClick={() => void buy(doc)}>Débloquer · {Number(doc.price).toLocaleString("fr-FR")} Piz</button>}</article>)}{!docs.length && <p className="clan-hub-empty">Les clans n’ont pas encore publié de document.</p>}</div>}
    {error && <p className="clan-hub-feedback" role="status">{error}</p>}<footer><button type="button" onClick={onClose}>Fermer</button></footer>
  </section></div>;
}

function ClanManagementDialog({ clan, token, user, onClose, onClanUpdated }) {
  const contributionOperationRef = useRef(""); const distributionBatchRef = useRef("");
  const [tab, setTab] = useState("pilotage"); const [localClan, setLocalClan] = useState(clan); const [members, setMembers] = useState(clan.members || []); const [requests, setRequests] = useState([]); const [docs, setDocs] = useState([]); const [assistantKnowledge, setAssistantKnowledge] = useState([]); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [policy, setPolicy] = useState(clan.membershipPolicy || "approval"); const [strategy, setStrategy] = useState(clan.strategy || ""); const [policyText, setPolicyText] = useState(clan.policyText || ""); const [caps, setCaps] = useState({ chef: 0, subchief: 0, secretary: 0, envoy: 0, member: 0, ...(clan.contributionCaps || {}) });
  const [docTitle, setDocTitle] = useState(""); const [docSummary, setDocSummary] = useState(""); const [docContent, setDocContent] = useState(""); const [docPrice, setDocPrice] = useState("1"); const [assistantTopic, setAssistantTopic] = useState(""); const [assistantTitle, setAssistantTitle] = useState(""); const [assistantSummary, setAssistantSummary] = useState(""); const [assistantContent, setAssistantContent] = useState(""); const [contribution, setContribution] = useState(""); const [distribution, setDistribution] = useState({}); const [rating, setRating] = useState(5); const [review, setReview] = useState("");
  const myId = String(user?.id || user?._id || ""); const chief = String(localClan.owner?._id || localClan.owner) === myId; const myRole = (localClan.rankAssignments || []).find((item) => String(item.user?._id || item.user) === myId)?.role || "member"; const manager = chief || myRole === "subchief" || (localClan.administrators || []).some((item) => String(item?._id || item) === myId); const canPublish = manager || myRole === "secretary";
  const read = async () => {
    try {
      const [currentClans, knowledge, assistantItems] = await Promise.all([getClans(token), getClanKnowledge(token, clan._id), getClanAssistantKnowledge({ clanId: clan._id, token })]);
      const current = currentClans.find((item) => String(item._id) === String(clan._id)) || clan;
      setLocalClan(current); setMembers(current.members || []); setPolicy(current.membershipPolicy || "approval"); setStrategy(current.strategy || ""); setPolicyText(current.policyText || ""); setCaps({ chef: 0, subchief: 0, secretary: 0, envoy: 0, member: 0, ...(current.contributionCaps || {}) }); setDocs(knowledge); setAssistantKnowledge(assistantItems); onClanUpdated?.(current);
      if (chief || myRole === "subchief" || (current.administrators || []).some((item) => String(item?._id || item) === myId)) setRequests(await getClanMembershipRequests({ clanId: clan._id, token }));
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { void read(); }, [clan._id, token]);
  const act = async (callback, success = "Modifications enregistrées.") => { setError(""); setNotice(""); try { const result = await callback(); if (result?.membershipPolicy) setLocalClan((current) => ({ ...current, ...result })); setNotice(result?.message || success); await read(); return result; } catch (e) { setError(e.message); return null; } };
  const saveSettings = (event) => { event.preventDefault(); void act(() => updateClanSettings({ clanId: clan._id, token, payload: { membershipPolicy: policy, strategy, policyText, contributionCaps: caps } })); };
  const changeRole = (userId, role) => void act(async () => { const rankAssignments = await assignClanRole({ clanId: clan._id, userId, role, token }); setLocalClan((current) => ({ ...current, rankAssignments })); return { message: "Rôle mis à jour." }; });
  const reviewRequest = (userId, decision) => void act(() => reviewClanMembershipRequest({ clanId: clan._id, userId, decision, token }), decision === "approve" ? "Membre accepté." : "Demande refusée.");
  const publish = (event) => { event.preventDefault(); void act(async () => { const created = await createClanKnowledge({ clanId: clan._id, token, payload: { title: docTitle, summary: docSummary, content: docContent, price: Number(docPrice) } }); setDocTitle(""); setDocSummary(""); setDocContent(""); return { message: `« ${created.title} » est publié.` }; }); };
  const publishForAssistant = (event) => { event.preventDefault(); void act(async () => { const created = await publishClanAssistantKnowledge({ clanId: clan._id, token, payload: { topic: assistantTopic, title: assistantTitle, summary: assistantSummary, content: assistantContent } }); setAssistantTopic(""); setAssistantTitle(""); setAssistantSummary(""); setAssistantContent(""); return { message: `« ${created.title} » est disponible pour les recherches d’idées.` }; }); };
  const buy = (doc) => void act(() => purchaseClanKnowledge({ documentId: doc._id, token }), "Document débloqué.");
  const contribute = (event) => { event.preventDefault(); if (!contributionOperationRef.current) contributionOperationRef.current = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`; void act(() => contributeToClan({ clanId: clan._id, amount: Number(contribution), operationId: contributionOperationRef.current, token }), "Contribution versée à la trésorerie.").then((result) => { if (result) { setContribution(""); contributionOperationRef.current = ""; } }); };
  const share = (event) => { event.preventDefault(); const payouts = members.map((person) => ({ userId: String(person._id || person.id), amount: Number(distribution[String(person._id || person.id)] || 0) })).filter((item) => item.amount > 0); if (!distributionBatchRef.current) distributionBatchRef.current = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`; void act(() => distributeClanRevenue({ clanId: clan._id, payouts, batchId: distributionBatchRef.current, token }), "Partage des revenus effectué.").then((result) => { if (result) { setDistribution({}); distributionBatchRef.current = ""; } }); };
  const submitRating = (event) => { event.preventDefault(); void act(() => rateClan({ clanId: clan._id, rating, review, token }), "Merci, ta note a été prise en compte."); };
  const currentRank = chief ? "chef" : myRole; const currentCap = Number(localClan.contributionCaps?.[currentRank] || 0); const balance = Number(localClan.treasuryPiz || 0);
  return <div className="clan-hub-backdrop"><section className="clan-hub-dialog clan-management-dialog" role="dialog" aria-modal="true" aria-label={`Gestion du clan ${clan.name}`}>
    <header className="clan-hub-title"><div><span>ESPACE DE PILOTAGE · {clan.name}</span><h2>Organisation du clan</h2><p>Définis le cap, les responsables, l’accès et la circulation des revenus.</p></div><button type="button" onClick={onClose} aria-label="Fermer">×</button></header>
    <nav className="clan-hub-tabs">{[["pilotage", "Pilotage"], ["equipe", "Équipe"], ["savoirs", "Savoirs payants"], ["assistant", "Assistant IA"], ["tresorerie", "Trésorerie"], ["note", "Notation"]].map(([key, label]) => <button type="button" className={tab === key ? "active" : ""} key={key} onClick={() => setTab(key)}>{label}</button>)}</nav>
    <div className="clan-hub-content">
      {tab === "pilotage" && <form className="clan-hub-section" onSubmit={saveSettings}><h3>Cap et règles de participation</h3><label>Accès au clan<select value={policy} onChange={(event) => setPolicy(event.target.value)} disabled={!manager}><option value="open">Ouvert à tous</option><option value="approval">Sur autorisation</option></select></label><label>Stratégie du chef<textarea value={strategy} onChange={(event) => setStrategy(event.target.value)} maxLength={2000} placeholder="Priorités, objectifs et organisation…" disabled={!manager} /></label><label>Politique du clan<textarea value={policyText} onChange={(event) => setPolicyText(event.target.value)} maxLength={3000} placeholder="Règles communes et engagements des membres…" disabled={!manager} /></label><h4>Plafond de contribution par rang · Piz par versement</h4><div className="clan-hub-cap-grid">{[["chef", "Chef"], ["subchief", "Sous-chef"], ["secretary", "Secrétaire"], ["envoy", "Envoyé spécial"], ["member", "Membre"]].map(([key, label]) => <label key={key}>{label}<input type="number" min="0" max="100000" step="0.01" value={caps[key] || 0} disabled={!manager} onChange={(event) => setCaps((current) => ({ ...current, [key]: Number(event.target.value) }))} /></label>)}</div><small>Un plafond à 0 désactive les contributions de ce rang. Le plafond s’applique à chaque versement volontaire.</small>{manager && <button className="clan-hub-primary" type="submit">Enregistrer les règles</button>}</form>}
      {tab === "equipe" && <div className="clan-hub-section"><h3>Responsabilités et adhésions</h3><p className="clan-hub-muted">Le chef nomme le sous-chef, le secrétaire et l’envoyé spécial. Les votes existants restent dans l’onglet « Votes ».</p>{members.map((person) => { const memberId = String(person._id || person.id); const assigned = (localClan.rankAssignments || []).find((item) => String(item.user?._id || item.user) === memberId)?.role || "member"; return <div className="clan-hub-member" key={memberId}><span className="clan-member-avatar">{person.avatar ? <img src={person.avatar} alt="" /> : person.username?.charAt(0)?.toUpperCase() || "M"}</span><strong>{person.username || "Membre"}{memberId === myId && <small> · Toi</small>}</strong>{memberId === String(localClan.owner?._id || localClan.owner) ? <b>Chef</b> : chief ? <select value={assigned} onChange={(event) => changeRole(memberId, event.target.value)}><option value="member">Membre</option><option value="subchief">Sous-chef</option><option value="secretary">Secrétaire</option><option value="envoy">Envoyé spécial</option></select> : <b>{assigned === "subchief" ? "Sous-chef" : assigned === "secretary" ? "Secrétaire" : assigned === "envoy" ? "Envoyé spécial" : "Membre"}</b>}</div>; })}{requests.length > 0 && <section className="clan-hub-requests"><h4>Demandes en attente · {requests.length}</h4>{requests.map((item) => <div className="clan-hub-request" key={String(item.user?._id || item.user)}><span>{item.user?.username || "Utilisateur"}</span><button type="button" onClick={() => reviewRequest(item.user?._id || item.user, "approve")}>Accepter</button><button type="button" className="quiet" onClick={() => reviewRequest(item.user?._id || item.user, "reject")}>Refuser</button></div>)}</section>}</div>}
      {tab === "savoirs" && <div className="clan-hub-section"><h3>Bibliothèque du clan</h3><p className="clan-hub-muted">Les documents utiles aux utilisateurs de Veloce sont visibles dans la découverte. Leur auteur choisit le prix ; le paiement alimente la trésorerie du clan.</p>{canPublish && <form className="clan-hub-publish" onSubmit={publish}><h4>Publier un document payant</h4><input required maxLength={120} placeholder="Titre du document" value={docTitle} onChange={(event) => setDocTitle(event.target.value)} /><input required maxLength={500} placeholder="Résumé visible avant achat" value={docSummary} onChange={(event) => setDocSummary(event.target.value)} /><textarea required maxLength={20000} placeholder="Contenu complet, verrouillé jusqu’à l’achat" value={docContent} onChange={(event) => setDocContent(event.target.value)} /><label>Prix demandé · Piz<input required type="number" min="0.01" max="100000" step="0.01" value={docPrice} onChange={(event) => setDocPrice(event.target.value)} /></label><button className="clan-hub-primary">Publier dans la bibliothèque</button></form>}{docs.map((doc) => <article className="clan-hub-document" key={doc._id}><div><b>{doc.title}</b><small>{doc.summary}</small><small>{Number(doc.price).toLocaleString("fr-FR")} Piz · {doc.purchaseCount} accès</small></div>{doc.unlocked ? <details><summary>Lire le document</summary><p>{doc.content}</p></details> : <button type="button" onClick={() => buy(doc)}>Débloquer · {Number(doc.price).toLocaleString("fr-FR")} Piz</button>}</article>)}{docs.length === 0 && <p className="clan-hub-empty">Aucun document publié dans ce clan pour le moment.</p>}</div>}
      {tab === "assistant" && <div className="clan-hub-section"><h3>Sources pour l’assistant Veloce</h3><p className="clan-hub-muted">Déposez ici des informations classées par thème. L’assistant les proposera en privé aux membres abonnés qui suivent ces sujets. Une recherche réussie rémunère les clans sources en Piz depuis le fonds des abonnements.</p>{canPublish && <form className="clan-hub-publish" onSubmit={publishForAssistant}><h4>Ajouter une information thématique</h4><input required maxLength={80} placeholder="Thème · technologie, agriculture, santé…" value={assistantTopic} onChange={(event) => setAssistantTopic(event.target.value)} /><input required maxLength={160} placeholder="Titre" value={assistantTitle} onChange={(event) => setAssistantTitle(event.target.value)} /><input required maxLength={500} placeholder="Résumé pour aider au classement" value={assistantSummary} onChange={(event) => setAssistantSummary(event.target.value)} /><textarea required maxLength={12000} placeholder="Information, explication ou piste documentée" value={assistantContent} onChange={(event) => setAssistantContent(event.target.value)} /><button className="clan-hub-primary">Déposer pour l’assistant</button></form>}{assistantKnowledge.map((item) => <article className="clan-hub-document" key={item._id}><div><b>{item.title}</b><small>{item.topic} · {item.summary}</small><small>Déposé par @{item.author?.username || "membre"} · {item.usageCount || 0} utilisations</small></div><details><summary>Voir la contribution</summary><p>{item.content}</p></details></article>)}{assistantKnowledge.length === 0 && <p className="clan-hub-empty">Aucune information déposée dans cet espace pour le moment.</p>}</div>}
      {tab === "tresorerie" && <div className="clan-hub-section"><div className="clan-hub-treasury"><span>TRÉSORERIE DU CLAN</span><strong>{balance.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} <small>Piz</small></strong><p>Les ventes de documents et les contributions alimentent ce solde.</p></div>{currentCap > 0 && <form className="clan-hub-inline-form" onSubmit={contribute}><label>Contribuer volontairement · plafond {currentCap} Piz<input type="number" min="0.01" max={currentCap} step="0.01" required value={contribution} onChange={(event) => setContribution(event.target.value)} /></label><button className="clan-hub-primary">Verser à la trésorerie</button></form>}{manager && <form className="clan-hub-distribution" onSubmit={share}><h3>Partager les revenus avec les membres</h3><p className="clan-hub-muted">Le chef et le sous-chef décident librement des montants. Chaque paiement est débité de la trésorerie du clan.</p>{members.map((person) => { const memberId = String(person._id || person.id); return <label key={memberId}><span>{person.username || "Membre"}</span><input type="number" min="0" max="100000" step="0.01" placeholder="0 Piz" value={distribution[memberId] || ""} onChange={(event) => setDistribution((current) => ({ ...current, [memberId]: event.target.value }))} /></label>; })}<button className="clan-hub-primary" disabled={!Object.values(distribution).some((value) => Number(value) > 0)}>Valider le partage</button></form>}</div>}
      {tab === "note" && <form className="clan-hub-section clan-hub-rating" onSubmit={submitRating}><h3>Évaluer l’expérience du clan</h3><p className="clan-hub-muted">La note des membres aide les personnes qui cherchent une communauté à comparer les clans.</p><div className="clan-hub-stars" role="group" aria-label="Note sur cinq">{[1, 2, 3, 4, 5].map((value) => <button type="button" aria-label={`${value} sur 5`} className={value <= rating ? "selected" : ""} key={value} onClick={() => setRating(value)}>★</button>)}</div><label>Ton retour<textarea maxLength={500} value={review} onChange={(event) => setReview(event.target.value)} placeholder="Partage ce qui fonctionne bien et ce qui peut progresser…" /></label><button className="clan-hub-primary">Publier ma note</button></form>}
      {error && <p className="clan-hub-feedback error" role="alert">{error}</p>}{notice && <p className="clan-hub-feedback" role="status">{notice}</p>}
    </div><footer><button type="button" onClick={onClose}>Fermer</button></footer>
  </section></div>;
}

function PrivateAttachment({ attachment, token }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true; let objectUrl = "";
    fetch(`${API_BASE_URL.replace(/\/api$/, "")}${attachment.url}`, { headers: { Authorization: `Bearer ${token}` } }).then((response) => { if (!response.ok) throw new Error("Fichier indisponible"); return response.blob(); }).then((blob) => { objectUrl = URL.createObjectURL(blob); if (active) setSrc(objectUrl); }).catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [attachment.url, token]);
  if (!src) return <span className="private-file-link">📎 {attachment.originalName} · Chargement…</span>;
  return attachment.mimetype?.startsWith("image/") ? <img className="private-message-image" src={src} alt={attachment.originalName} /> : <a className="private-file-link" href={src} download={attachment.originalName}>📎 {attachment.originalName} · Télécharger</a>;
}

export default Messages;
