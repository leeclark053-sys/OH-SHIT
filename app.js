const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const KEY = "underPressureReadings";
const PASS = "underPressurePasscode";

let timerSeconds = 300;
let timerInterval = null;

function loadReadings(){ return JSON.parse(localStorage.getItem(KEY) || "[]"); }
function saveReadings(r){ localStorage.setItem(KEY, JSON.stringify(r)); }

function classify(sys, dia, symptoms){
  const seriousSymptoms = ["Chest pain","Breathlessness","Weakness/numbness","Confusion"];
  const hasSerious = symptoms.some(s => seriousSymptoms.includes(s));
  const hasVisualOrHead = symptoms.includes("Blurred vision") || symptoms.includes("Neck stiffness");
  const headache = Number($("#headache")?.value || 0);

  if(sys >= 180 || dia >= 120 || (hasSerious && (sys >= 140 || dia >= 90))) {
    return {
      level:"red",
      title:"Red flag reading",
      message:"This reading or symptom pattern may need urgent medical advice. If you have chest pain, breathlessness, weakness/numbness, confusion, severe headache or worsening vision changes, seek urgent help now."
    };
  }
  if(sys >= 160 || dia >= 100 || ((hasVisualOrHead || headache >= 7) && (sys >= 150 || dia >= 95))) {
    return {
      level:"orange",
      title:"Significantly raised",
      message:"Rest quietly for 10–15 minutes and repeat the reading. If symptoms worsen, the reading rises, or you feel unsafe, seek medical advice."
    };
  }
  if(sys >= 140 || dia >= 90) {
    return {
      level:"amber",
      title:"Raised reading",
      message:"This is raised. Rest and consider repeating. If readings stay raised, discuss with your GP or clinic."
    };
  }
  return {level:"green", title:"Saved", message:"Reading recorded."};
}

function formatDate(iso){
  return new Date(iso).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});
}
function dateCutoff(range){
  const d = new Date();
  if(range==="day"){ d.setHours(0,0,0,0); return d; }
  if(range==="week"){ d.setDate(d.getDate()-7); return d; }
  if(range==="month"){ d.setDate(d.getDate()-30); return d; }
  if(range==="year"){ d.setFullYear(d.getFullYear()-1); return d; }
  return new Date(0);
}
function filtered(range){
  const cutoff = dateCutoff(range);
  return loadReadings().filter(r => new Date(r.createdAt) >= cutoff).sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt));
}
function showAlert(flag){
  const box = $("#alertBox");
  box.className = `alert-card ${flag.level}`;
  box.innerHTML = `<div>${flag.title}</div><p>${flag.message}</p>`;
  box.classList.remove("hidden");
}

function updateTimerDisplay(){
  const m = String(Math.floor(timerSeconds/60)).padStart(2,"0");
  const s = String(timerSeconds%60).padStart(2,"0");
  $("#timerDisplay").textContent = `${m}:${s}`;
}

$$(".tab").forEach(btn => btn.addEventListener("click", ()=>{
  $$(".tab").forEach(b=>b.classList.remove("active"));
  $$(".panel").forEach(p=>p.classList.remove("active"));
  btn.classList.add("active");
  $("#" + btn.dataset.tab).classList.add("active");
  renderAll();
}));

$$(".timer-buttons button").forEach(btn=>btn.addEventListener("click", ()=>{
  $$(".timer-buttons button").forEach(b=>b.classList.remove("selected"));
  btn.classList.add("selected");
  timerSeconds = Number(btn.dataset.mins)*60;
  updateTimerDisplay();
}));

$("#startTimer").addEventListener("click", ()=>{
  if(timerInterval){ clearInterval(timerInterval); timerInterval=null; $("#startTimer").textContent="Start timer"; return; }
  $("#startTimer").textContent="Stop timer";
  timerInterval=setInterval(()=>{
    timerSeconds--;
    updateTimerDisplay();
    if(timerSeconds<=0){
      clearInterval(timerInterval); timerInterval=null;
      $("#startTimer").textContent="Start timer";
      navigator.vibrate?.([200,100,200]);
      alert("Timer complete. Take your BP now.");
    }
  },1000);
});

$("#standingToggle").addEventListener("change", e=>{
  $("#standingFields").classList.toggle("hidden", !e.target.checked);
});
$("#headache").addEventListener("input", e=>$("#headacheVal").textContent=e.target.value);

$("#bpForm").addEventListener("submit", e=>{
  e.preventDefault();
  const symptoms = $$(".symptom:checked").map(x=>x.value);
  const headache = Number($("#headache").value);
  if(headache>0) symptoms.push(`Headache ${headache}/10`);
  const sys = Number($("#sys").value), dia = Number($("#dia").value);
  const flag = classify(sys, dia, symptoms);

  const reading = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    sys, dia,
    pulse: Number($("#pulse").value) || null,
    standing: $("#standingToggle").checked ? {
      sys: Number($("#standSys").value) || null,
      dia: Number($("#standDia").value) || null,
      pulse: Number($("#standPulse").value) || null,
      time: $("#standingTime").value
    } : null,
    symptoms,
    notes: $("#notes").value.trim(),
    flag
  };
  const data = loadReadings();
  data.push(reading);
  saveReadings(data);
  showAlert(flag);
  e.target.reset();
  $("#headache").value=0; $("#headacheVal").textContent="0";
  $("#standingFields").classList.add("hidden");
  renderAll();
});

