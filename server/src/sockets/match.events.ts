import { Socket } from "socket.io";
import { matchRoom } from "./io";
import { matchService } from "../features/match/match.service";

type Ack = (response: { ok: true; data?: unknown } | { ok: false; error: string }) => void;

// Match-centre socket handlers (2.0 Phase C1). Scoring itself is REST-driven;
// sockets are read-only fan-out — a client joins the room and receives the live
// snapshot, then subsequent score:update / innings:started / match:* broadcasts.
export const registerMatchEvents = (socket: Socket) => {
  socket.on("match:join", async ({ matchId }: { matchId: string }, ack: Ack) => {
    try {
      const match = await matchService.snapshot(matchId);
      socket.join(matchRoom(matchId));
      ack?.({ ok: true, data: { match } });
    } catch (err) {
      ack?.({ ok: false, error: (err as Error).message });
    }
  });
};
