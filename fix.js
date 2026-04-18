const fs = require('fs');

const path3d = 'c:/Users/clark/.gemini/antigravity/aether/src/components/AetherMap3D.tsx';
let content3d = fs.readFileSync(path3d, 'utf8');

// The issue: I accidentally wrote \` and \$ instead of ` and $
content3d = content3d.replace(/\\`/g, '`');
content3d = content3d.replace(/\\\$/g, '$');

fs.writeFileSync(path3d, content3d);
console.log('Fixed AetherMap3D.tsx');

const path2d = 'c:/Users/clark/.gemini/antigravity/aether/src/components/AetherMap.tsx';
let content2d = fs.readFileSync(path2d, 'utf8');

// Fix JSX comments inside ternary
content2d = content2d.replace(/\{(\/\* Ground Floor Layout \*\/)\}/g, '$1');
content2d = content2d.replace(/\{(\/\* 1st Floor Layout \*\/)\}/g, '$1');
content2d = content2d.replace(/\{(\/\* 2nd Floor Layout \*\/)\}/g, '$1');
content2d = content2d.replace(/\{(\/\* Generic Layout Grid \*\/)\}/g, '$1');

fs.writeFileSync(path2d, content2d);
console.log('Fixed AetherMap.tsx');
