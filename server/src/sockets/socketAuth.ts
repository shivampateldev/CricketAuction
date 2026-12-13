import { Socket } from "socket.io";
import { firebaseAuth } from "../config/firebase";
import { resolveFirebaseUser } from "../utils/resolveFirebaseUser";

export const socketAuthMiddleware = async (socket: Socket, next: (err?: Error) => void) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    next(new Error("Authentication required"));
    return;
  }

  try {
    const decoded = await firebaseAuth.verifyIdToken(token);
    const user = await resolveFirebaseUser(decoded);
    socket.data.user = { id: user.id, role: user.role };
    next();
  } catch {
    next(new Error("Invalid or expired token"));
  }
};
