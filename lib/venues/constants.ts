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

/** Cancellation cutoff choices (hours before start). */
export const CUTOFF_OPTIONS = [0, 1, 2, 3, 6, 12, 24, 48, 72];

export function cutoffLabel(hours: number): string {
  if (hours === 0) return "Any time before the booking starts";
  if (hours < 24) return `Up to ${hours} hour${hours === 1 ? "" : "s"} before`;
  const days = hours / 24;
  return `Up to ${days} day${days === 1 ? "" : "s"} before`;
}
