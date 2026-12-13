import { FlowPageShell } from "../components/layout/FlowPageShell";
import { ExistingAuctionsSection } from "../features/auction-setup/components/ExistingAuctionsSection";

export const MyAuctionsPage = () => (
  <FlowPageShell title="My auctions" subtitle="Auctions you've created or joined." maxWidth="max-w-3xl">
    <ExistingAuctionsSection />
  </FlowPageShell>
);
