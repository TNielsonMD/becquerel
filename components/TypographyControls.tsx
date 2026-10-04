import { DEFAULT_TYPOGRAPHY, type FontFamilyName, type FontSizeName, type TypographyPreferences } from "@/lib/types";

const fonts: { value: FontFamilyName; label: string }[] = [
  { value: "inter", label: "Inter" },
  { value: "ibm_plex_sans", label: "IBM Plex Sans" },
  { value: "atkinson_hyperlegible", label: "Atkinson Hyperlegible" },
  { value: "neuton", label: "Neuton" },
];

const sizes: { value: FontSizeName; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
];

export function TypographyControls({ value, onChange, compact = false }: {
  value: TypographyPreferences;
  onChange: (value: TypographyPreferences) => void;
  compact?: boolean;
}) {
  const selected = value ?? DEFAULT_TYPOGRAPHY;
  return <div className={`typography-controls ${compact ? "compact" : ""}`}>
    <fieldset>
      <legend className="sr-only">Font</legend>
      <div className="segmented-options font-options">{fonts.map(option => <label className={selected.fontFamily === option.value ? "selected" : ""} key={option.value}>
        <input type="radio" name={compact ? "menu-font" : "profile-font"} value={option.value} checked={selected.fontFamily === option.value} onChange={() => onChange({ ...selected, fontFamily: option.value })} />
        <span>{option.label}</span>
      </label>)}</div>
    </fieldset>
    <fieldset>
      <legend className="sr-only">Text size</legend>
      <div className="segmented-options size-options">{sizes.map(option => <label className={selected.fontSize === option.value ? "selected" : ""} key={option.value}>
        <input type="radio" name={compact ? "menu-size" : "profile-size"} value={option.value} checked={selected.fontSize === option.value} onChange={() => onChange({ ...selected, fontSize: option.value })} />
        <span>{option.label}</span>
      </label>)}</div>
    </fieldset>
  </div>;
}
