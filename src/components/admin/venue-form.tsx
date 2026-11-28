"use client";
import { useActionState } from "react";
import { saveVenueAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { ImageField } from "./image-field";
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import { CATEGORY_LABELS } from "@/lib/format";
import type { Venue } from "@/lib/types";

export function VenueForm({ venue }: { venue?: Venue }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveVenueAction, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      {venue && <input type="hidden" name="id" value={venue.id} />}
      <div className="md:col-span-2">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.message && <Alert tone="success">{state.message}</Alert>}
      </div>
      <Field label="Name" htmlFor="name" error={fe.name}><Input id="name" name="name" defaultValue={venue?.name} required /></Field>
      <Field label="Category" htmlFor="category">
        <Select id="category" name="category" defaultValue={venue?.category ?? "gym"}>
          {Object.entries(CATEGORY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
      </Field>
      <div className="md:col-span-2"><Field label="Description" htmlFor="description" error={fe.description}><Textarea id="description" name="description" defaultValue={venue?.description} /></Field></div>
      <Field label="Address" htmlFor="address" error={fe.address}><Input id="address" name="address" defaultValue={venue?.address} /></Field>
      <Field label="City" htmlFor="city"><Input id="city" name="city" defaultValue={venue?.city ?? "Baku"} /></Field>
      <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" defaultValue={venue?.phone ?? ""} /></Field>
      <Field label="Opening hours" htmlFor="opening_hours"><Input id="opening_hours" name="opening_hours" defaultValue={venue?.opening_hours} placeholder="Mon–Sun 08:00–23:00" /></Field>
      <Field label="Latitude" htmlFor="latitude" error={fe.latitude} hint="Needed for GPS validation & distance"><Input id="latitude" name="latitude" inputMode="decimal" defaultValue={venue?.latitude ?? ""} /></Field>
      <Field label="Longitude" htmlFor="longitude" error={fe.longitude}><Input id="longitude" name="longitude" inputMode="decimal" defaultValue={venue?.longitude ?? ""} /></Field>
      <ImageField name="logo_url" label="Logo" defaultValue={venue?.logo_url} folder="venues" />
      <ImageField name="cover_url" label="Cover image" defaultValue={venue?.cover_url} folder="venues" />
      <Field label="Status" htmlFor="status">
        <Select id="status" name="status" defaultValue={venue?.status ?? "active"}><option value="active">Active</option><option value="disabled">Disabled</option></Select>
      </Field>
      <Field label="Points per check-in (override)" htmlFor="checkin_points_override" hint="Leave empty to use the platform default" error={fe.checkin_points_override}>
        <Input id="checkin_points_override" name="checkin_points_override" inputMode="numeric" defaultValue={venue?.checkin_points_override ?? ""} />
      </Field>
      <label className="flex items-center gap-3 text-sm font-semibold md:col-span-2">
        <input type="checkbox" name="checkin_enabled" defaultChecked={venue?.checkin_enabled ?? true} className="size-5 accent-[#C6FF45]" /> Accept check-ins
      </label>
      <div className="md:col-span-2"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : venue ? "Save venue" : "Create venue & QR code"}</Button></div>
    </form>
  );
}
