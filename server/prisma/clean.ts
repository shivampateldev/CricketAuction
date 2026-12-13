import readline from "node:readline/promises";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Wipes every row from every table while leaving the schema/migrations
// intact — for resetting dev/test data without a full `prisma migrate reset`.
// Order matters: children before parents, to satisfy foreign keys.
const clean = async () => {
  await prisma.$transaction([
    // Match centre (2.0 Module C): innings → match → tournament.
    prisma.matchInnings.deleteMany(),
    prisma.match.deleteMany(), // FK → tournament, team, user(scorer)
    prisma.tournament.deleteMany(), // FK → auction
    // Auction domain.
    prisma.auditLog.deleteMany(),
    prisma.bid.deleteMany(),
    prisma.auctionParticipant.deleteMany(),
    prisma.player.deleteMany(), // FK → auction, team, playerProfile
    prisma.playerProfile.deleteMany(), // FK → user; must follow player
    prisma.team.deleteMany(),
    prisma.auction.deleteMany(),
    prisma.user.deleteMany(),
  ]);
};

const maskedUrl = (process.env.DATABASE_URL ?? "").replace(/:\/\/[^@]+@/, "://***@");

const main = async () => {
  const force = process.argv.includes("--force") || process.argv.includes("-y");

  console.log(`This will permanently delete ALL data from:\n  ${maskedUrl}`);
  if (!force) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('Type "yes" to continue: ');
    rl.close();
    if (answer.trim().toLowerCase() !== "yes") {
      console.log("Aborted — no data was deleted.");
      return;
    }
  }

  await clean();
  console.log("Database cleaned — all tables are now empty.");
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
