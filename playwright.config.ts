import process from "node:process";
import {defineConfig,devices} from '@playwright/test';

const baseURL='http://127.0.0.1:4360';
export default defineConfig({
  testDir:'./tests',
  fullyParallel:true,
  forbidOnly:!!process.env.CI,
  retries:process.env.CI?1:0,
  timeout:60_000,
  reporter:process.env.CI?[['github'],['html',{open:'never'}]]:'list',
  use:{baseURL,trace:'retain-on-failure',screenshot:'only-on-failure',reducedMotion:'reduce',launchOptions:{executablePath:process.env.CHROMIUM_PATH}},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome']}},
    {name:'mobile',use:{...devices['Pixel 7'],colorScheme:'dark'}},
  ],
  webServer:[
    {command:'npm run preview -- --host 127.0.0.1 --port 4360 --ignore-lock',url:baseURL,gracefulShutdown:{signal:'SIGTERM',timeout:2000}},
    {command:'go run . -addr 127.0.0.1:4362 -env /dev/null -data .tmp/testdata -static dist',url:'http://127.0.0.1:4362/rom/'},
  ],
});
