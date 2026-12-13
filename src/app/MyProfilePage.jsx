import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { joinAuctionSchema } from "../schemas/profile.schema";
import { auctionsApi } from "../services/auctions";
import { profilesApi } from "../services/profiles";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { Card, Badge } from "../components/ui/Card";
import { Input, FormField } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { PhotoUploadField } from "../components/ui/PhotoUploadField";
import { RatingsFields } from "../components/ui/RatingsFields";
import { Spinner } from "../components/ui/Spinner";
import { buildRatings } from "../lib/skills";

// Enter a slot code to join an auction as a player (creates your profile the
// first time). Reusable — a player can join multiple auctions over time.
const JoinAuctionForm = ({ onJoined }) => {
  const [notice, setNotice] = useState(null);
  const [serverError, setServerError] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(joinAuctionSchema) });

  const onSubmit = async (values) => {
    setServerError(null);
    setNotice(null);
    try {
      await auctionsApi.joinAsPlayer(values.claimCode);
      reset({ claimCode: "" });
      setNotice("Joined! Complete your profile below so you can be auctioned.");
      onJoined();
    } catch (err) {
      setServerError(err.response?.data?.error?.message ?? "Could not join — check your code");
    }
  };

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold text-foreground">Join an auction</h2>
      <p className="mb-4 text-sm text-muted-foreground">Enter the player code your organizer gave you.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <FormField label="Player code" error={errors.claimCode?.message}>
            <Input className="font-mono uppercase tracking-widest" placeholder="ABC123" {...register("claimCode")} />
          </FormField>
        </div>
        <Button type="submit" disabled={isSubmitting} className="sm:mt-7">
          {isSubmitting ? "Joining…" : "Join"}
        </Button>
      </form>
      {notice && <p className="mt-2 text-sm text-success">{notice}</p>}
      {serverError && <p className="mt-2 text-sm text-destructive">{serverError}</p>}
    </Card>
  );
};

const ProfileEditor = ({ profile }) => {
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState(profile.displayName ?? "");
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl ?? undefined);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [ratings, setRatings] = useState(() => buildRatings(profile));

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["my-profile"] });
  const saveDetails = useMutation({
    mutationFn: () => profilesApi.update(profile.id, { displayName, photoUrl, bio }),
    onSuccess: invalidate,
  });
  const saveRatings = useMutation({
    mutationFn: () => profilesApi.setRatings(profile.id, ratings),
    onSuccess: invalidate,
  });

  const isReady = profile.status === "eligible";

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <PhotoUploadField label="Photo" value={photoUrl} onChange={setPhotoUrl} size={88} />
        <div className="flex w-full flex-col gap-3">
          <div className="flex items-center gap-2">
            <Badge tone={isReady ? "success" : "primary"}>{isReady ? "Ready" : "Incomplete"}</Badge>
            {profile.overallRating != null && (
              <span className="text-sm text-muted-foreground">Overall {profile.overallRating}</span>
            )}
          </div>
          <FormField label="Display name">
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" />
          </FormField>
          <FormField label="About (optional)">
            <Input value={bio} onChange={(e) => setBio(e.target.value)} placeholder="All-rounder, right-handed…" />
          </FormField>
          <Button onClick={() => saveDetails.mutate()} disabled={saveDetails.isPending} className="self-start">
            {saveDetails.isPending ? "Saving…" : "Save details"}
          </Button>
        </div>
      </Card>

      <Card>
        <h3 className="mb-1 text-sm font-semibold text-foreground">Rate your skills (0–10)</h3>
        <p className="mb-4 text-sm text-muted-foreground">
          Set all six (and a display name) to be auction-ready. You can tweak these anytime.
        </p>
        <RatingsFields value={ratings} onChange={setRatings} />
        <Button className="mt-4" onClick={() => saveRatings.mutate()} disabled={saveRatings.isPending}>
          {saveRatings.isPending ? "Saving…" : "Save ratings"}
        </Button>
        {saveRatings.isError && <p className="mt-2 text-sm text-destructive">Could not save ratings.</p>}
      </Card>
    </div>
  );
};

// A player's home: join auctions with codes, and keep one global profile current.
export const MyProfilePage = () => {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["my-profile"], queryFn: () => profilesApi.mine() });
  const profile = data?.profiles?.[0] ?? null;

  return (
    <FlowPageShell
      title="Player Profile"
      subtitle="Join auctions with your code, then keep your profile up to date."
      maxWidth="max-w-2xl"
    >
      <JoinAuctionForm onJoined={() => queryClient.invalidateQueries({ queryKey: ["my-profile"] })} />
      {isLoading ? (
        <Spinner />
      ) : profile ? (
        <ProfileEditor profile={profile} />
      ) : (
        <p className="text-sm text-muted-foreground">Join an auction above to create your profile.</p>
      )}
    </FlowPageShell>
  );
};
