/** What a person accepts by registering for Vacation Classes, under the button (spec section 50.3). Opens in a new tab so the form isn't lost. */
export function LegalNotice() {
  return (
    <div className="text-center text-xs text-muted-foreground">
      <p>
        <span>By registering, you accept the</span>{" "}
        <a href="/terms" target="_blank" className="underline">
          Terms of Service
        </a>{" "}
        <span>and the</span>{" "}
        <a href="/privacy" target="_blank" className="underline">
          Privacy Policy
        </a>
      </p>
      <p>Under 18? A parent or guardian must agree first.</p>
    </div>
  );
}
