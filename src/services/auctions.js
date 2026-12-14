import { apiClient } from "./apiClient";

export const auctionsApi = {
  list: () => apiClient.get("/auctions").then((r) => r.data),
  listJoined: () => apiClient.get("/auctions/joined").then((r) => r.data),
  get: (id) => apiClient.get(`/auctions/${id}`).then((r) => r.data),
  create: (input) => apiClient.post("/auctions", input).then((r) => r.data),
  update: (id, input) => apiClient.patch(`/auctions/${id}`, input).then((r) => r.data),
  publish: (id) => apiClient.post(`/auctions/${id}/publish`).then((r) => r.data),
  start: (id) => apiClient.post(`/auctions/${id}/start`).then((r) => r.data),
  pause: (id) => apiClient.post(`/auctions/${id}/pause`).then((r) => r.data),
  resume: (id) => apiClient.post(`/auctions/${id}/resume`).then((r) => r.data),
  end: (id) => apiClient.post(`/auctions/${id}/end`).then((r) => r.data),
  results: (id) => apiClient.get(`/auctions/${id}/results`).then((r) => r.data),

  joinAsLeader: (teamJoinCode) =>
    apiClient.post("/auctions/join-as-leader", { teamJoinCode }).then((r) => r.data),
  joinAsViewer: (viewerJoinCode) =>
    apiClient.post("/auctions/join-as-viewer", { viewerJoinCode }).then((r) => r.data),

  listTeams: (auctionId) => apiClient.get(`/auctions/${auctionId}/teams`).then((r) => r.data),
  createTeam: (auctionId, input) => apiClient.post(`/auctions/${auctionId}/teams`, input).then((r) => r.data),

  listPlayers: (auctionId) => apiClient.get(`/auctions/${auctionId}/players`, { params: { pageSize: 500 } }).then((r) => r.data),
  createPlayer: (auctionId, input) => apiClient.post(`/auctions/${auctionId}/players`, input).then((r) => r.data),

  // Roster redesign: generate blank slots, organizer roster view, player join, edit slot.
  generateSlots: (auctionId, count) =>
    apiClient.post(`/auctions/${auctionId}/players/generate`, { count }).then((r) => r.data),
  roster: (auctionId) => apiClient.get(`/auctions/${auctionId}/players/roster`).then((r) => r.data),
  joinAsPlayer: (claimCode) => apiClient.post("/auctions/join-as-player", { claimCode }).then((r) => r.data),
  updatePlayer: (playerId, input) => apiClient.patch(`/players/${playerId}`, input).then((r) => r.data),
  removePlayer: (playerId) => apiClient.delete(`/players/${playerId}`).then((r) => r.data),
  importPlayersPreview: (auctionId, file) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiClient
      .post(`/auctions/${auctionId}/players/import-preview`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },
  importPlayersConfirm: (auctionId, players, publish = true) =>
    apiClient.post(`/auctions/${auctionId}/players/import-confirm`, { players, publish }).then((r) => r.data),

  nextPlayer: (auctionId, playerId) =>
    apiClient.post(`/auctions/${auctionId}/next-player`, playerId ? { playerId } : {}).then((r) => r.data),
  bidHistory: (auctionId) => apiClient.get(`/auctions/${auctionId}/bids`).then((r) => r.data),
};
