import * as XLSX from "xlsx";
import { prisma } from "../../db/prisma";
import { AUCTION_STATUS } from "../../constants/auctionStatus";
import { ConflictError, NotFoundError, AuthorizationError, ValidationError } from "../../utils/errors";

const MAX_IMPORT_ROWS = 1000;

const sanitizeCell = (val: unknown): string => {
  if (val === null || val === undefined) return "";
  let str = String(val).trim();
  // Prevent spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = str.replace(/^[=+\-@\t\r]+/, "").trim();
  }
  return str;
};

const parseBool = (val: unknown): boolean => {
  const s = sanitizeCell(val).toLowerCase();
  return s === "true" || s === "yes" || s === "1" || s === "y";
};

const parseNum = (val: unknown): number | null => {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(String(val).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : null;
};

const HEADER_ALIASES: Record<string, string> = {
  "player name": "name",
  name: "name",
  "player id": "externalId",
  id: "externalId",
  batter: "batting",
  batting: "batting",
  bowler: "bowling",
  bowling: "bowling",
  "all-rounder": "allRounder",
  "all rounder": "allRounder",
  allrounder: "allRounder",
  wicketkeeper: "wicketkeeper",
  "wicket keeper": "wicketkeeper",
  wk: "wicketkeeper",
  "previous team": "previousTeam",
  "prev team": "previousTeam",
  "previous_team": "previousTeam",
  "base price": "basePrice",
  baseprice: "basePrice",
  "base_price": "basePrice",
  "player category": "category",
  category: "category",
  "player role": "role",
  role: "role",
  age: "age",
  experience: "experience",
  "photo url": "photoUrl",
  photo: "photoUrl",
};

export interface ParsedImportRow {
  rowNumber: number;
  name: string;
  basePrice: number;
  photoUrl: string | null;
  previousTeam: string | null;
  previousTeamId: string | null;
  rtmEligible: boolean;
  metadata: Record<string, unknown>;
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
  isValid: boolean;
}

export const playerImportService = {
  async parseAndPreview(auctionId: string, adminId: string, fileBuffer: Buffer) {
    const auction = await prisma.auction.findUnique({
      where: { id: auctionId, deletedAt: null },
      include: { teams: { where: { deletedAt: null } }, players: { where: { deletedAt: null } } },
    });
    if (!auction) throw new NotFoundError("Auction not found");
    if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
    if (auction.status !== AUCTION_STATUS.DRAFT && auction.status !== AUCTION_STATUS.READY) {
      throw new ConflictError("Players can only be imported when auction is in draft or ready state");
    }

    const workbook = XLSX.read(fileBuffer, { type: "buffer" });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new ValidationError("Spreadsheet contains no sheets");
    }

    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

    if (rawRows.length === 0) {
      throw new ValidationError("Spreadsheet is empty");
    }
    if (rawRows.length > MAX_IMPORT_ROWS) {
      throw new ValidationError(`Spreadsheet exceeds maximum limit of ${MAX_IMPORT_ROWS} rows`);
    }

    const existingNames = new Set(
      auction.players.map((p) => (p.name ?? "").trim().toLowerCase()).filter(Boolean),
    );
    const seenNames = new Set<string>();

    const teamsByKey = new Map<string, string>();
    for (const t of auction.teams) {
      if (t.franchiseKey) teamsByKey.set(t.franchiseKey.trim().toLowerCase(), t.id);
      teamsByKey.set(t.name.trim().toLowerCase(), t.id);
    }

    const rows: ParsedImportRow[] = rawRows.map((raw, idx) => {
      const mapped: Record<string, unknown> = {};
      const extra: Record<string, unknown> = {};

      for (const [col, val] of Object.entries(raw)) {
        const normCol = col.trim().toLowerCase();
        const target = HEADER_ALIASES[normCol];
        if (target) {
          mapped[target] = val;
        } else if (val !== "" && val !== null && val !== undefined) {
          extra[col.trim()] = sanitizeCell(val);
        }
      }

      const errors: string[] = [];
      const warnings: string[] = [];

      const name = sanitizeCell(mapped.name);
      if (!name) errors.push("Player Name is required");

      const basePrice = parseNum(mapped.basePrice);
      if (basePrice === null || basePrice < 0) {
        errors.push("Valid non-negative Base Price is required");
      }

      const normName = name.toLowerCase();
      const isDuplicate = Boolean(normName && (existingNames.has(normName) || seenNames.has(normName)));
      if (normName) seenNames.add(normName);
      if (isDuplicate) warnings.push("Duplicate player name");

      const previousTeam = sanitizeCell(mapped.previousTeam) || null;
      let previousTeamId: string | null = null;
      let rtmEligible = false;
      if (previousTeam) {
        const matchedTeamId = teamsByKey.get(previousTeam.toLowerCase());
        if (matchedTeamId) {
          previousTeamId = matchedTeamId;
          rtmEligible = true;
        } else {
          warnings.push(`Previous team "${previousTeam}" did not match any team in this auction`);
        }
      }

      const photoUrl = sanitizeCell(mapped.photoUrl) || null;
      const metadata: Record<string, unknown> = {
        ...extra,
        externalId: sanitizeCell(mapped.externalId) || undefined,
        batting: parseBool(mapped.batting),
        bowling: parseBool(mapped.bowling),
        allRounder: parseBool(mapped.allRounder),
        wicketkeeper: parseBool(mapped.wicketkeeper),
        previousTeam: previousTeam ?? undefined,
        category: sanitizeCell(mapped.category) || undefined,
        role: sanitizeCell(mapped.role) || undefined,
        age: parseNum(mapped.age) ?? undefined,
        experience: parseNum(mapped.experience) ?? undefined,
      };

      return {
        rowNumber: idx + 2,
        name,
        basePrice: basePrice ?? 0,
        photoUrl,
        previousTeam,
        previousTeamId,
        rtmEligible,
        metadata,
        errors,
        warnings,
        isDuplicate,
        isValid: errors.length === 0 && !isDuplicate,
      };
    });

    return {
      totalRows: rows.length,
      validCount: rows.filter((r) => r.isValid).length,
      invalidCount: rows.filter((r) => r.errors.length > 0).length,
      duplicateCount: rows.filter((r) => r.isDuplicate).length,
      rows,
    };
  },

  async confirmImport(
    auctionId: string,
    adminId: string,
    players: Array<{
      name: string;
      basePrice: number;
      photoUrl?: string | null;
      previousTeam?: string | null;
      previousTeamId?: string | null;
      rtmEligible?: boolean;
      metadata?: Record<string, unknown>;
    }>,
    publish = false,
  ) {
    const auction = await prisma.auction.findUnique({ where: { id: auctionId, deletedAt: null } });
    if (!auction) throw new NotFoundError("Auction not found");
    if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
    if (auction.status !== AUCTION_STATUS.DRAFT && auction.status !== AUCTION_STATUS.READY) {
      throw new ConflictError("Players can only be imported when auction is in draft or ready state");
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.player.count({ where: { auctionId, deletedAt: null } });
      const created = await tx.player.createMany({
        data: players.map((p, i) => ({
          auctionId,
          name: p.name,
          basePrice: p.basePrice,
          photoUrl: p.photoUrl ?? null,
          previousTeamKey: p.previousTeam ?? null,
          previousTeamId: p.previousTeamId ?? null,
          rtmEligible: Boolean(p.rtmEligible && p.previousTeamId),
          metadata: (p.metadata ?? {}) as any,
          sequenceOrder: existingCount + i + 1,
          createdById: adminId,
        })),
      });

      await tx.auditLog.create({
        data: {
          auctionId,
          actorId: adminId,
          action: publish ? "players.import_and_publish" : "players.import_excel",
          targetType: "auction",
          targetId: auctionId,
          metadata: { importedCount: created.count, published: publish },
        },
      });

      if (publish && auction.status === AUCTION_STATUS.DRAFT) {
        await tx.auction.update({
          where: { id: auctionId },
          data: { status: AUCTION_STATUS.READY },
        });
      }

      return created;
    });

    return { importedCount: result.count, published: publish };
  },
};
