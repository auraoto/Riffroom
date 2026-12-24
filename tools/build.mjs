import {existsSync, readFileSync, writeFileSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const file=name=>readFileSync(new URL(name,root),'utf8');
const embedded=(name,type)=>'data:'+type+';base64,'+readFileSync(new URL(name,root)).toString('base64');

const styles=file('src/style.css').replace('../assets/Manrope.ttf',embedded('assets/Manrope.ttf','font/ttf'));
const examples=['Band demo.json','Пример.json'].filter(name=>existsSync(new URL(name,root))).map(name=>JSON.parse(file(name)));
const scripts=['<script>window.riffroomExamples='+JSON.stringify(examples).replaceAll('<','\\u003c')+';</script>'];
const licenses=['assets/Samples-license.txt','assets/Manrope-OFL.txt'].map(file).join('\n\n');
const page=file('index.html')
  .replaceAll('assets/pick.svg',embedded('assets/pick.svg','image/svg+xml'))
  .replace('<link rel="stylesheet" href="src/style.css">',()=>'<style>'+styles+'</style>')
  .replace(/<script defer src="([^"]+)"><\/script>/g,(_,name)=>{
    scripts.push('<script>\n'+file(name).replace(/<\/script/gi,'<\\/script')+'\n</script>');
    return '';
  })
  .replace('</body>',()=>'<!--\n'+licenses.replaceAll('--','—')+'\n-->\n'+scripts.join('\n')+'\n</body>');

writeFileSync(new URL('Riffroom.html',root),page);
console.log('Riffroom.html',Buffer.byteLength(page),'bytes');
