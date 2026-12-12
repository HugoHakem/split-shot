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
			// "Open the app" in front of the GitHub link; the home hero gets the app tour.
			components: {
				SocialIcons: './src/components/SocialIcons.astro',
				Hero: './src/components/Hero.astro'
			},
			editLink: { baseUrl: `${repo}/edit/main/docs/` },
			lastUpdated: true,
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
				}
			]
		})
	]
});
