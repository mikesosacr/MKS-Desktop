
const specs={
 files:{title:"Explorador de archivos",icon:"📁",toolbar:"",body:`<div class="explorer">
 <div class="explorer-nav"><button title="Atrás" data-explorer="back">◀</button><button title="Adelante" data-explorer="forward">▶</button><button title="Subir" data-explorer="up">↑</button>
 <div class="address"><span>📁</span><span id="explorerPath">Escritorio</span><span class="address-arrow">▾</span></div>
 <input class="explorer-search" id="explorerSearch" placeholder="Buscar en Escritorio">
 </div>
 <div class="explorer-tools"><button>Organizar ▾</button><button>Vistas ▾</button><span class="tools-spacer"></span><button title="Ayuda">?</button></div>
 <div class="explorer-main">
  <aside class="explorer-side">
   <div class="side-heading">Favoritos</div>
   <button class="side-item" data-folder="Escritorio">⭐ Escritorio</button>
   <button class="side-item" data-folder="Descargas">⬇ Descargas</button>
   <div class="side-heading">Bibliotecas</div>
   <button class="side-item" data-folder="Documentos">📄 Documentos</button>
   <button class="side-item" data-folder="Imágenes">🖼 Imágenes</button>
   <button class="side-item" data-folder="Música">🎵 Música</button>
   <button class="side-item" data-folder="Vídeos">🎬 Vídeos</button>
   <div class="side-heading">Equipo</div>
   <button class="side-item" data-folder="Disco local">💽 Disco local</button>
   <button class="side-item" data-folder="Red">🌐 Red</button>
  </aside>
  <div class="explorer-files" id="explorerFiles">
   <div class="filegrid">
    <div class="fileitem"><b>📁</b>Documentos</div>
    <div class="fileitem"><b>🖼️</b>Imágenes</div>
    <div class="fileitem"><b>⬇️</b>Descargas</div>
    <div class="fileitem"><b>💽</b>Disco local</div>
   </div>
   <div class="explorer-note">Cargando archivos del servidor…</div>
  </div>
 </div>
 <div class="explorer-status" id="explorerStatus">Conectando con el servidor…</div>
</div>`},
 system:{title:"Equipo",icon:"🖥️",toolbar:"Equipo　 Organizar",body:`<div class="stats"><div class="stat"><strong id="systemOs">Linux</strong><small>Sistema del servidor</small></div><div class="stat"><strong id="systemWeb">8765</strong><small>Puerto de MKS Desktop</small></div><div class="stat"><strong id="systemMemory">—</strong><small>Memoria total</small></div><div class="stat"><strong id="systemDisk">—</strong><small>Disco disponible</small></div><div class="stat"><strong id="systemApi">Conectando</strong><small>Estado de la API</small></div></div><p id="systemStatus" style="color:#71889b;font-size:12px;margin-top:18px">Consultando datos reales del VPS…</p>`},
 terminal:{title:"Terminal",icon:"⌨️",toolbar:"Sesión de demostración",body:`<div class="terminal"><span>mks@desktop</span>:~$ bienvenida<br><br>MKS Desktop Terminal<br>Esta es una vista de demostración.<br>La ejecución real de comandos todavía no está habilitada.<br><br><span>mks@desktop</span>:~$ <span style="animation:blink 1s infinite">▌</span></div>`},
 monitor:{title:"Monitor del sistema",icon:"📊",toolbar:"Rendimiento en tiempo real",body:`<div class="stats"><div class="stat"><strong id="monitorTotal">—</strong><small>Memoria total</small></div><div class="stat"><strong id="monitorAvailable">—</strong><small>Memoria disponible</small></div><div class="stat"><strong id="monitorUsed">—</strong><small>Memoria en uso</small></div><div class="stat"><strong id="monitorPercent">—</strong><small>Porcentaje utilizado</small></div></div><div class="meter"><span id="monitorMeter" style="width:0"></span></div><p id="monitorStatus" style="color:#71889b;font-size:12px;margin-top:18px">Consultando /proc/meminfo a través de la API…</p>`},
 about:{title:"Acerca de MKS Desktop",icon:"🪟",toolbar:"Información",body:`<div style="text-align:center;padding:20px"><div style="font-size:55px">🪟</div><h2 style="font-weight:400;color:#245b83">MKS Desktop</h2><p>Escritorio web ligero</p><p style="font-size:12px;color:#71889b">Interfaz inspirada en Windows 7 Aero.<br>Versión de prototipo visual.</p></div>`}
};
const desktop=document.getElementById("desktop"),taskapps=document.getElementById("taskapps"),startmenu=document.getElementById("startmenu");
let z=30,seq=0;
const windows={};
function focus(w){z++;w.style.zIndex=z;document.querySelectorAll(".taskapp").forEach(b=>b.classList.toggle("active",b.dataset.win===w.id));}
function openApp(key){
 startmenu.classList.remove("open");
 if(key==="welcome")key="about";
 let w=windows[key];
 if(w){w.classList.remove("hidden");focus(w);return}
 const s=specs[key];if(!s)return;
 w=document.createElement("section");w.className="window";w.id="win-"+key;w.dataset.title=s.title;
 w.style.left=(Math.max(10,Math.min(innerWidth-340,100+seq*24)))+"px";
 w.style.top=(Math.max(12,Math.min(innerHeight-260,65+seq*20)))+"px";seq++;
 w.innerHTML=`<div class="titlebar"><span class="wicon">${s.icon}</span><span class="wtitle">${s.title}</span><div class="wcontrols"><button class="wbtn" data-action="min" title="Minimizar" aria-label="Minimizar">━</button><button class="wbtn" data-action="max" title="Maximizar" aria-label="Maximizar">□</button><button class="wbtn close" data-action="close" title="Cerrar" aria-label="Cerrar">✕</button></div></div><div class="toolbar">${s.toolbar}</div><div class="wcontent">${s.body}</div><div class="status">MKS Desktop</div><div class="resize"></div>`;
 desktop.appendChild(w);windows[key]=w;
 const b=document.createElement("button");b.className="taskapp";b.dataset.win=w.id;b.innerHTML=`<span class="ti">${s.icon}</span><span class="tn">${s.title}</span>`;taskapps.appendChild(b);
 b.onclick=()=>{if(w.classList.contains("hidden")){w.classList.remove("hidden");focus(w)}else if(w.style.zIndex==z){w.classList.add("hidden");b.classList.remove("active")}else focus(w)};
 w.addEventListener("pointerdown",()=>focus(w));
 makeDraggable(w);makeResizable(w);focus(w);initApp(key,w);
}
function makeDraggable(w){
 const bar=w.querySelector(".titlebar");let drag=null;
 bar.addEventListener("pointerdown",e=>{
  if(e.target.closest("button")||w.classList.contains("maximized"))return;
  focus(w);drag={x:e.clientX-w.offsetLeft,y:e.clientY-w.offsetTop};
  bar.setPointerCapture(e.pointerId);
 });
 bar.addEventListener("pointermove",e=>{if(!drag)return;w.style.left=Math.max(0,Math.min(innerWidth-w.offsetWidth,e.clientX-drag.x))+"px";w.style.top=Math.max(0,Math.min(innerHeight-40-w.offsetHeight,e.clientY-drag.y))+"px"});
 bar.addEventListener("pointerup",()=>drag=null);
 bar.addEventListener("dblclick",e=>{if(!e.target.closest("button"))toggleMax(w)});
}
function makeResizable(w){
 const h=w.querySelector(".resize");let start=null;
 h.addEventListener("pointerdown",e=>{if(w.classList.contains("maximized"))return;start={x:e.clientX,y:e.clientY,width:w.offsetWidth,height:w.offsetHeight};h.setPointerCapture(e.pointerId);e.stopPropagation()});
 h.addEventListener("pointermove",e=>{if(!start)return;w.style.width=Math.max(280,start.width+e.clientX-start.x)+"px";w.style.height=Math.max(180,start.height+e.clientY-start.y)+"px"});
 h.addEventListener("pointerup",()=>start=null);
}
function toggleMax(w){
 if(!w || !w.isConnected)return;
 if(!w.classList.contains("maximized")){
  w.dataset.normalGeometry=JSON.stringify({
   left:w.style.left,top:w.style.top,width:w.style.width,height:w.style.height
  });
  w.classList.add("maximized");
 }else{
  w.classList.remove("maximized");
  try{
   const g=JSON.parse(w.dataset.normalGeometry||"{}");
   for(const k of ["left","top","width","height"]){
    if(g[k])w.style[k]=g[k];
    else w.style[k]="";
   }
  }catch(e){}
 }
 const b=w.querySelector('[data-action="max"]');
 if(b){
  b.textContent=w.classList.contains("maximized")?"❐":"□";
  b.title=w.classList.contains("maximized")?"Restaurar":"Maximizar";
  b.setAttribute("aria-label",b.title);
 }
}
document.addEventListener("click",e=>{
 const open=e.target.closest("[data-open]");
 if(open){
  const welcome=document.getElementById("welcome");
  if(welcome && open.closest("#welcome")){
   try{localStorage.setItem("mksWelcomeSeen","1")}catch(e){}
   welcome.classList.add("hidden");
  }
  openApp(open.dataset.open);
  return;
 }
 const act=e.target.closest("[data-action]");
 if(!act)return;
 const w=act.closest(".window");
 if(act.dataset.action==="min"){w.classList.add("hidden");document.querySelectorAll(".taskapp").forEach(b=>{if(b.dataset.win===w.id)b.classList.remove("active")})}
 if(act.dataset.action==="max")toggleMax(w);
 if(act.dataset.action==="close"){
  if(w.id==="welcome"){
   try{localStorage.setItem("mksWelcomeSeen","1")}catch(e){}
  }
  w.remove();delete windows[Object.keys(windows).find(k=>"win-"+k===w.id)];
  document.querySelectorAll(".taskapp").forEach(b=>{if(b.dataset.win===w.id)b.remove()});
 }
});
document.querySelectorAll(".shortcut").forEach(s=>s.addEventListener("keydown",e=>{if(e.key==="Enter")openApp(s.dataset.open)}));
document.getElementById("startBtn").onclick=()=>startmenu.classList.toggle("open");
document.getElementById("closeMenu").onclick=()=>startmenu.classList.remove("open");
document.addEventListener("pointerdown",e=>{if(!startmenu.contains(e.target)&&!e.target.closest("#startBtn")&&!e.target.closest("[data-open]"))startmenu.classList.remove("open")});
function tick(){const d=new Date();document.getElementById("time").textContent=d.toLocaleTimeString("es-CR",{hour:"2-digit",minute:"2-digit"});document.getElementById("date").textContent=d.toLocaleDateString("es-CR",{day:"2-digit",month:"2-digit",year:"numeric"})}

