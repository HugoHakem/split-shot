// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { REPO_URL as repo } from './site.config.mjs';

// Published to GitHub Pages at https://hugohakem.github.io/split-shot/
// (.github/workflows/docs.yml). Forks: change `site` and `base`.
export default defineConfig({
	site: 'https://hugohakem.github.io',
	base: '/split-shot',
	integrations: [
		starlight({
			title: 'Split Shot',
			description: 'Shared coffee, fairly split: run your own, and how it is built.',
			logo: {
				light: './src/assets/wordmark-light.svg',
				dark: './src/assets/wordmark-dark.svg',
				replacesTitle: true
			},
			favicon: '/favicon.svg',
			social: [{ icon: 'github', label: 'GitHub', href: repo }],
			// "Open the app" in front of the GitHub link; the home hero gets the app tour;
			// the theme button works as in the app; the footer says who made it and how to report a problem.
			components: {
				SocialIcons: './src/components/SocialIcons.astro',
				Hero: './src/components/Hero.astro',
				ThemeSelect: './src/components/ThemeSelect.astro',
				Footer: './src/components/Footer.astro'
			},
			customCss: [
				'@fontsource-variable/inter',
				'@fontsource-variable/bricolage-grotesque',
				'./src/styles/crema.css'
			],
			sidebar: [
				{
					label: 'Run your own',
					items: ['self-hosting', 'configuration', 'upgrading']
				},
				{
					label: 'Develop',
					items: ['architecture', 'contributing']
				},
				{
					label: 'For your group',
					items: ['grinder-tags']
				}
			]
		})
	]
});
