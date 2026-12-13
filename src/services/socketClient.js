import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/v1$/, "") ?? "http://localhost:4000";

let socket = null;

// One socket per session, created lazily and reused across pages (Phase 2 §9).
// Components never touch this directly — only via hooks/useAuctionSocket.
export const getSocket = (accessToken) => {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      auth: { token: accessToken },
    });
  } else {
    socket.auth = { token: accessToken };
  }
  return socket;
};

export const disconnectSocket = () => {
  socket?.disconnect();
  socket = null;
};
