import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { joinAsViewerSchema } from "../../../schemas/auction.schema";
import { auctionsApi } from "../../../services/auctions";
import { Input, FormField } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";

export const JoinViewerForm = () => {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(joinAsViewerSchema) });

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      const { auctionId } = await auctionsApi.joinAsViewer(values.viewerJoinCode);
      navigate(`/auction/${auctionId}/live`);
    } catch (err) {
      setServerError(err.response?.data?.error?.message ?? "Could not join — check your code");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormField label="Viewer join code" error={errors.viewerJoinCode?.message}>
        <Input
          autoFocus
          className="font-mono uppercase tracking-widest"
          placeholder="ABC123"
          {...register("viewerJoinCode")}
        />
      </FormField>
      {serverError && <p className="text-sm text-destructive">{serverError}</p>}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Joining…" : "Join to watch"}
      </Button>
    </form>
  );
};
