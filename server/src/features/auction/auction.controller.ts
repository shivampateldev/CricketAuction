import { auctionService } from "./auction.service";
import { asyncHandler } from "../../utils/asyncHandler";

export const auctionController = {
  create: asyncHandler(async (req, res) => {
    const auction = await auctionService.create(req.user!.id, req.body);
    res.status(201).json({ auction });
  }),

  list: asyncHandler(async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 20);
    const auctions = await auctionService.list(req.user!.id, page, pageSize);
    res.status(200).json({ auctions, page, pageSize });
  }),

  listJoined: asyncHandler(async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 20);
    const auctions = await auctionService.listJoined(req.user!.id, page, pageSize);
    res.status(200).json({ auctions, page, pageSize });
  }),

  get: asyncHandler(async (req, res) => {
    const auction = await auctionService.get(req.params.id, req.user!.id);
    res.status(200).json({ auction });
  }),

  update: asyncHandler(async (req, res) => {
    const auction = await auctionService.update(req.params.id, req.user!.id, req.body);
    res.status(200).json({ auction });
  }),

  publish: asyncHandler(async (req, res) => {
    const auction = await auctionService.publish(req.params.id, req.user!.id);
    res.status(200).json({ auction });
  }),

  start: asyncHandler(async (req, res) => {
    const auction = await auctionService.start(req.params.id, req.user!.id);
    res.status(200).json({ auction });
  }),

  pause: asyncHandler(async (req, res) => {
    const auction = await auctionService.pause(req.params.id, req.user!.id);
    res.status(200).json({ auction });
  }),

  resume: asyncHandler(async (req, res) => {
    const auction = await auctionService.resume(req.params.id, req.user!.id);
    res.status(200).json({ auction });
  }),

  end: asyncHandler(async (req, res) => {
    const auction = await auctionService.end(req.params.id, req.user!.id);
    res.status(200).json({ auction });
  }),

  joinAsLeader: asyncHandler(async (req, res) => {
    const { teamJoinCode } = req.body;
    const result = await auctionService.joinAsLeader(teamJoinCode, req.user!.id);
    res.status(200).json(result);
  }),

  joinAsViewer: asyncHandler(async (req, res) => {
    const { viewerJoinCode } = req.body;
    const result = await auctionService.joinAsViewer(viewerJoinCode, req.user!.id);
    res.status(200).json(result);
  }),

  snapshot: asyncHandler(async (req, res) => {
    const auction = await auctionService.snapshot(req.params.id, req.user!.id);
    res.status(200).json({ auction });
  }),

  results: asyncHandler(async (req, res) => {
    const result = await auctionService.results(req.params.id);
    res.status(200).json(result);
  }),
};