function renderHistory(){
  const rows = filtered($("#historyRange").value).reverse();
  $("#readingsTable").innerHTML = rows.map(r=>`
    <tr>
      <td>${formatDate(r.createdAt)}</td>
      <td><b>${r.sys}/${r.dia}</b></td>
      <td>${r.pulse ?? ""}</td>
      <td>${r.standing ? `${r.standing.sys||""}/${r.standing.dia||""}<br>${r.standing.pulse||""} bpm<br>${r.standing.time}` : ""}</td>
      <td><span class="badge ${r.flag.level}">${r.flag.level}</span></td>
      <td>${r.symptoms.join(", ")}${r.notes ? `<br><small>${r.notes}</small>`:""}</td>
      <td><button onclick="deleteReading('${r.id}')">Delete</button></td>
    </tr>
  `).join("") || `<tr><td colspan="7">No readings yet.</td></tr>`;

  const all = filtered($("#historyRange").value);
  const avg = arr => arr.length ? Math.round(arr.reduce((a,b)=>a+b,0)/arr.length) : "—";
  const highest = all.length ? all.reduce((m,r)=> r.sys+r.dia > m.sys+m.dia ? r:m, all[0]) : null;
  $("#summaryCards").innerHTML = `
    <div class="summary-card">Readings<b>${all.length}</b></div>
    <div class="summary-card">Avg BP<b>${avg(all.map(r=>r.sys))}/${avg(all.map(r=>r.dia))}</b></div>
    <div class="summary-card">Avg pulse<b>${avg(all.filter(r=>r.pulse).map(r=>r.pulse))}</b></div>
    <div class="summary-card">Highest<b>${highest ? `${highest.sys}/${highest.dia}` : "—"}</b></div>
  `;
}
window.deleteReading = id => {
  if(confirm("Delete this reading?")){
    saveReadings(loadReadings().filter(r=>r.id!==id));
    renderAll();
  }
};

function drawChart(){
  const c = $("#chart"), ctx = c.getContext("2d");
  ctx.clearRect(0,0,c.width,c.height);
  const data = filtered($("#graphRange").value);
  ctx.fillStyle="#0b1f3a"; ctx.font="22px -apple-system"; ctx.fillText("Under Pressure readings",30,35);
  if(!data.length){ ctx.font="18px -apple-system"; ctx.fillText("No readings for this range.",30,80); return; }

  const pad=55, w=c.width-pad*2, h=c.height-95;
  const vals = data.flatMap(r=>[$("#graphType").value==="pulse" ? r.pulse||0 : r.sys, $("#graphType").value==="pulse" ? r.pulse||0 : r.dia]).filter(Boolean);
  let min = Math.max(0, Math.min(...vals)-15), max = Math.max(...vals)+15;
  if($("#graphType").value!=="pulse"){ min = Math.min(min,50); max = Math.max(max,200); }
  const x = i => pad + (data.length===1 ? w/2 : i*w/(data.length-1));
  const y = v => pad + h - ((v-min)/(max-min))*h;

  ctx.strokeStyle="#d8e2ee"; ctx.lineWidth=1;
  for(let i=0;i<5;i++){ const yy=pad+i*h/4; ctx.beginPath(); ctx.moveTo(pad,yy); ctx.lineTo(pad+w,yy); ctx.stroke(); }
  ctx.fillStyle="#65758b"; ctx.font="13px -apple-system";
  ctx.fillText(String(Math.round(max)),10,pad+5); ctx.fillText(String(Math.round(min)),10,pad+h);

  const type=$("#graphType").value;
  function line(key,colorName){
    ctx.beginPath(); ctx.lineWidth=3; ctx.strokeStyle=colorName;
    data.forEach((r,i)=>{ const val = r[key]; if(i===0)ctx.moveTo(x(i),y(val)); else ctx.lineTo(x(i),y(val)); });
    ctx.stroke();
    data.forEach((r,i)=>{ ctx.beginPath(); ctx.fillStyle = r.flag.level==="red" ? "#c1121f" : colorName; ctx.arc(x(i),y(r[key]),5,0,Math.PI*2); ctx.fill(); });
  }
  if(type==="bar"){
    const bw=Math.max(8,w/data.length*.45);
    data.forEach((r,i)=>{
      ctx.fillStyle = r.flag.level==="red" ? "#c1121f" : "#1768ac";
      ctx.fillRect(x(i)-bw, y(r.sys), bw, pad+h-y(r.sys));
      ctx.fillStyle="#7aa6d8"; ctx.fillRect(x(i)+2, y(r.dia), bw, pad+h-y(r.dia));
    });
  } else if(type==="scatter"){
    data.forEach((r,i)=>{
      ctx.fillStyle="#1768ac"; ctx.beginPath(); ctx.arc(x(i),y(r.sys),6,0,Math.PI*2); ctx.fill();
      ctx.fillStyle="#0b1f3a"; ctx.beginPath(); ctx.arc(x(i),y(r.dia),6,0,Math.PI*2); ctx.fill();
    });
  } else if(type==="pulse"){
    line("pulse","#1768ac");
  } else if(type==="standing"){
    line("sys","#1768ac");
    ctx.strokeStyle="#c1121f"; ctx.lineWidth=3; ctx.beginPath();
    data.filter(r=>r.standing?.sys).forEach((r,idx,arr)=>{
      const i=data.indexOf(r); if(idx===0)ctx.moveTo(x(i),y(r.standing.sys)); else ctx.lineTo(x(i),y(r.standing.sys));
    }); ctx.stroke();
  } else {
    line("sys","#1768ac"); line("dia","#0b1f3a");
  }
  ctx.fillStyle="#0b1f3a"; ctx.font="14px -apple-system"; ctx.fillText("Systolic / main line", pad, c.height-24);
}

