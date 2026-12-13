import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { createFullAuctionSchema } from "../../../schemas/auction.schema";
import { auctionsApi } from "../../../services/auctions";
import { Card, Badge } from "../../../components/ui/Card";
import { Input, FormField } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";
import { PhotoUploadField } from "../../../components/ui/PhotoUploadField";

const emptyTeam = { name: "", leaderName: "", leaderPhotoUrl: undefined, startingPurse: 1000 };

// Creates the auction (draft) + teams + N blank player slots (each with a claim
// code). No auto-publish — players join the slots and build their profiles, then
// the organizer prices + publishes from the roster page.
export const CreateAuctionForm = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createFullAuctionSchema),
    defaultValues: {
      name: "",
      timerSeconds: 30,
      pauseAfterSold: false,
      quickBids: [50, 100, 150],
      teams: [emptyTeam, { ...emptyTeam }],
      playerCount: 8,
    },
  });

  const teamFields = useFieldArray({ control, name: "teams" });

  const createMutation = useMutation({
    mutationFn: async (values) => {
      const quickBids = [...values.quickBids].sort((a, b) => a - b);
      const { auction } = await auctionsApi.create({
        name: values.name,
        rules: {
          timerSeconds: values.timerSeconds,
          pauseAfterSold: values.pauseAfterSold,
          quickBids,
          bidIncrement: quickBids[0],
        },
      });

      for (const team of values.teams) {
        await auctionsApi.createTeam(auction.id, team);
      }
      await auctionsApi.generateSlots(auction.id, values.playerCount);

      return auction;
    },
    onSuccess: (auction) => {
      queryClient.invalidateQueries({ queryKey: ["auctions"] });
      navigate(`/auction/${auction.id}/roster`);
    },
    onError: (err) => setServerError(err.response?.data?.error?.message ?? "Could not create auction"),
  });

  return (
    <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="flex flex-col gap-6 pb-24">
      <Card>
        <h3 className="mb-4 text-sm font-semibold text-foreground">Auction settings</h3>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
          <div className="flex-1">
            <FormField label="Auction name" error={errors.name?.message}>
              <Input placeholder="IEEE SB Cricket Cup" {...register("name")} />
            </FormField>
          </div>
          <div className="w-full sm:w-44">
            <FormField label="Bid timer (seconds)" error={errors.timerSeconds?.message}>
              <Input type="number" min={10} max={120} step={10} {...register("timerSeconds")} />
            </FormField>
            <p className="mt-1 text-xs text-muted-foreground">10 – 120 s per bid</p>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 pt-0 sm:pt-7">
            <input type="checkbox" {...register("pauseAfterSold")} className="clay-inset h-4 w-4 rounded bg-muted accent-primary" />
            <span className="text-sm text-foreground">Pause after each sale</span>
          </label>
        </div>

        <div className="mt-4 border-t border-border/60 pt-4">
          <label className="mb-1 block text-sm font-medium text-foreground">Quick-bid buttons</label>
          <p className="mb-3 text-xs text-muted-foreground">
            Team leaders bid by tapping these three amounts. Each raises the current bid by the set value.
          </p>
          <div className="flex flex-wrap gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="w-24">
                <div className="clay-inset bg-muted flex items-center rounded-xl pl-2.5">
                  <span className="text-sm font-bold text-muted-foreground">+</span>
                  <Input type="number" min={10} step={10} className="border-0 bg-transparent shadow-none" {...register(`quickBids.${i}`)} />
                </div>
              </div>
            ))}
          </div>
          {errors.quickBids?.message && <p className="mt-1 text-xs text-destructive">{errors.quickBids.message}</p>}
        </div>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Teams &amp; leaders</h3>
          <Badge tone="muted">{teamFields.fields.length} teams</Badge>
        </div>
        {errors.teams?.root?.message && <p className="mb-3 text-xs text-destructive">{errors.teams.root.message}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {teamFields.fields.map((field, i) => (
            <div key={field.id} className="clay-inset bg-muted relative flex flex-col items-center gap-3 rounded-2xl p-4">
              <button
                type="button"
                onClick={() => teamFields.remove(i)}
                disabled={teamFields.fields.length <= 2}
                aria-label="Remove team"
                className="absolute right-3 top-3 text-muted-foreground hover:text-destructive disabled:cursor-not-allowed disabled:opacity-30"
              >
                <X size={16} />
              </button>
              <Controller
                control={control}
                name={`teams.${i}.leaderPhotoUrl`}
                render={({ field: { value, onChange } }) => (
                  <PhotoUploadField label="Captain" value={value} onChange={onChange} size={56} />
                )}
              />
              <div className="flex w-full flex-col gap-3">
                <FormField label="Team name" error={errors.teams?.[i]?.name?.message}>
                  <Input {...register(`teams.${i}.name`)} />
                </FormField>
                <FormField label="Leader name" error={errors.teams?.[i]?.leaderName?.message}>
                  <Input {...register(`teams.${i}.leaderName`)} />
                </FormField>
                <FormField label="Starting purse" error={errors.teams?.[i]?.startingPurse?.message}>
                  <Input type="number" min={10} step={10} {...register(`teams.${i}.startingPurse`)} />
                </FormField>
              </div>
            </div>
          ))}
        </div>
        <Button type="button" variant="secondary" className="mt-4" onClick={() => teamFields.append({ ...emptyTeam })}>
          + Add team
        </Button>
      </Card>

      <Card>
        <h3 className="mb-1 text-sm font-semibold text-foreground">Players</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Choose how many players to expect. We&apos;ll generate that many join codes — hand one to each player so they can
          join and build their own profile. You can add more codes later.
        </p>
        <div className="w-full sm:w-44">
          <FormField label="Number of players" error={errors.playerCount?.message}>
            <Input type="number" min={1} max={500} {...register("playerCount")} />
          </FormField>
        </div>
      </Card>

      <div className="clay bg-card/95 sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 backdrop-blur">
        <div className="flex items-center gap-2">
          <Badge tone="muted">{teamFields.fields.length} teams</Badge>
          {serverError && <span className="text-sm text-destructive">{serverError}</span>}
        </div>
        <Button type="submit" disabled={isSubmitting || createMutation.isPending}>
          {createMutation.isPending ? "Creating…" : "Create & manage roster"}
        </Button>
      </div>
    </form>
  );
};
