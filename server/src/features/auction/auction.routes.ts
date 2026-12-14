import { Router } from "express";
import multer from "multer";
import { auctionController } from "./auction.controller";
import { teamController } from "../team/team.controller";
import { playerController } from "../player/player.controller";
import { playerImportService } from "../player/playerImport.service";
import { asyncHandler } from "../../utils/asyncHandler";
import { ValidationError } from "../../utils/errors";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { rateLimit } from "../../middleware/rateLimit";
import { ROLES } from "../../constants/roles";
import {
  createAuctionSchema,
  updateAuctionSchema,
  joinAsLeaderSchema,
  joinAsViewerSchema,
} from "../../validation/auction.schema";
import { createTeamSchema } from "../../validation/team.schema";
import {
  createPlayerSchema,
  bulkImportPlayersSchema,
  generateSlotsSchema,
  joinAsPlayerSchema,
} from "../../validation/player.schema";

export const auctionRouter = Router();

auctionRouter.use(authenticate);

const joinRateLimit = rateLimit({ windowSeconds: 60, max: 20, keyPrefix: "auction-join" });
auctionRouter.post("/join-as-leader", joinRateLimit, validate(joinAsLeaderSchema), auctionController.joinAsLeader);
auctionRouter.post("/join-as-viewer", joinRateLimit, validate(joinAsViewerSchema), auctionController.joinAsViewer);
// Join an auction as a player by entering a roster slot code (roster redesign).
auctionRouter.post("/join-as-player", joinRateLimit, validate(joinAsPlayerSchema), playerController.joinAsPlayer);

auctionRouter.post("/", authorize(ROLES.ADMIN), validate(createAuctionSchema), auctionController.create);
auctionRouter.get("/", authorize(ROLES.ADMIN), auctionController.list);
auctionRouter.get("/joined", auctionController.listJoined);

auctionRouter.get("/:id", auctionController.get);
auctionRouter.patch("/:id", authorize(ROLES.ADMIN), validate(updateAuctionSchema), auctionController.update);
auctionRouter.post("/:id/publish", authorize(ROLES.ADMIN), auctionController.publish);
auctionRouter.post("/:id/start", authorize(ROLES.ADMIN), auctionController.start);
auctionRouter.post("/:id/pause", authorize(ROLES.ADMIN), auctionController.pause);
auctionRouter.post("/:id/resume", authorize(ROLES.ADMIN), auctionController.resume);
auctionRouter.post("/:id/end", authorize(ROLES.ADMIN), auctionController.end);
auctionRouter.get("/:id/snapshot", auctionController.snapshot);
auctionRouter.get("/:id/results", auctionController.results);

// Nested team/player creation+listing — kept here (Phase 3 §17) since both are
// scoped under an auction id; standalone update/delete routes live in their
// own feature routers (teamRouter/playerRouter, mounted at /teams, /players).
auctionRouter.post(
  "/:auctionId/teams",
  authorize(ROLES.ADMIN),
  validate(createTeamSchema),
  teamController.create,
);
auctionRouter.get("/:auctionId/teams", teamController.list);

auctionRouter.post(
  "/:auctionId/players/generate",
  authorize(ROLES.ADMIN),
  validate(generateSlotsSchema),
  playerController.generate,
);
auctionRouter.get("/:auctionId/players/roster", authorize(ROLES.ADMIN), playerController.roster);
auctionRouter.post(
  "/:auctionId/players",
  authorize(ROLES.ADMIN),
  validate(createPlayerSchema),
  playerController.create,
);
auctionRouter.post(
  "/:auctionId/players/bulk-import",
  authorize(ROLES.ADMIN),
  validate(bulkImportPlayersSchema),
  playerController.bulkImport,
);

const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(xlsx|xls|csv)$/i.test(file.originalname);
    if (!allowed) {
      cb(new ValidationError("Only .xlsx, .xls, and .csv files are supported"));
      return;
    }
    cb(null, true);
  },
});

auctionRouter.post(
  "/:auctionId/players/import-preview",
  authorize(ROLES.ADMIN),
  uploadSpreadsheet.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ValidationError("Spreadsheet file is required");
    const preview = await playerImportService.parseAndPreview(
      req.params.auctionId,
      req.user!.id,
      req.file.buffer,
    );
    res.json(preview);
  }),
);

auctionRouter.post(
  "/:auctionId/players/import-confirm",
  authorize(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const players = Array.isArray(req.body?.players) ? req.body.players : [];
    const publish = Boolean(req.body?.publish);
    if (players.length === 0) throw new ValidationError("At least one valid player is required");
    const result = await playerImportService.confirmImport(req.params.auctionId, req.user!.id, players, publish);
    res.status(201).json(result);
  }),
);

auctionRouter.get("/:auctionId/players", playerController.list);
