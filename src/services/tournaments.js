import { apiClient } from "./apiClient";

export const tournamentsApi = {
  byAuction: (auctionId) => apiClient.get(`/tournaments/by-auction/${auctionId}`).then((r) => r.data),
  get: (id) => apiClient.get(`/tournaments/${id}`).then((r) => r.data),
  standings: (id) => apiClient.get(`/tournaments/${id}/standings`).then((r) => r.data),
  create: (auctionId, name) => apiClient.post("/tournaments", { auctionId, name }).then((r) => r.data),
  createMatch: (tournamentId, input) =>
    apiClient.post(`/tournaments/${tournamentId}/matches`, input).then((r) => r.data),
};
