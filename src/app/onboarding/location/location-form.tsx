"use client";
import { useRef, useState } from "react";
import { useFormAction } from "@/components/ui/use-form-action";
import { submitLocation, type FormState } from "@/profile/actions";

const GEO_ERRORS: Record<number, string> = {
  1: "Location access is blocked for this site.",
  2: "Your device couldn't find your location. Check location services are on, then try again.",
  3: "Finding your location took too long. Please try again.",
};

/**
 * Sets your location from your phone. During sign-up it moves on to the next step; on the
 * Location page (`settings`) it stays there, without the sign-up explanation.
 */
export function LocationForm({
  editing,
  settings = false,
}: {
  editing: boolean;
  settings?: boolean;
}) {
  const { state, pending, onSubmit } = useFormAction<FormState>(submitLocation, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [coords, setCoords] = useState<{ lat: string; lng: string }>({ lat: "", lng: "" });
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  function locate() {
    if (!("geolocation" in navigator)) {
      setGeoError("This browser can't share your location.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    setBlocked(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: String(pos.coords.latitude), lng: String(pos.coords.longitude) });
        setLocating(false);
        // Submit once React has rendered the hidden inputs with the new values.
        requestAnimationFrame(() => formRef.current?.requestSubmit());
      },
      (err) => {
        setGeoError(GEO_ERRORS[err.code] ?? "Something went wrong. Please try again.");
        setBlocked(err.code === err.PERMISSION_DENIED);
        setLocating(false);
      },
      // Coarse accuracy is all that's needed (and all that's stored, ADR 0018).
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  }

  const error = geoError ?? state.errors?.location;

  const problems = (
    <>
      {error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}

      {/* Browsers won't show the permission prompt again once it's been refused, and iPhones
          can block it system-wide, so say exactly where to turn it back on. */}
      {blocked && (
        <div className="text-body-s text-fg-muted flex flex-col gap-3">
          <div>
            <p className="text-fg font-semibold">On iPhone</p>
            <ol className="list-decimal pl-5">
              <li>
                Settings → Privacy &amp; Security → Location Services: make sure it&rsquo;s on, then
                set <strong>Safari Websites</strong> to &ldquo;While Using the App&rdquo;.
              </li>
              <li>
                In Safari, tap the page menu next to the address bar → Website Settings → Location →
                Allow.
              </li>
            </ol>
          </div>
          <div>
            <p className="text-fg font-semibold">On Android</p>
            <ol className="list-decimal pl-5">
              <li>
                In Chrome, tap the icon to the left of the address → Permissions → Location → Allow.
              </li>
            </ol>
          </div>
          <p>Then try again.</p>
        </div>
      )}
    </>
  );

  if (settings) {
    // A small "Update" next to when it was last set, on the Location page.
    return (
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
        <input type="hidden" name="latitude" value={coords.lat} />
        <input type="hidden" name="longitude" value={coords.lng} />
        <input type="hidden" name="stay" value="1" />
        <button
          type="button"
          onClick={locate}
          disabled={locating || pending}
          aria-label="Update your current location"
          className="text-fg-brand w-fit font-semibold disabled:opacity-60"
        >
          {locating ? "Finding you…" : pending ? "Saving…" : "Update"}
        </button>
        {problems}
      </form>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-1 flex-col gap-6">
      <input type="hidden" name="latitude" value={coords.lat} />
      <input type="hidden" name="longitude" value={coords.lng} />

      <div className="bg-brand-subtle flex flex-col gap-2 rounded-lg p-4">
        <p className="text-body-m text-fg font-semibold">Your exact location stays private</p>
        <p className="text-body-s text-fg-muted">
          We round your location to about 1 km before saving it, and other people only ever see an
          approximate distance, never where you are.
        </p>
      </div>

      {problems}

      <div className="mt-auto pt-4">
        {/* Locating first, then the form submits itself with the coordinates. */}
        <button
          type="button"
          onClick={locate}
          disabled={locating || pending}
          className="bg-brand text-on-brand w-full rounded-full px-6 py-3.5 text-base font-semibold transition-opacity disabled:opacity-60"
        >
          {locating
            ? "Finding you…"
            : pending
              ? "Saving…"
              : editing
                ? "Update my location"
                : "Use my location"}
        </button>
      </div>
    </form>
  );
}
