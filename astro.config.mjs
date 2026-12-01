import {defineConfig} from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import {loadEnv} from 'vite';

const env=loadEnv(process.env.NODE_ENV??'production',process.cwd(),'');

export default defineConfig({site:env.SITE_URL||'https://phh2.top',integrations:[react()],vite:{plugins:[tailwindcss()]}});
