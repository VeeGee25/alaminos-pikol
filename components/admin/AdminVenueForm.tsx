"use client";

import { NewVenueForm } from "@/components/owner/NewVenueForm";
import { FormError } from "@/components/ui/FormError";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { createVenueForOwner } from "@/lib/admin/actions";

export function AdminVenueForm({ owners, ownerId }: { owners: Array<{ id: string; label: string }>; ownerId: string }) {
  return (
    <NewVenueForm audience="admin" submit={createVenueForOwner} note="The venue stays hidden until the owner publishes it.">
      {(state) => (
        <div>
          <Label htmlFor="owner_id">Court owner</Label>
          <Select key={state.values?.owner_id} id="owner_id" name="owner_id" required defaultValue={state.values?.owner_id ?? ownerId}>
            <option value="">Choose an owner</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
          <FormError id="owner_id-error" message={state.fieldErrors?.owner_id?.[0]} />
        </div>
      )}
    </NewVenueForm>
  );
}
