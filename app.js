import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getDatabase, ref, set, update, push, onValue, get, serverTimestamp, remove } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

let uid = null;
let myPhone = localStorage.getItem("myPhone") || "";
let watchId = null;
let map, myMarker;
let otherMarkers = {};
let activeShares = {};

const $ = (id) => document.getElementById(id);
const cleanPhone = (v) => (v || "").replace(/\D/g, "");
const pairId = (a,b) => [a,b].sort().join("_");
const setStatus = (t) => $("status").textContent = t;

$("myPhone").value = myPhone;

function initMap(){
  map = L.map("map").setView([39,35],5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);
}

async function saveProfile(showAlert=true){
  const phone = cleanPhone($("myPhone").value || myPhone);
  if(phone.length < 10) return alert("Numarayı ülke kodu ile yaz. Örnek: 905551112233");
  myPhone = phone;
  localStorage.setItem("myPhone", phone);
  await set(ref(db, "profiles/" + phone), { phone, uid, updatedAt: Date.now() });
  $("profileInfo").textContent = "Kayıtlı numara: " + phone;
  listenRequests();
  listenShares();
  if(showAlert) alert("Numaran kaydedildi.");
}

async function sendRequest(){
  await saveProfile(false);
  const target = cleanPhone($("targetPhone").value);
  if(target.length < 10) return alert("Karşı taraf numarasını doğru yaz.");
  if(target === myPhone) return alert("Kendi numarana istek gönderemezsin.");

  const r = push(ref(db, "requests"));
  await set(r, {
    fromPhone: myPhone,
    toPhone: target,
    fromUid: uid,
    status: "pending",
    createdAt: Date.now()
  });
  alert("İstek gönderildi. Karşı taraf uygulamayı açıp kabul etmeli.");
}

function listenRequests(){
  if(!myPhone) return;
  onValue(ref(db, "requests"), (snap) => {
    const box = $("requests");
    box.innerHTML = "";
    let found = false;
    snap.forEach(child => {
      const r = child.val();
      if(r.toPhone === myPhone && r.status === "pending"){
        found = true;
        const el = document.createElement("div");
        el.className = "item";
        el.innerHTML = `<strong>${r.fromPhone}</strong><span>Bu kişi seninle konum paylaşmak istiyor.</span>`;
        const actions = document.createElement("div");
        actions.className = "actions";

        const accept = document.createElement("button");
        accept.textContent = "Kabul et";
        accept.onclick = () => acceptRequest(child.key, r);

        const reject = document.createElement("button");
        reject.className = "secondary";
        reject.textContent = "Reddet";
        reject.onclick = () => update(ref(db, "requests/" + child.key), {status:"rejected"});

        actions.append(accept, reject);
        el.appendChild(actions);
        box.appendChild(el);
      }
    });
    if(!found){ box.textContent = "Henüz istek yok."; box.classList.add("empty"); }
    else box.classList.remove("empty");
  });
}

async function acceptRequest(requestId, r){
  const id = pairId(r.fromPhone, r.toPhone);
  await set(ref(db, "shares/" + id), {
    phones: { [r.fromPhone]: true, [r.toPhone]: true },
    users: { [r.fromUid]: true, [uid]: true },
    active: true,
    updatedAt: Date.now()
  });
  await update(ref(db, "requests/" + requestId), { status: "accepted" });
  alert("İstek kabul edildi. İkiniz de konum paylaşmayı başlatınca haritada görünecek.");
}

function listenShares(){
  if(!myPhone) return;
  onValue(ref(db, "shares"), (snap) => {
    const box = $("shares");
    box.innerHTML = "";
    activeShares = {};
    let found = false;

    snap.forEach(child => {
      const s = child.val();
      const phones = s.phones || {};
      if(s.active && phones[myPhone]){
        found = true;
        activeShares[child.key] = s;
        const other = Object.keys(phones).find(p => p !== myPhone) || "Bilinmiyor";
        const el = document.createElement("div");
        el.className = "item";
        el.innerHTML = `<strong>${other}</strong><span>Aktif izinli eşleşme</span>`;
        const actions = document.createElement("div");
        actions.className = "actions";

        const stop = document.createElement("button");
        stop.className = "danger";
        stop.textContent = "Eşleşmeyi bitir";
        stop.onclick = () => update(ref(db, "shares/" + child.key), {active:false, updatedAt:Date.now()});

        actions.append(stop);
        el.appendChild(actions);
        box.appendChild(el);
        listenLocations(child.key);
      }
    });

    if(!found){ box.textContent = "Henüz eşleşme yok."; box.classList.add("empty"); }
    else box.classList.remove("empty");
  });
}

function listenLocations(shareId){
  onValue(ref(db, "shares/" + shareId + "/locations"), (snap) => {
    snap.forEach(child => {
      const loc = child.val();
      if(!loc || !loc.lat || !loc.lng) return;
      const latlng = [loc.lat, loc.lng];
      const label = loc.phone === myPhone ? "Ben" : loc.phone;

      if(loc.phone === myPhone){
        if(!myMarker) myMarker = L.marker(latlng).addTo(map).bindPopup(label);
        else myMarker.setLatLng(latlng);
      } else {
        const key = shareId + "_" + child.key;
        if(!otherMarkers[key]) otherMarkers[key] = L.marker(latlng).addTo(map).bindPopup(label);
        else otherMarkers[key].setLatLng(latlng);
      }
    });
  });
}

async function publishLocation(pos){
  const shares = Object.keys(activeShares);
  if(!myPhone || shares.length === 0){
    $("locInfo").textContent = "Konum alındı ama kabul edilmiş eşleşme yok.";
    return;
  }

  const { latitude, longitude, accuracy } = pos.coords;
  $("locInfo").textContent = `Konum paylaşılıyor. Hassasiyet: ${Math.round(accuracy)} m`;
  map.setView([latitude, longitude], 15);

  for(const shareId of shares){
    await set(ref(db, `shares/${shareId}/locations/${uid}`), {
      uid, phone: myPhone, lat: latitude, lng: longitude, accuracy, updatedAt: Date.now()
    });
  }
}

function startLocation(){
  if(!navigator.geolocation) return alert("Bu cihaz konum desteklemiyor.");
  if(!myPhone) return alert("Önce kendi numaranı kaydet.");
  watchId = navigator.geolocation.watchPosition(publishLocation, (err) => {
    alert("Konum izni alınamadı: " + err.message);
  }, { enableHighAccuracy:true, maximumAge:5000, timeout:15000 });
}

function stopLocation(){
  if(watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  $("locInfo").textContent = "Konum paylaşımı durdu.";
}

$("saveBtn").onclick = () => saveProfile(true);
$("sendBtn").onclick = sendRequest;
$("startBtn").onclick = startLocation;
$("stopBtn").onclick = stopLocation;

onAuthStateChanged(auth, async (user) => {
  if(!user) return;
  uid = user.uid;
  setStatus("Hazır");
  initMap();
  if(myPhone) await saveProfile(false);
});

signInAnonymously(auth).catch(e => {
  setStatus("Hata");
  alert("Firebase giriş hatası: " + e.message);
});

if("serviceWorker" in navigator){
  navigator.serviceWorker.register("./sw.js").catch(()=>{});
}
