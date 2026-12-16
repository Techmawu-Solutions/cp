import { remoteEngine } from "@/lib/tutor/remote";
import { standInEngine } from "@/lib/tutor/stand-in";
import type { TutorEngine } from "@/lib/tutor/types";

/**
 * The tutor in use (spec section 30.3). With NEXT_PUBLIC_KATON_TUTOR_URL set to
 * the Laravel endpoint, replies come from the model behind it; unset, as in the
 * prototype, the stand-in answers on the device.
 */
const URL_ = process.env.NEXT_PUBLIC_KATON_TUTOR_URL;
export const tutorEngine: TutorEngine = URL_ ? remoteEngine(URL_) : standInEngine;
export const TUTOR_CONNECTED = !!URL_;
