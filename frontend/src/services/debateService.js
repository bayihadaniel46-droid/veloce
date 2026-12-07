import { API_BASE_URL } from "../config";

const debateRequest = async (path, token, options = {}) => {
  const response = await fetch(`${API_BASE_URL}/debates${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Impossible de mettre à jour le débat.");
  return data;
};

export const getDebates = (token) => debateRequest("/", token);
export const getDebate = ({ debateId, token }) => debateRequest(`/${encodeURIComponent(debateId)}`, token);
export const createDebate = ({ payload, token }) => debateRequest("/", token, { method: "POST", body: JSON.stringify(payload) });
export const joinDebate = ({ debateId, sticker, allowTranscription = false, token }) => debateRequest(`/${encodeURIComponent(debateId)}/join`, token, { method: "POST", body: JSON.stringify({ sticker, allowTranscription }) });
export const updateDebatePresence = ({ debateId, sticker, left = false, token }) => debateRequest(`/${encodeURIComponent(debateId)}/presence`, token, { method: "PATCH", body: JSON.stringify({ sticker, left }) });
export const updateDebateStatus = ({ debateId, action, token }) => debateRequest(`/${encodeURIComponent(debateId)}/status`, token, { method: "POST", body: JSON.stringify({ action }) });
export const toggleDebateReaction = ({ debateId, token }) => debateRequest(`/${encodeURIComponent(debateId)}/reaction`, token, { method: "POST" });
export const sendDebateQuestion = ({ debateId, content, token }) => debateRequest(`/${encodeURIComponent(debateId)}/questions`, token, { method: "POST", body: JSON.stringify({ content }) });
export const saveDebateTranscript = ({ debateId, transcript, token }) => debateRequest(`/${encodeURIComponent(debateId)}/transcripts`, token, { method: "POST", body: JSON.stringify(transcript) });