function createPdf(){
  const range = $("#pdfRange").value;
  const data = filtered(range);
  const name = $("#reportName").value || "Patient";
  const avg = arr => arr.length ? Math.round(arr.reduce((a,b)=>a+b,0)/arr.length) : "—";
  const red = data.filter(r=>r.flag.level==="red" || r.flag.level==="orange").length;
  const rows = data.map(r=>`<tr><td>${formatDate(r.createdAt)}</td><td>${r.sys}/${r.dia}</td><td>${r.pulse||""}</td><td>${r.standing?`${r.standing.sys||""}/${r.standing.dia||""}, ${r.standing.pulse||""} bpm, ${r.standing.time}`:""}</td><td>${r.flag.level}</td><td>${r.symptoms.join(", ")} ${r.notes? " — "+r.notes:""}</td></tr>`).join("");
  const html = `<!doctype html><html><head><title>Under Pressure Report</title><style>
    body{font-family:Arial;padding:24px;color:#142033} h1{color:#0b1f3a} table{width:100%;border-collapse:collapse;font-size:12px}td,th{border:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}.box{display:inline-block;border:1px solid #ddd;padding:12px;margin:6px;border-radius:8px} .warn{background:#fff0f0}
  </style></head><body>
  <h1>Under Pressure — BP Report</h1>
  <p><b>Name:</b> ${name}<br><b>Range:</b> ${range}<br><b>Created:</b> ${new Date().toLocaleString("en-GB")}</p>
  <div class="box"><b>Readings</b><br>${data.length}</div>
  <div class="box"><b>Average BP</b><br>${avg(data.map(r=>r.sys))}/${avg(data.map(r=>r.dia))}</div>
  <div class="box"><b>Average pulse</b><br>${avg(data.filter(r=>r.pulse).map(r=>r.pulse))}</div>
  <div class="box warn"><b>Orange/red flags</b><br>${red}</div>
  <h2>Full table</h2><table><thead><tr><th>Date/time</th><th>BP</th><th>Pulse</th><th>Standing</th><th>Flag</th><th>Symptoms/notes</th></tr></thead><tbody>${rows}</tbody></table>
  <p><small>This report is generated from an offline personal tracking app and is not a medical diagnosis.</small></p>
  </body></html>`;
  const win = window.open("", "_blank");
  win.document.write(html); win.document.close(); win.focus(); win.print();
}

function renderAll(){ renderHistory(); drawChart(); }
$("#historyRange").addEventListener("change", renderAll);
$("#graphRange").addEventListener("change", drawChart);
$("#graphType").addEventListener("change", drawChart);
$("#makePdf").addEventListener("click", createPdf);

$("#exportJson").addEventListener("click", ()=>{
  const blob = new Blob([JSON.stringify(loadReadings(),null,2)], {type:"application/json"});
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download="under-pressure-backup.json"; a.click();
});
$("#importJson").addEventListener("change", e=>{
  const f=e.target.files[0]; if(!f)return;
  const reader=new FileReader();
  reader.onload=()=>{ try{ saveReadings(JSON.parse(reader.result)); renderAll(); alert("Backup imported."); }catch{ alert("Could not import file."); } };
  reader.readAsText(f);
});
$("#clearData").addEventListener("click", ()=>{
  if(confirm("Delete all readings?")){ localStorage.removeItem(KEY); renderAll(); }
});
$("#savePasscode").addEventListener("click", ()=>{
  const p=$("#passcode").value;
  if(p) localStorage.setItem(PASS,p); else localStorage.removeItem(PASS);
  alert("Privacy setting saved.");
});
$("#lockBtn").addEventListener("click", ()=>{
  const p=localStorage.getItem(PASS);
  if(!p){ alert("Set a passcode in Settings first."); return; }
  const entered=prompt("Enter app passcode");
  if(entered!==p){ document.body.innerHTML="<main style='padding:30px;font-family:-apple-system'><h1>Locked</h1><p>Refresh and enter the correct passcode.</p></main>"; }
});

if("serviceWorker" in navigator){ navigator.serviceWorker.register("sw.js"); }
updateTimerDisplay();
renderAll();
