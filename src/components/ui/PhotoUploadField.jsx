import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { compressImageFile } from "../../lib/imageCompress";
import { cn } from "../../lib/utils";

// A circular clay avatar that doubles as an upload control — click to pick a
// photo, compressed client-side before being handed to the caller (stored as
// a base64 data URL by the parent form, e.g. react-hook-form's setValue).
export const PhotoUploadField = ({ value, onChange, label, size = 64, className }) => {
  const inputRef = useRef(null);
  const [error, setError] = useState(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file");
      return;
    }

    setError(null);
    try {
      const dataUrl = await compressImageFile(file);
      onChange(dataUrl);
    } catch {
      setError("Could not process that image");
    }
  };

  return (
    <div className={cn("flex flex-col items-center gap-1.5", className)}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="clay-inset relative flex items-center justify-center overflow-hidden rounded-full bg-muted"
        style={{ width: size, height: size }}
        aria-label={label ?? "Upload photo"}
      >
        {value ? (
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <Camera className="text-muted-foreground" size={size * 0.35} />
        )}
      </button>

      {value ? (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-destructive"
        >
          <X size={12} /> Remove
        </button>
      ) : (
        <span className="text-xs text-muted-foreground">{label ?? "Photo"}</span>
      )}

      {error && <span className="text-xs text-destructive">{error}</span>}

      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
    </div>
  );
};
