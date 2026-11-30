const $ = s => document.querySelector(s);
const COLORS = ['#00E5FF','#FFE500','#FF42BD','#00EF62','#168CFF','#FF3045'];
const CORNERS = ['E1','E2','E3','E4','E5','E6'];
const ALL_DATA = window.FLUJOS_DATA;
let screenIndex = 0;
let selectedPlaza = 'sotomayor';
let selectedDay = '2026-11-06';
let minute = 0;
let playing = true;
let timer = null;

const cover = $('#cover');
const app = $('#app');

function showApp(){
  cover.classList.remove('active');
  app.classList.add('active');
  screenIndex = 1;
  render();
}
function showCover(){
  app.classList.remove('active');
  cover.classList.add('active');
  screenIndex = 0;
}
$('#enter').addEventListener('click', showApp);

document.addEventListener('keydown', e => {
  if(e.code !== 'Space') {
    if(e.key === 'Escape') showCover();
    return;
  }
  const target = e.target;
  const tag = target?.tagName?.toLowerCase();
  if(tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
  e.preventDefault();
  if(screenIndex === 0) showApp();
  else togglePlay();
});

function setupDays(){
  const sel = $('#daySelect');
  sel.innerHTML = '';
  let opts;
  if(selectedPlaza === 'sotomayor'){
    opts = [
      ['2026-11-06','Jornada 1: 6 noviembre'],
      ['2026-11-07','Jornada 2: 7 noviembre'],
      ['both','Ambas jornadas']
    ];
  } else if(selectedPlaza === 'mayo'){
    opts = [
      ['2026-11-20','Jornada 1: 20 noviembre'],
      ['2026-11-21','Jornada 2: 21 noviembre'],
      ['both','Ambas jornadas']
    ];
  }
  opts.forEach(([value,label]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    sel.append(option);
  });
  selectedDay = opts[0][0];
}
$('#plazaSelect').addEventListener('change', e => {
  selectedPlaza = e.target.value;
  setupDays();
  minute = 0;
  render();
});
$('#daySelect').addEventListener('change', e => {
  selectedDay = e.target.value;
  minute = 0;
  render();
});

function datesFor(plaza, choice){
  if(plaza === 'sotomayor'){
    if(choice === 'both') return ['2026-11-06','2026-11-07'];
    return ['2026-11-06','2026-11-07'].includes(choice) ? [choice] : ['2026-11-06'];
  }
  if(plaza === 'mayo'){
    if(choice === 'both') return ['2026-11-20','2026-11-21'];
    return ['2026-11-20','2026-11-21'].includes(choice) ? [choice] : ['2026-11-20'];
  }
  return [];
}
function rowAt(plaza, corner, dates, idx){
  const records = dates.map(date => ALL_DATA[plaza]?.corners?.[corner]?.[date]?.[idx] || null).filter(Boolean);
  if(!records.length) return null;
  if(records.length === 1) return records[0];
  const sum = key => {
    const vals = records.map(r => r[key]).filter(v => typeof v === 'number');
    return vals.length ? vals.reduce((a,b)=>a+b,0) : null;
  };
  return {
    minute: idx + 1,
    time: records.map(r=>r.time).filter(Boolean).join(' / '),
    pedestrians: sum('pedestrians'),
    A:sum('A'), B:sum('B'), C:sum('C'), D:sum('D'), paused:sum('paused')
  };
}
function rowsFor(plaza, choice, idx){
  const dates = datesFor(plaza, choice);
  return CORNERS.map(c => rowAt(plaza,c,dates,idx));
}
function intensitySize(n){
  if(n === null || n === undefined) return 0;
  return n <= 10 ? 11 : n <= 21 ? 15 : n <= 32 ? 19 : 22;
}
function buildRows(container, plaza, choice, idx){
  const rows = rowsFor(plaza, choice, idx);
  container.innerHTML =
    '<div class="panel-title">TIEMPO</div>' +
    rows.map((r,i)=>`<div class="time-row">
      <span>${CORNERS[i]}</span><span>${r?.time || '—'}</span>
      <span class="count">${r?.minute || '—'}</span></div>`).join('');
}
function flowPath(left, yy, right, destY, index, branch, strand, compact=false){
  // Variaciones orgánicas por trayectoria: cada esquina conserva su color
  // y las curvas convergen progresivamente hacia el color del transporte.
  const spread = (strand - 5.5) * 8.5;
  const wave = Math.sin((strand + 1) * 1.17 + index * .63) * 28;
  const cross = Math.cos((strand + 2) * .79 + index * .42) * 42;
  const control1Y = yy + spread + (branch === 0 ? -24 : 30) + wave;
  const control2Y = destY + spread * .34 + (branch === 0 ? -48 : 45) + cross;
  const control1X = compact ? 430 + (strand % 4) * 38 : 250 + (strand % 4) * 24;
  const control2X = compact ? 980 + ((strand + index) % 5) * 48 : 535 + ((strand + index) % 5) * 28;
  const endY = destY + (strand - 5.5) * 1.25;
  return `M ${left} ${yy} C ${control1X} ${control1Y}, ${control2X} ${control2Y}, ${right} ${endY}`;
}
function svgGraph(svg, plaza, choice, idx, compact=false){
  const rows = rowsFor(plaza, choice, idx);
  const h = compact ? 420 : 590;
  const viewW = compact ? 1700 : 1000;
  const y = compact ? [43,109,175,241,307,373] : [55,145,235,325,415,505];
  const left = compact ? 190 : 115;
  const right = compact ? 1620 : 875;
  const t1 = compact ? 145 : 160;
  const t2 = compact ? 315 : 420;
  const metro = plaza === 'mayo' ? 'SUBTE' : 'METRO';
  const bus = plaza === 'mayo' ? 'COLECTIVO' : 'MICRO';
  let markup = '';
  rows.forEach((r,i)=>{
    if(!r || typeof r.pedestrians !== 'number') return;
    const n = Math.max(0, Math.floor(r.pedestrians));
    const color = COLORS[i];
    // La leyenda define el diámetro del nodo de origen:
    // 11 px (<=10), 15 px (11-21), 19 px (22-32), 22 px (>=33).
    const diameter = intensitySize(n);
    const destinations = [t1,t2];
    const paths = [];
    const strandCount = 12;

    destinations.forEach((destY,branch)=>{
      const destinationColor = branch===0 ? '#C026FF' : '#FF9B18';
      for(let strand=0; strand<strandCount; strand++){
        const d = flowPath(left,y[i],right,destY,i,branch,strand,compact);
        paths.push({d,branch,strand,destY});
        const gradientId = `grad-${plaza}-${i}-${branch}-${strand}-${compact?'c':'f'}`;
        const opacity = .11 + (strand%4)*.025;
        markup += `<defs><linearGradient id="${gradientId}" x1="${left}" y1="${y[i]}" x2="${right}" y2="${destY}" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${color}"/><stop offset="52%" stop-color="${color}"/>
          <stop offset="100%" stop-color="${destinationColor}"/></linearGradient></defs>`;
        markup += `<path class="flow-filament" d="${d}" stroke="url(#${gradientId})" opacity="${opacity}"/>`;
      }
    });

    // Una partícula por persona contabilizada. Se reparte visualmente entre
    // las trayectorias y ambos destinos; no implica una asignación estadística.
    for(let person=0; person<n; person++){
      const branch = person % 2;
      const strand = (person * 7 + i * 3) % strandCount;
      const route = paths[branch * strandCount + strand];
      const duration = 4.0 + ((person*7+i*3)%13)*.16;
      const delay = -((person*.137 + i*.31) % duration);
      // Cada círculo móvil adopta exactamente el diámetro de la leyenda
      // según el total de peatones de SU esquina en el minuto seleccionado.
      const particleRadius = diameter / 2;
      const haloRadius = particleRadius * 1.65;
      markup += `<g class="flow-particle" opacity=".98">
        <circle r="${haloRadius}" fill="${color}" opacity=".20"/>
        <circle r="${particleRadius}" fill="${color}" stroke="#ffffff" stroke-opacity=".18" stroke-width=".7" filter="url(#glow)"/>
        <animateMotion dur="${duration}s" begin="${delay}s" repeatCount="indefinite" path="${route.d}"/>
      </g>`;
    }

    markup += `<circle cx="${left}" cy="${y[i]}" r="${diameter/2+9}" fill="${color}" opacity=".17" filter="url(#softBlur)"/>
      <circle cx="${left}" cy="${y[i]}" r="${diameter/2}" fill="${color}" filter="url(#glow)"/>
      <text x="${left-24}" y="${y[i]-17}" text-anchor="end" class="corner-label">${CORNERS[i]}</text>
      <text x="${left-24}" y="${y[i]-2}" text-anchor="end" class="corner-count">${n} pers.</text>`;
  });

  const ringR = compact ? 37 : 58;
  const iconScale = compact ? .62 : 1;
  // Pictograma de tren/metro dibujado en SVG, no un carácter tipográfico.
  markup += `<circle class="transport-ring" cx="${right}" cy="${t1}" r="${ringR}" stroke="#C026FF" style="color:#C026FF"/>
    <g transform="translate(${right-19*iconScale} ${t1-31*iconScale}) scale(${iconScale})" fill="none" stroke="#D34AFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="2" width="32" height="37" rx="6"/>
      <rect x="8" y="8" width="22" height="15" rx="2"/>
      <path d="M9 29h20M11 39l-5 7M27 39l5 7M13 34h.1M25 34h.1"/>
    </g>
    <text x="${right}" y="${t1+ringR*.48}" text-anchor="middle" class="transport-label">${metro}</text>`;
  // Pictograma de micro/colectivo con parabrisas, carrocería y ruedas.
  markup += `<circle class="transport-ring" cx="${right}" cy="${t2}" r="${ringR}" stroke="#FF9B18" style="color:#FF9B18"/>
    <g transform="translate(${right-20*iconScale} ${t2-31*iconScale}) scale(${iconScale})" fill="none" stroke="#FFAE2E" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="34" height="40" rx="5"/>
      <path d="M7 9h26v16H7zM7 30h26M11 43v4M29 43v4"/>
      <circle cx="11" cy="35" r="2.2" fill="#FFAE2E"/><circle cx="29" cy="35" r="2.2" fill="#FFAE2E"/>
    </g>
    <text x="${right}" y="${t2+ringR*.48}" text-anchor="middle" class="transport-label">${bus}</text>`;
  svg.setAttribute('viewBox',`0 0 ${viewW} ${h}`);
  // En la vista comparativa cada gráfico ocupa todo el ancho de su fila,
  // manteniendo las dos composiciones apiladas sin modificar la interfaz.
  svg.setAttribute('preserveAspectRatio', compact ? 'none' : 'xMidYMid meet');
  svg.innerHTML = `<defs>
    <filter id="glow"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="softBlur"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>${markup}`;
  if(!playing && svg.pauseAnimations) svg.pauseAnimations();
}
function setPlazaLabel(plaza, selector){
  const el = $(selector);
  el.innerHTML = plaza === 'mayo' ? 'PLAZA<br>DE MAYO' : 'PLAZA<br>SOTOMAYOR';
}
function render(){
  const missing = $('#missingView');
  $('#singleView').classList.remove('hidden');
  if(missing) missing.classList.add('hidden');

  const plaza = selectedPlaza;
  setPlazaLabel(plaza,'#plazaVertical');
  buildRows($('#timeRows'),plaza,selectedDay,minute);
  svgGraph($('#flowSvg'),plaza,selectedDay,minute,false);
  $('#stepLabel').textContent = `MINUTO ${minute+1} / 10`;

  const dateLabel = selectedDay === 'both' ? 'ambas jornadas' :
    (selectedDay === '2026-11-06' ? '6 noviembre' :
    selectedDay === '2026-11-07' ? '7 noviembre' :
    selectedDay === '2026-11-20' ? '20 noviembre' : '21 noviembre');
  $('#sourceNote').textContent = `Datos: registro peatonal ${plaza==='mayo'?'Plaza de Mayo':'Plaza Sotomayor'} · ${dateLabel}`;
  updatePlayButtons();
}
function updatePlayButtons(){
  const label = playing ? 'Ⅱ PAUSAR' : '▶ INICIAR';
  $('#playPause').textContent = label;
}
function tick(){
  minute = (minute+1)%10;
  render();
}
function startTimer(){
  clearInterval(timer);
  timer = setInterval(()=>{
    if(playing && app.classList.contains('active')) tick();
  },10000);
}
function togglePlay(){
  playing = !playing;
  document.querySelectorAll('svg').forEach(svg=>{
    if(playing && svg.unpauseAnimations) svg.unpauseAnimations();
    else if(!playing && svg.pauseAnimations) svg.pauseAnimations();
  });
  updatePlayButtons();
}
$('#playPause').addEventListener('click',togglePlay);
function renderInitial(){
  setupDays();
  startTimer();
  render();
}
renderInitial();

// Portada: partículas en movimiento de los seis colores.
const canvas = $('#coverCanvas');
const ctx = canvas.getContext('2d');
let points = [];
function resizeCover(){
  canvas.width = innerWidth*devicePixelRatio;
  canvas.height = innerHeight*devicePixelRatio;
  ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
  points = [];
  const w=innerWidth,h=innerHeight;
  COLORS.forEach((color,i)=>{
    for(let j=0;j<90;j++){
      points.push({
        x:w*(.08+i*.15)+(Math.random()-.5)*w*.23,
        y:h*.5+(Math.random()-.5)*h*.85,
        vx:(Math.random()-.5)*.55,
        vy:(Math.random()-.5)*.55,
        r:Math.random()*2+.5,color
      });
    }
  });
}
function drawCover(){
  const w=innerWidth,h=innerHeight;
  ctx.clearRect(0,0,w,h);
  points.forEach(p=>{
    p.x+=p.vx;p.y+=p.vy;
    if(p.x<0||p.x>w)p.vx*=-1;
    if(p.y<0||p.y>h)p.vy*=-1;
    ctx.beginPath();ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=12;
    ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();
  });
  requestAnimationFrame(drawCover);
}
addEventListener('resize',resizeCover);
resizeCover();
drawCover();
