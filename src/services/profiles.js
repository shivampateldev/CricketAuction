import { apiClient } from "./apiClient";

// Profiles are player-owned (roster redesign): created when a user first joins an
// auction with a slot code (auctionsApi.joinAsPlayer); these just read/edit it.
export const profilesApi = {
  mine: () => apiClient.get("/profiles", { params: { mine: true } }).then((r) => r.data),
  get: (id) => apiClient.get(`/profiles/${id}`).then((r) => r.data),
  update: (id, input) => apiClient.patch(`/profiles/${id}`, input).then((r) => r.data),
  setRatings: (id, ratings) => apiClient.patch(`/profiles/${id}/ratings`, ratings).then((r) => r.data),
};
