// @ts-check
import { defineConfig } from 'astro/config';
import { cvEditor } from './tools/cv-editor/plugin.mjs';
import { cvStats } from './tools/cv-stats/plugin.mjs';

// https://astro.build/config
export default defineConfig({
	// Custom domain served from GitHub Pages (see public/CNAME).
	site: 'https://ladiric.me',
	vite: {
		// Local tools during `npm run dev` only, never part of the build: the CV editor at /__edit and the visit
		// statistics at /__stats.
		plugins: [cvEditor(), cvStats()],
	},
});