const startSearch=document.getElementById("startSearch");
if(startSearch){
 startSearch.addEventListener("input",()=>{
  const q=startSearch.value.trim().toLocaleLowerCase("es");
  document.querySelectorAll(".program-item").forEach(b=>{
   b.style.display=b.textContent.toLocaleLowerCase("es").includes(q)?"flex":"none";
  });
 });
}
const allPrograms=document.getElementById("allPrograms");
if(allPrograms)allPrograms.onclick=()=>{
 document.querySelectorAll(".program-item").forEach(b=>b.style.display="flex");
 if(startSearch){startSearch.value="";startSearch.focus();}
};
const explorer={path:"Escritorio",history:["Escritorio"],index:0,entries:[],query:"",request:0,loaded:false};
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function formatBytes(value){const n=Number(value)||0;if(n<1024)return n+" B";const units=["KB","MB","GB","TB"];let v=n,u=-1;do{v/=1024;u++}while(v>=1024&&u<units.length-1);return v.toFixed(v>=100?0:v>=10?1:2)+" "+units[u]}
function fileIcon(name,isDir){if(isDir)return "📁";const ext=name.split(".").pop().toLowerCase();if(["png","jpg","jpeg","gif","webp","svg"].includes(ext))return "🖼️";if(["mp3","wav","ogg","flac","m4a"].includes(ext))return "🎵";if(["mp4","mkv","webm","avi","mov"].includes(ext))return "🎬";if(["zip","tar","gz","7z","rar"].includes(ext))return "🗜️";return "📄"}
async function fetchJson(url){const response=await fetch(url,{cache:"no-store"});const data=await response.json().catch(()=>({error:"Respuesta inválida de la API"}));if(!response.ok)throw new Error(data.error||("HTTP "+response.status));return data}
function initApp(key,w){
 if(key==="files")loadExplorer(explorer.path,{push:false});
 if(key==="monitor")loadMonitor(w);
 if(key==="system")loadSystem(w);
}
function currentExplorerWindow(){return document.getElementById("win-files")}
function updateExplorerChrome(w){
 if(!w)return;
 const label=w.querySelector("#explorerPath");if(label)label.textContent=explorer.path||"MKS Files";
 const search=w.querySelector("#explorerSearch");if(search)search.placeholder="Buscar en "+(explorer.path||"MKS Files");
 const back=w.querySelector('[data-explorer="back"]');if(back)back.disabled=explorer.index<=0;
 const forward=w.querySelector('[data-explorer="forward"]');if(forward)forward.disabled=explorer.index>=explorer.history.length-1;
 const up=w.querySelector('[data-explorer="up"]');if(up)up.disabled=!explorer.path;
}
async function loadExplorer(path,{push=true}={}){
 const w=currentExplorerWindow();if(!w)return;
 if(push&&path!==explorer.path){
  explorer.history=explorer.history.slice(0,explorer.index+1);
  explorer.history.push(path);explorer.index=explorer.history.length-1;
 }
 explorer.path=path;explorer.query="";explorer.loaded=false;
 const search=w.querySelector("#explorerSearch");if(search)search.value="";
 const status=w.querySelector("#explorerStatus");if(status)status.textContent="Cargando carpeta del servidor…";
 const area=w.querySelector("#explorerFiles");if(area)area.innerHTML='<div class="explorer-empty">Cargando archivos…</div>';
 updateExplorerChrome(w);
 const ticket=++explorer.request;
 try{
  const data=await fetchJson("/api/files?path="+encodeURIComponent(path));
  if(ticket!==explorer.request)return;
  explorer.entries=Array.isArray(data.files)?data.files:[];explorer.loaded=true;renderExplorer();
 }catch(error){
  if(ticket!==explorer.request)return;
  explorer.entries=[];explorer.loaded=false;
  if(area)area.innerHTML='<div class="explorer-empty">⚠️ '+escapeHtml(error.message)+'<br><br><button class="action" data-explorer="retry">Reintentar</button></div>';
  if(status)status.textContent="No se pudo leer la carpeta";
 }
 updateExplorerChrome(w);
}
function renderExplorer(){
 const w=currentExplorerWindow();if(!w)return;
 const area=w.querySelector("#explorerFiles"),status=w.querySelector("#explorerStatus");if(!area||!status)return;
 const q=explorer.query.trim().toLocaleLowerCase("es");
 const entries=explorer.entries.filter(entry=>String(entry.name).toLocaleLowerCase("es").includes(q));
 if(!entries.length){
  area.innerHTML='<div class="explorer-empty">'+(q?"No hay coincidencias para «"+escapeHtml(q)+"»":"Esta carpeta está vacía")+'</div>';
 }else{
  area.innerHTML='<div class="filegrid">'+entries.map(entry=>{
   const isDir=!!entry.is_dir,name=String(entry.name);
   const attr=isDir?'data-explore-path="'+escapeHtml(explorer.path?explorer.path+"/"+name:name)+'"':'data-file-name="'+escapeHtml(name)+'" data-size="'+(Number(entry.size)||0)+'"';
   return '<div class="fileitem" '+attr+' title="'+escapeHtml(name)+'"><b>'+fileIcon(name,isDir)+'</b><span class="file-label">'+escapeHtml(name)+'</span><small>'+(isDir?"Carpeta":formatBytes(entry.size))+'</small></div>';
  }).join("")+'</div>';
 }
 status.textContent=entries.length+(entries.length===1?" elemento":" elementos")+(q?" · filtro: "+q:"")+" · Servidor real";
 updateExplorerChrome(w);
}
function navigateExplorer(path){loadExplorer(path,{push:true})}
async function showDisk(){
 const w=currentExplorerWindow();if(!w)return;
 const area=w.querySelector("#explorerFiles"),status=w.querySelector("#explorerStatus"),label=w.querySelector("#explorerPath");
 if(label)label.textContent="Disco local";if(status)status.textContent="Consultando almacenamiento…";
 try{
  const d=await fetchJson("/api/system/disk");
  if(area)area.innerHTML='<div class="stats"><div class="stat"><strong>'+formatBytes(d.total_kb*1024)+'</strong><small>Espacio total en '+escapeHtml(d.mount)+'</small></div><div class="stat"><strong>'+formatBytes(d.used_kb*1024)+'</strong><small>Espacio utilizado</small></div><div class="stat"><strong>'+formatBytes(d.available_kb*1024)+'</strong><small>Espacio disponible</small></div><div class="stat"><strong>'+escapeHtml(d.use_percent)+'</strong><small>Porcentaje utilizado</small></div></div><p class="explorer-note">Datos reales obtenidos con df en el VPS.</p>';
  if(status)status.textContent="Almacenamiento real del servidor";
 }catch(error){if(area)area.innerHTML='<div class="explorer-empty">⚠️ '+escapeHtml(error.message)+'</div>';if(status)status.textContent="Error al consultar el disco"}
}
function showNetwork(){
 const w=currentExplorerWindow();if(!w)return;
 const area=w.querySelector("#explorerFiles"),status=w.querySelector("#explorerStatus"),label=w.querySelector("#explorerPath");
 if(label)label.textContent="Red";
 if(area)area.innerHTML='<div class="explorer-empty">🌐<br><br>El descubrimiento de equipos de la red local se implementará en una fase posterior.<br>No se ejecutan escaneos desde el navegador.</div>';
 if(status)status.textContent="Vista de red · sin escaneo activo";
}
async function loadMonitor(w){
 try{
  const d=await fetchJson("/api/system/memory"),total=d.total_kb*1024,available=d.available_kb*1024,used=Math.max(0,total-available),percent=total?Math.round(used/total*100):0;
  const set=(id,value)=>{const el=w.querySelector(id);if(el)el.textContent=value};
  set("#monitorTotal",formatBytes(total));set("#monitorAvailable",formatBytes(available));set("#monitorUsed",formatBytes(used));set("#monitorPercent",percent+"%");
  const meter=w.querySelector("#monitorMeter");if(meter)meter.style.width=percent+"%";
  const status=w.querySelector("#monitorStatus");if(status)status.textContent="Datos reales de /proc/meminfo · Actualizado "+new Date().toLocaleTimeString("es-CR");
 }catch(error){const status=w.querySelector("#monitorStatus");if(status)status.textContent="No se pudo consultar la memoria: "+error.message}
}
async function loadSystem(w){
 try{
  const [health,memory,disk]=await Promise.all([fetchJson("/api/health"),fetchJson("/api/system/memory"),fetchJson("/api/system/disk")]);
  const set=(id,value)=>{const el=w.querySelector(id);if(el)el.textContent=value};
  set("#systemOs","Linux");set("#systemWeb",location.port||"8765");set("#systemMemory",formatBytes(memory.total_kb*1024));set("#systemDisk",formatBytes(disk.available_kb*1024));set("#systemApi",health.status==="ok"?"Activa":"Error");
  const status=w.querySelector("#systemStatus");if(status)status.textContent="Datos reales del VPS · API "+health.service+" · Almacenamiento "+disk.mount;
 }catch(error){const status=w.querySelector("#systemStatus");if(status)status.textContent="No se pudieron consultar todos los datos: "+error.message}
}
setInterval(()=>{const w=windows.monitor;if(w&&!w.classList.contains("hidden"))loadMonitor(w)},15000);
document.addEventListener("click",e=>{
 const folder=e.target.closest("[data-folder]");
 if(folder){const path=folder.dataset.folder;if(path==="Disco local")showDisk();else if(path==="Red")showNetwork();else navigateExplorer(path);return}
 const target=e.target.closest("[data-explore-path]");
 if(target){navigateExplorer(target.dataset.explorePath);return}
 const action=e.target.closest("[data-explorer]");
 if(action){
  const kind=action.dataset.explorer;
  if(kind==="back"&&explorer.index>0){explorer.index--;loadExplorer(explorer.history[explorer.index],{push:false})}
  if(kind==="forward"&&explorer.index<explorer.history.length-1){explorer.index++;loadExplorer(explorer.history[explorer.index],{push:false})}
  if(kind==="up"&&explorer.path)navigateExplorer(explorer.path.split("/").slice(0,-1).join("/"));
  if(kind==="retry")loadExplorer(explorer.path,{push:false});
  return;
 }
 const file=e.target.closest("[data-file-name]");
 if(file){const w=file.closest(".window"),status=w&&w.querySelector("#explorerStatus");if(status)status.textContent=file.dataset.fileName+" · "+formatBytes(file.dataset.size)}
});
document.addEventListener("input",e=>{
 if(e.target.id==="explorerSearch"){explorer.query=e.target.value;renderExplorer()}
});

const welcomeWindow=document.getElementById("welcome");
const welcomeCheckbox=document.getElementById("welcomeNeverShow");
try{
 if(localStorage.getItem("mksWelcomeSeen")==="1" ||
    localStorage.getItem("mksNeverShowWelcome")==="1"){
  if(welcomeWindow)welcomeWindow.classList.add("hidden");
  if(welcomeCheckbox)welcomeCheckbox.checked=localStorage.getItem("mksNeverShowWelcome")==="1";
 }
}catch(e){}
if(welcomeCheckbox){
 welcomeCheckbox.addEventListener("change",()=>{
  try{
   if(welcomeCheckbox.checked){
    localStorage.setItem("mksNeverShowWelcome","1");
    localStorage.setItem("mksWelcomeSeen","1");
   }else{
    localStorage.removeItem("mksNeverShowWelcome");
   }
  }catch(e){}
 });
}
tick();setInterval(tick,15000);

