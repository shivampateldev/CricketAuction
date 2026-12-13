import { useQuery } from "@tanstack/react-query";
import { auctionsApi } from "../../../services/auctions";
import { Card } from "../../../components/ui/Card";
import { Spinner } from "../../../components/ui/Spinner";
import { ExistingAuctionRow } from "./ExistingAuctionRow";

// "View existing auction" — combines auctions this guest created with ones
// they've joined (as leader or viewer), all in one list.
export const ExistingAuctionsSection = () => {
  const { data: owned, isLoading: ownedLoading } = useQuery({
    queryKey: ["auctions"],
    queryFn: auctionsApi.list,
  });
  const { data: joined, isLoading: joinedLoading } = useQuery({
    queryKey: ["auctions-joined"],
    queryFn: auctionsApi.listJoined,
  });

  if (ownedLoading || joinedLoading) return <Spinner />;

  const ownedAuctions = owned?.auctions ?? [];
  const joinedAuctions = (joined?.auctions ?? []).filter((a) => !ownedAuctions.some((o) => o.id === a.id));

  if (!ownedAuctions.length && !joinedAuctions.length) {
    return <Card className="text-center text-muted-foreground">No auctions yet — create or join one above.</Card>;
  }

  return (
    <div className="flex flex-col gap-3">
      {ownedAuctions.map((auction) => (
        <ExistingAuctionRow key={auction.id} auction={auction} isOwner />
      ))}
      {joinedAuctions.map((auction) => (
        <ExistingAuctionRow key={auction.id} auction={auction} isOwner={false} />
      ))}
    </div>
  );
};
