/* Mareblu installation; independent of journal storage. */
(function(){
  let deferredPrompt=null;
  function standalone(){return window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
  function showHint(){
    if(standalone())return;
    const isApple=/iPad|iPhone|iPod/.test(navigator.userAgent);
    const mobile=/Android|iPad|iPhone|iPod/i.test(navigator.userAgent);
    const message=isApple?'En Safari: Compartir → Añadir a pantalla de inicio.':mobile?'En el menú del navegador: Instalar aplicación o Añadir a pantalla de inicio.':'En Chrome o Edge: menú del navegador → Instalar Mareblu Trading Journal.';
    alert(message+'\n\nImportante: tus datos se guardan localmente en este navegador. Hacé un backup antes de cambiar de dispositivo o navegador.');
  }
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredPrompt=event;});
  window.addEventListener('appinstalled',()=>{deferredPrompt=null;const btn=document.getElementById('mbInstallBtn');if(btn)btn.hidden=true;});
  document.addEventListener('DOMContentLoaded',()=>{
    const btn=document.getElementById('mbInstallBtn');if(!btn)return;
    btn.hidden=standalone();
    btn.onclick=async()=>{if(deferredPrompt){const prompt=deferredPrompt;deferredPrompt=null;try{await prompt.prompt();await prompt.userChoice;}catch(e){showHint();}}else showHint();};
  });
  if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(err=>console.warn('Mareblu: modo offline no disponible',err)));
})();
