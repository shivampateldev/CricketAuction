import { createBrowserRouter, Navigate } from "react-router-dom";
import { AuctionLayout } from "../layouts/AuctionLayout";
import { RequireSession } from "./RequireSession";
import { HomePage } from "./HomePage";
import { CreateAuctionPage } from "./CreateAuctionPage";
import { BidAuctionPage } from "./BidAuctionPage";
import { ViewAuctionPage } from "./ViewAuctionPage";
import { MyAuctionsPage } from "./MyAuctionsPage";
import { LiveAuctionPage } from "./LiveAuctionPage";
import { ResultsPage } from "./ResultsPage";
import { RosterPage } from "./RosterPage";
import { MyProfilePage } from "./MyProfilePage";
import { TournamentPage } from "./TournamentPage";
import { MatchLivePage } from "./MatchLivePage";
import { MatchScorePage } from "./MatchScorePage";
import { MyMatchesPage } from "./MyMatchesPage";

// "/" is the landing page (name gate, then a choice of 3 cards). Each card
// redirects to its own dedicated page — create/bid/view/my-auctions all
// require a session (RequireSession sends back to "/" otherwise, where the
// name gate handles getting one).
export const router = createBrowserRouter([
  { path: "/", element: <HomePage /> },
  {
    element: <RequireSession />,
    children: [
      { path: "/create", element: <CreateAuctionPage /> },
      { path: "/bid", element: <BidAuctionPage /> },
      { path: "/view", element: <ViewAuctionPage /> },
      { path: "/my-auctions", element: <MyAuctionsPage /> },
      { path: "/my-profile", element: <MyProfilePage /> },
      { path: "/auction/:auctionId/roster", element: <RosterPage /> },
      { path: "/auction/:auctionId/tournament", element: <TournamentPage /> },
      { path: "/match/:matchId/live", element: <MatchLivePage /> },
      { path: "/match/:matchId/score", element: <MatchScorePage /> },
      { path: "/my-matches", element: <MyMatchesPage /> },
      {
        element: <AuctionLayout />,
        children: [
          { path: "/auction/:id/live", element: <LiveAuctionPage /> },
          { path: "/auction/:id/results", element: <ResultsPage /> },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
