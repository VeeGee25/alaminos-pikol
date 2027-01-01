import { BARANGAYS } from "@/lib/venues/constants";
import { FormError } from "@/components/ui/FormError";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";

/** The city's barangays, as a list to pick from. */
export function BarangayInput({ defaultValue, errors }: { defaultValue?: string; errors?: string[] }) {
  // A value saved before the list was fixed stays selectable, so editing doesn't drop it.
  const options = defaultValue && !BARANGAYS.includes(defaultValue) ? [defaultValue, ...BARANGAYS] : BARANGAYS;
  return (
    <div>
      <Label htmlFor="barangay">Barangay *</Label>
      <Select
        key={defaultValue}
        id="barangay"
        name="barangay"
        required
        defaultValue={defaultValue ?? ""}
        aria-invalid={!!errors?.length || undefined}
        aria-describedby={errors?.length ? "barangay-error" : undefined}
      >
        <option value="" disabled>
          Choose a barangay
        </option>
        {options.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </Select>
      <FormError id="barangay-error" message={errors?.[0]} />
    </div>
  );
}
