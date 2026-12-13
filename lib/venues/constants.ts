/** Amenity keys stored on venues.amenities, with display labels. */
export const AMENITIES = [
  { key: "parking", label: "Parking" },
  { key: "restrooms", label: "Restrooms" },
  { key: "showers", label: "Showers" },
  { key: "paddle_rental", label: "Paddle rental" },
  { key: "ball_rental", label: "Ball rental" },
  { key: "drinking_water", label: "Drinking water" },
  { key: "seating", label: "Seating area" },
  { key: "canteen", label: "Canteen / snacks" },
  { key: "wifi", label: "Wi-Fi" },
] as const;

export type AmenityKey = (typeof AMENITIES)[number]["key"];
export const AMENITY_KEYS = AMENITIES.map((a) => a.key) as AmenityKey[];

export function amenityLabel(key: string): string {
  return AMENITIES.find((a) => a.key === key)?.label ?? key;
}

/**
 * Barangays of Alaminos City, offered as suggestions (owners can type another
 * value, so a missing or misspelled entry never blocks them).
 */
export const BARANGAYS = [
  "Alos", "Amandiego", "Amangbangan", "Balangobong", "Balayang", "Baleyadaan", "Bisocol", "Bolaney", "Bued",
  "Cabatuan", "Cayucay", "Dulacac", "Inerangan", "Landoc", "Linmansangan", "Lucap", "Maawi", "Macatiw",
  "Magsaysay", "Mona", "Palamis", "Pandan", "Pangapisan", "Poblacion", "Pocalpocal", "Pogo", "Polo",
  "Quibuar", "Sabangan", "San Antonio", "San Jose", "San Roque", "San Vicente", "Santa Maria", "Tanaytay",
  "Tangcarang", "Tawintawin", "Telbang", "Victoria",
];

/** cancellation_cutoff_hours value for "players can't cancel a confirmed booking". */
export const NO_CANCELLATION = -1;

/** Cancellation cutoff choices (hours before start), with "no cancellation" last. */
export const CUTOFF_OPTIONS = [0, 1, 2, 3, 6, 12, 24, 48, 72, NO_CANCELLATION];

/** Short label for the owner's dropdown. */
export function cutoffLabel(hours: number): string {
  if (hours === NO_CANCELLATION) return "No cancellation";
  if (hours === 0) return "Any time before the booking starts";
  if (hours < 24) return `Up to ${hours} hour${hours === 1 ? "" : "s"} before`;
  const days = hours / 24;
  return `Up to ${days} day${days === 1 ? "" : "s"} before`;
}

/** The policy as a sentence for players. */
export function cancellationPolicyText(hours: number): string {
  if (hours === NO_CANCELLATION) return "No cancellations: once the venue confirms a booking, it can't be cancelled in the app.";
  if (hours === 0) return "Players can cancel any time before the booking starts.";
  if (hours < 24) return `Players can cancel up to ${hours} hour${hours === 1 ? "" : "s"} before the booking starts.`;
  const days = hours / 24;
  return `Players can cancel up to ${days} day${days === 1 ? "" : "s"} before the booking starts.`;
}

/** Turn-by-turn directions to a venue pin (opens the Google Maps app on phones). */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
