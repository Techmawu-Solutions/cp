import type { PaymentMethod } from "@/lib/types";

/**
 * Under the Mobile Money number while the server pays through Paystack with a
 * test key: the box holds Paystack's test number and can't be changed, since
 * Paystack refuses a real number then. With live keys this never shows.
 */
export function TestPhoneNote({ method }: { method: PaymentMethod }) {
  return (
    <p className="text-xs text-amber-700 dark:text-amber-300">
      <span>Test payments are on, so this is Paystack&apos;s test number and it can&apos;t be changed. With live keys you type your own number.</span>
      {method !== "momo_mtn" && <span> Paystack&apos;s only Ghana test number is on MTN, so choose MTN Mobile Money while testing.</span>}
    </p>
  );
}
