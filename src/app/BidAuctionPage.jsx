import { Gavel } from "lucide-react";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { Card } from "../components/ui/Card";
import { JoinLeaderForm } from "../features/auction-setup/components/JoinLeaderForm";

export const BidAuctionPage = () => (
  <FlowPageShell title="Bid in an auction" subtitle="Enter the team join code your organizer shared with you.">
    <Card className="flex flex-col items-center gap-4 text-center">
      <div className="clay bg-card flex h-14 w-14 items-center justify-center rounded-full">
        <Gavel className="text-warning" size={26} />
      </div>
      <div className="w-full text-left">
        <JoinLeaderForm />
      </div>
    </Card>
  </FlowPageShell>
);
