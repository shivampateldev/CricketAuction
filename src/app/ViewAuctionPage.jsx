import { Eye } from "lucide-react";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { Card } from "../components/ui/Card";
import { JoinViewerForm } from "../features/auction-setup/components/JoinViewerForm";

export const ViewAuctionPage = () => (
  <FlowPageShell title="Watch an auction" subtitle="Enter the viewer code shared by the organizer.">
    <Card className="flex flex-col items-center gap-4 text-center">
      <div className="clay bg-card flex h-14 w-14 items-center justify-center rounded-full">
        <Eye className="text-success" size={26} />
      </div>
      <div className="w-full text-left">
        <JoinViewerForm />
      </div>
    </Card>
  </FlowPageShell>
);
