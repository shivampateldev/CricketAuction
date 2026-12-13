import { apiClient } from "./apiClient";

export const matchesApi = {
  get: (id) => apiClient.get(`/matches/${id}`).then((r) => r.data),
  assigned: () => apiClient.get("/matches/assigned").then((r) => r.data),
  assignScorer: (id, email) => apiClient.post(`/matches/${id}/scorer`, { email }).then((r) => r.data),
  update: (id, data) => apiClient.patch(`/matches/${id}`, data).then((r) => r.data),
  startInnings: (id, inningsNo, battingTeamId) =>
    apiClient.post(`/matches/${id}/innings`, { inningsNo, battingTeamId }).then((r) => r.data),
  score: (id, action) => apiClient.post(`/matches/${id}/score`, action).then((r) => r.data),
  complete: (id, data) => apiClient.post(`/matches/${id}/complete`, data).then((r) => r.data),
};
