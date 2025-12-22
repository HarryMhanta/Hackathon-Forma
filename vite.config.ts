import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
	plugins: [preact()],
	assetsInclude: ['**/*.aps.json'],
	json: {
		stringify: false
	}
});
