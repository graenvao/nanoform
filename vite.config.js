import { defineConfig } from 'vite'

// Relative URLs make the same artifact work on GitHub Pages project sites,
// other static hosts, and the documented local Python server.
export default defineConfig({ base: './' })
