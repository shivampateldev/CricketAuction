import { User } from "@prisma/client";

export const toUserDto = (user: User) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  avatarUrl: user.avatarUrl,
  role: user.role,
  createdAt: user.createdAt,
});
