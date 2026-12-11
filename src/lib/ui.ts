/** Shared class lists for the few controls used across screens. */
export const ui = {
	primary:
		'flex min-h-14 w-full items-center justify-center rounded-full bg-accent px-6 font-semibold text-on-accent no-underline disabled:opacity-50',
	secondary:
		'flex min-h-14 w-full items-center justify-center rounded-full border border-line px-6 font-semibold text-text no-underline disabled:opacity-50',
	link: 'inline-flex min-h-11 items-center font-semibold text-accent-text underline-offset-4 hover:underline',
	label: 'text-[13px] font-semibold tracking-wide text-muted uppercase',
	input:
		'min-h-13 w-full rounded-2xl border border-line bg-surface px-4 text-base text-text placeholder:text-muted focus:border-accent focus:outline-none',
	error: 'rounded-2xl bg-surface2 px-4 py-3 text-sm text-warn',
	card: 'rounded-3xl border border-line bg-surface p-5'
} as const;
