const dvids={
  squat:['548443/body-weight-squat','Capt. Matthew Holfinger · U.S. Marine Corps Training and Education Command'],
  bridge:['757660/one-minute-glute-bridge-challenge','Petty Officer 2nd Class Robert Price · AFN Sasebo'],
  plank:['825280/forearm-plank','Staff Sgt. Randall Moose · 301st Fighter Wing'],
  'push-up':['590723/follow-me-fitness-normal-base-push-up','Cpl. David Delgadillo · 2nd Marine Division']
}
const link=(label,url)=>`<a href="${url}" target="_blank" rel="noreferrer">${label}</a>`
export function videoCredit(id){
  if(id==='abductor'||id==='lying-curl')return '<p class="hint">Animação 3D original do Ritmo. O formato dos apoios varia conforme o aparelho.</p>'
  if(id==='leg-extension')return `<small>Fonte · ${link('CDC, via Wikimedia Commons','https://commons.wikimedia.org/wiki/File:Muscle_Strengthening_at_the_Gym_-_Leg_Extension.webm')}. Trecho sem áudio de um material disponibilizado gratuitamente pelo CDC. O uso não implica endosso do CDC, ATSDR, HHS ou governo dos EUA ao Ritmo.</small>`
  if(!Object.hasOwn(dvids,id))return ''
  const [path,author]=dvids[id]
  return `<small>${link('DVIDS','https://www.dvidshub.net/video/'+path)} · ${author}. Trecho sem áudio${id==='plank'?'':', em velocidade reduzida'}.</small>
  <small lang="en">The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.</small>`
}
