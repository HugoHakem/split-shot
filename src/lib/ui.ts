/** Shared class lists for the few controls used across screens. */
export const ui = {
	primary:
		'press flex min-h-14 w-full items-center justify-center pill bg-accent px-6 font-semibold text-on-accent no-underline disabled:opacity-50',
	secondary:
		'press flex min-h-14 w-full items-center justify-center pill border border-line px-6 font-medium text-text no-underline disabled:opacity-50',
	link: 'press inline-flex min-h-11 items-center font-semibold text-accent-text underline-offset-4 hover:underline',
	label: 'text-[13px] font-medium text-muted',
	input:
		'min-h-13 w-full squircle border border-line bg-surface px-4 text-base text-text placeholder:text-muted focus:border-accent focus:outline-none',
	error: 'squircle-box bg-surface2 px-4 py-3 text-sm text-warn',
	card: 'squircle-lg bg-surface p-5',
	/** A hairline between sections, in place of a card. */
	rule: 'h-px bg-line'
} as const;
