const P=require('../app/src/main/assets/www/parser.js');
const names=['Tecnica del Passaggio','Tecnica di passaggio','Passaggi schiacciati','Passaggio schiacciato','1 vs 1 con scarichi','1c1 con scarico','Uno contro uno con scarichi','Dai e Vai+Scarico in angolo','Dai e vai','Tagliafuori','Taglia fuori + rimbalzo','Smarcarsi per taglio','Smarcamento con taglio','Difesa su palla','Difesa sulla palla','Tiro','Tecnica di tiro','Passaggio in movimento (coppia)','Passaggio in movimento'];
names.forEach(n=>console.log(n.padEnd(32),'→',P.exerciseKey(n)));
const ks=[...new Set(names.map(P.exerciseKey))];
for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){const s=P.similarity(ks[i],ks[j]); if(s>=0.6)console.log(s.toFixed(2),ks[i],'|',ks[j]);}
