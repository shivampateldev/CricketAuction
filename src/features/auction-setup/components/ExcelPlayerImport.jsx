import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Upload, Download, CheckCircle2, AlertTriangle } from "lucide-react";
import { auctionsApi } from "../../../services/auctions";
import { Card, Badge } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";

const SAMPLE_CSV = [
  "Player ID,Player Name,Role,Batter,Bowler,All-rounder,Wicketkeeper,Previous Team,Base Price,Category,Age,Experience",
  "P001,Virat Kohli,Batter,Yes,No,No,No,RCB,200,Platinum,35,16",
  "P002,Jasprit Bumrah,Bowler,No,Yes,No,No,MI,200,Platinum,30,11",
  "P003,Ravindra Jadeja,All-rounder,Yes,Yes,Yes,No,CSK,150,Gold,35,15",
].join("\n");

export const ExcelPlayerImport = ({ auctionId, onImported }) => {
  const [preview, setPreview] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);

  const previewMutation = useMutation({
    mutationFn: (file) => auctionsApi.importPlayersPreview(auctionId, file),
    onSuccess: (data) => {
      setError(null);
      setPreview(data);
      setRows(data.rows ?? []);
    },
    onError: (err) => {
      setError(err?.response?.data?.message ?? err.message ?? "Failed to parse spreadsheet");
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (validPlayers) => auctionsApi.importPlayersConfirm(auctionId, validPlayers, true),
    onSuccess: (data) => {
      setPreview(null);
      setRows([]);
      setError(null);
      onImported?.(data);
    },
    onError: (err) => {
      setError(err?.response?.data?.message ?? err.message ?? "Failed to import players");
    },
  });

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ctms-player-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      previewMutation.mutate(file);
    }
  };

  const updateRow = (idx, field, value) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const updated = { ...r, [field]: value };
        const errs = [];
        if (!String(updated.name ?? "").trim()) errs.push("Player Name is required");
        if (Number(updated.basePrice) < 0 || Number.isNaN(Number(updated.basePrice))) {
          errs.push("Valid non-negative Base Price is required");
        }
        return { ...updated, errors: errs, isValid: errs.length === 0 && !updated.isDuplicate };
      }),
    );
  };

  const validRows = rows.filter((r) => r.isValid);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-foreground">Import Players (Excel / CSV)</h3>
          <p className="text-xs text-muted-foreground">
            Upload .xlsx, .xls, or .csv with player details, base prices, and previous-season teams for RTM.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            <Download size={14} className="mr-1.5" />
            Sample Template
          </Button>
          <label className="clay bg-primary text-primary-foreground inline-flex cursor-pointer items-center rounded-xl px-3 py-1.5 text-xs font-semibold">
            <Upload size={14} className="mr-1.5" />
            {previewMutation.isPending ? "Parsing..." : "Upload Sheet"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive">
          {error}
        </div>
      )}

      {preview && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge>Total: {rows.length}</Badge>
            <Badge className="bg-success/15 text-success">Valid: {validRows.length}</Badge>
            <Badge className="bg-destructive/15 text-destructive">
              Invalid: {rows.filter((r) => r.errors.length > 0).length}
            </Badge>
            <Badge>Duplicates: {rows.filter((r) => r.isDuplicate).length}</Badge>
          </div>

          <div className="max-h-72 overflow-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-2">#</th>
                  <th className="px-2.5 py-2">Name</th>
                  <th className="px-2.5 py-2">Base Price</th>
                  <th className="px-2.5 py-2">Previous Team</th>
                  <th className="px-2.5 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row, idx) => (
                  <tr key={row.rowNumber} className="bg-card">
                    <td className="px-2.5 py-1.5 text-muted-foreground">{row.rowNumber}</td>
                    <td className="px-2.5 py-1.5">
                      <Input
                        value={row.name}
                        onChange={(e) => updateRow(idx, "name", e.target.value)}
                        className="h-7 w-40 text-xs"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <Input
                        type="number"
                        min={0}
                        value={row.basePrice}
                        onChange={(e) => updateRow(idx, "basePrice", Number(e.target.value))}
                        className="h-7 w-24 text-xs"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      {row.previousTeam || "—"}
                      {row.rtmEligible && (
                        <Badge className="ml-1.5 bg-primary/15 text-primary">RTM</Badge>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {row.isValid ? (
                        <span className="inline-flex items-center gap-1 text-success">
                          <CheckCircle2 size={13} /> Ready
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-destructive">
                          <AlertTriangle size={13} /> {row.errors[0] || "Duplicate"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setPreview(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={validRows.length === 0 || confirmMutation.isPending}
              onClick={() => confirmMutation.mutate(validRows)}
            >
              {confirmMutation.isPending ? "Publishing..." : `Publish Roster (${validRows.length})`}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
};
