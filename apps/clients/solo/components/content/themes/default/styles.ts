// Looks the default theme shares between sections. Other themes that keep the default's style (modern-edge,
// merseyside-latin-festival) import these too.

/** "Label above heading": small spaced capitals in the text colour, a little faded. */
export const defaultEyebrow = "mb-2 text-sm font-bold uppercase tracking-[0.15em] opacity-75";

/** A hero's "Primary" button: the org's primary colour, like the call-to-action button. */
export const defaultPrimaryButton =
  "inline-flex rounded-lg bg-[var(--org-custom-primary,#ce037d)] px-5 py-3 font-semibold text-[var(--org-custom-primary-text,white)] transition hover:brightness-90";

/** A text section's "Secondary" button: an outline in the text colour, so it works on any background. */
export const defaultOutlineButton =
  "inline-flex rounded-lg border border-current px-5 py-3 font-semibold transition hover:opacity-75";

/** A hero's "Secondary" button: a white outline over the hero photo, filling white on hover. */
export const defaultSecondaryButton =
  "inline-flex rounded-lg border border-white/70 px-5 py-3 font-semibold text-white transition hover:bg-white hover:text-slate-950";
