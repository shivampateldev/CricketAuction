import { useEffect, useRef } from "react";
import { getSocket } from "../services/socketClient";
import { useAuthStore } from "../state/authStore";
import { useLiveMatchStore } from "../state/liveMatchStore";

// Joins the match:{id} room and translates broadcasts into the live-match store
// (2.0 Phase C1). Components only read from useLiveMatchStore. Scoring itself is
// REST-driven (matchesApi.score); this hook is the read/fan-out side.
export const useMatchSocket = (matchId) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!matchId || !accessToken) return undefined;

    const socket = getSocket(accessToken);
    socketRef.current = socket;
    socket.connect();

    socket.emit("match:join", { matchId }, (ack) => {
      if (ack?.ok && ack.data?.match) {
        useLiveMatchStore.getState().hydrate(ack.data.match);
      } else if (ack && !ack.ok) {
        console.error("Failed to join match room:", ack.error);
      }
    });

    const onScore = ({ innings }) => useLiveMatchStore.getState().setScore(innings);
    const onInnings = ({ innings }) => useLiveMatchStore.getState().setInningsStarted(innings);
    const onStatus = ({ status }) => useLiveMatchStore.getState().setStatus(status);
    const onCompleted = (payload) => useLiveMatchStore.getState().setCompleted(payload);

    socket.on("score:update", onScore);
    socket.on("innings:started", onInnings);
    socket.on("match:status", onStatus);
    socket.on("match:completed", onCompleted);

    return () => {
      socket.off("score:update", onScore);
      socket.off("innings:started", onInnings);
      socket.off("match:status", onStatus);
      socket.off("match:completed", onCompleted);
      socket.disconnect();
      useLiveMatchStore.getState().reset();
    };
  }, [matchId, accessToken]);
};
