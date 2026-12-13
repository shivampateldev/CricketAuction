import { FlowPageShell } from "../components/layout/FlowPageShell";
import { CreateAuctionForm } from "../features/auction-setup/components/CreateAuctionForm";

// Create the auction shell + teams + player slots, then jump to the roster page
// to share codes and manage onboarding.
export const CreateAuctionPage = () => (
  <FlowPageShell
    title="Create an auction"
    subtitle="Set up teams and how many players to expect — join codes are generated automatically."
    maxWidth="max-w-6xl"
  >
    <CreateAuctionForm />
  </FlowPageShell>
);
