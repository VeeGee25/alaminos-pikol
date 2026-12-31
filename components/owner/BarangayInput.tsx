import { BARANGAYS } from "@/lib/venues/constants";
import { Field } from "@/components/ui/Field";

/** Barangay text field with suggestions (owners can still type any value). */
export function BarangayInput({ defaultValue, errors }: { defaultValue?: string; errors?: string[] }) {
  return (
    <>
      <Field
        name="barangay"
        label="Barangay *"
        list="barangay-options"
        autoComplete="off"
        required
        defaultValue={defaultValue}
        errors={errors}
      />
      <datalist id="barangay-options">
        {BARANGAYS.map((b) => (
          <option key={b} value={b} />
        ))}
      </datalist>
    </>
  );
}
