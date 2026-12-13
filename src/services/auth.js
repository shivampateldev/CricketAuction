import { apiClient } from "./apiClient";

export const authApi = {
  me: () => apiClient.get("/auth/me").then((r) => r.data),
};
