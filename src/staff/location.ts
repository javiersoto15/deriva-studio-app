import type { LocationReading } from "./attendance";

const FIX_TIMEOUT_MS = 8_000;
// The browser's own timeout pauses while its permission prompt is open.
const TOTAL_TIMEOUT_MS = 20_000;

type GeolocationLike = Pick<Geolocation, "getCurrentPosition">;

/** Reads the position once. Always resolves, so a punch never depends on it. */
export function readLocationOnce(
  geolocation: GeolocationLike | undefined = globalThis.navigator?.geolocation,
  totalTimeoutMs = TOTAL_TIMEOUT_MS
): Promise<LocationReading> {
  if (!geolocation) return Promise.resolve({ location_status: "unavailable" });
  return new Promise((resolve) => {
    const finish = (reading: LocationReading) => {
      clearTimeout(timer);
      resolve(reading);
    };
    const timer = setTimeout(() => finish({ location_status: "unavailable" }), totalTimeoutMs);
    try {
      geolocation.getCurrentPosition(
        ({ coords }) => {
          const { latitude, longitude, accuracy } = coords;
          const valid =
            Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && Number.isFinite(accuracy) && accuracy >= 0;
          finish(
            valid
              ? { location_status: "captured", location: { latitude, longitude, accuracy_m: accuracy } }
              : { location_status: "unavailable" }
          );
        },
        (error) => finish({ location_status: error.code === 1 ? "denied" : "unavailable" }),
        { enableHighAccuracy: true, maximumAge: 0, timeout: FIX_TIMEOUT_MS }
      );
    } catch {
      finish({ location_status: "unavailable" });
    }
  });
}
