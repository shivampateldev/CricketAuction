import { useEffect, useRef, useState } from "react";
import { useLiveAuctionStore } from "../state/liveAuctionStore";
import { sounds } from "../lib/soundEffects";

// Watches the live auction store and fires synthesized sounds on each event.
// Returns { muted, toggleMute } so the UI can expose a volume toggle.
export const useSoundEffects = () => {
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted((m) => !m);
  };

  const currentPlayer = useLiveAuctionStore((s) => s.currentPlayer);
  const lastBid = useLiveAuctionStore((s) => s.lastBid);
  const timerSeconds = useLiveAuctionStore((s) => s.timerSeconds);
  const lastResult = useLiveAuctionStore((s) => s.lastResult);
  const auctionEnded = useLiveAuctionStore((s) => s.auctionEnded);

  const prevPlayer = useRef(null);
  const prevBid = useRef(null);
  const prevResult = useRef(null);
  const prevEnded = useRef(false);

  useEffect(() => {
    if (currentPlayer && currentPlayer !== prevPlayer.current && !mutedRef.current) {
      sounds.onBlock();
    }
    prevPlayer.current = currentPlayer;
  }, [currentPlayer]);

  useEffect(() => {
    if (lastBid && lastBid !== prevBid.current && !mutedRef.current) {
      sounds.bid();
    }
    prevBid.current = lastBid;
  }, [lastBid]);

  useEffect(() => {
    if (timerSeconds === null || mutedRef.current) return;
    if (timerSeconds <= 3 && timerSeconds > 0) sounds.urgentTick();
    else if (timerSeconds <= 5 && timerSeconds > 3) sounds.tick();
  }, [timerSeconds]);

  useEffect(() => {
    if (lastResult && lastResult !== prevResult.current && !mutedRef.current) {
      if (lastResult.outcome === "sold") sounds.sold();
      else sounds.unsold();
    }
    prevResult.current = lastResult;
  }, [lastResult]);

  useEffect(() => {
    if (auctionEnded && !prevEnded.current && !mutedRef.current) {
      sounds.ended();
    }
    prevEnded.current = auctionEnded;
  }, [auctionEnded]);

  return { muted, toggleMute };
};
