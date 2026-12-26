#!/usr/bin/env node
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
for(const file of ['.env.local','.env']) if(existsSync(file))process.loadEnvFile(file);
const {syncCompetitions,readCompetitions}=await import('../src/lib/competitions/index.mjs');
const updates=await syncCompetitions({force:process.argv.includes('--force')});
const snapshot=readCompetitions();
console.log(JSON.stringify({updates,total:snapshot.items.length}));
if(updates.some(row=>row.error))process.exitCode=1;
