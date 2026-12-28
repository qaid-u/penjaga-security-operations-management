const fs = require('node:fs');
require('node:child_process').execSync('npm run build', {
  stdio: 'inherit',
  env: {...process.env, VITE_API_URL:'/api' /* Same project, so every domain attached to it works. */,
    VITE_DEMO_LOGIN:'false', VITE_DEMO_URL:'https://penjaga-security-preview.vercel.app/login', VITE_PREVIEW_ONLY:'false', VITE_API_ORIGIN:'', VITE_MAX_UPLOAD_MB:'4'}
});
const target = '.hosting.local/penjaga';
fs.mkdirSync(target + '/api', {recursive:true});
fs.copyFileSync('deployment/index.cjs',target+'/api/index.js');
for (const name of ['package.json','package-lock.json']) fs.copyFileSync('backend/'+name,target+'/'+name);
for (const name of ['server.js','config','controllers','guide-assets','middleware','ml','routes','services','utils']) {
  fs.cpSync('backend/'+name,target+'/backend/'+name,{recursive:true});
}
fs.cpSync('dist',target+'/public',{recursive:true});
const {headers} = JSON.parse(fs.readFileSync('vercel.json'));
fs.writeFileSync(target+'/vercel.json',JSON.stringify({
  regions:['sin1'],buildCommand:'',outputDirectory:'public',headers,
  functions:{'api/index.js':{includeFiles:'backend/{guide-assets,ml}/**/*',maxDuration:60}},
  // shortcut: daily (06:00 Malaysia) because Vercel Hobby rejects anything more frequent; use '*/5 * * * *' on Pro.
  crons:[{path:'/api/cron/nlp',schedule:'0 22 * * *'}],
  rewrites:[{source:'/api/(.*)',destination:'/api/index'},{source:'/uploads/(.*)',destination:'/api/index'},{source:'/(.*)',destination:'/index.html'}]
},null,2));

