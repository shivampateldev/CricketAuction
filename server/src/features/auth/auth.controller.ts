import { toUserDto } from "./auth.dto";
import { asyncHandler } from "../../utils/asyncHandler";
import { authRepository } from "./auth.repository";
import { NotFoundError } from "../../utils/errors";

export const authController = {
  me: asyncHandler(async (req, res) => {
    const user = await authRepository.findUserById(req.user!.id);
    if (!user) throw new NotFoundError("User not found");
    res.status(200).json({ user: toUserDto(user) });
  }),
};
