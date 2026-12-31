var ArTopik26Mutya = pc.createScript('arTopik26Mutya');

// Atribut opsional yang bisa diisi lewat Inspector PlayCanvas (data_sampah.json)
ArTopik26Mutya.attributes.add('jsonAsset', {
    type: 'asset',
    assetType: 'json',
    title: 'Data Sampah JSON (Opsional)'
});

// Data bawaan (Offline Cache) jika file JSON gagal dimuat atau internet mati
var OFFLINE_CACHE = {
    topik_no: 26,
    judul: 'AR Edukasi Pemilahan Sampah Cerdas',
    pembuat: 'Mutya Naffisa Kusziana - 42240207',
    status_mode: 'OFFLINE_CACHE',
    daftar_sampah: [
        { nama: 'Daun Kering', kategori: 'ORGANIK', warna: [0.22, 0.72, 0.35], poin: 10 },
        { nama: 'Kulit Pisang', kategori: 'ORGANIK', warna: [0.85, 0.78, 0.25], poin: 10 },
        { nama: 'Botol Plastik', kategori: 'ANORGANIK', warna: [0.20, 0.60, 0.90], poin: 10 },
        { nama: 'Kaleng Minuman', kategori: 'ANORGANIK', warna: [0.70, 0.72, 0.75], poin: 10 },
        { nama: 'Baterai Bekas', kategori: 'B3', warna: [0.90, 0.25, 0.25], poin: 15 },
        { nama: 'Lampu Neon Pecah', kategori: 'B3', warna: [0.65, 0.20, 0.75], poin: 15 }
    ]
};

ArTopik26Mutya.prototype.initialize = function () {
    this.namaLengkap = 'Mutya Naffisa Kusziana';
    this.nim = '42240207';
    this.skor = 0;
    this.modeAR = false;
    this.videoEl = null;
    this.mediaStream = null;
    this.audioCtx = null;

    // Variabel FPS & Orbit
    this.frameCount = 0;
    this.fpsTimer = 0;
    this.fps = 0;
    this.isDragging = false;
    this.lastX = 0;
    this.orbitYaw = 0;
    this.sampahTerpilih = false;

    // Referensi Entity di Hierarchy
    this.cameraEntity = this.app.root.findByName('Camera');
    this.arenaEntity = this.app.root.findByName('ArenaSampah');
    this.sampahEntity = this.app.root.findByName('Sampah_Aktif');

    // 1. Paksa canvas & kamera transparan agar video kamera di belakang terlihat
    this.siapkanTransparansiCanvas();

    // 2. Muat Data JSON dengan Fallback Offline Cache
    this.muatDataJson();

    // 3. Bangun UI HUD Atas & Tombol Bawah (Thumb Zone)
    this.buatHUD();

    // 4. Set sampah pertama
    this.indexSampah = 0;
    this.tampilkanSampah();

    // 5. Aktifkan input sentuh / klik Raycast & Orbit
    this.app.mouse.on(pc.EVENT_MOUSEDOWN, this.onPointerDown, this);
    this.app.mouse.on(pc.EVENT_MOUSEMOVE, this.onPointerMove, this);
    this.app.mouse.on(pc.EVENT_MOUSEUP, this.onPointerUp, this);
    if (this.app.touch) {
        this.app.touch.on(pc.EVENT_TOUCHSTART, this.onTouchStart, this);
        this.app.touch.on(pc.EVENT_TOUCHMOVE, this.onTouchMove, this);
        this.app.touch.on(pc.EVENT_TOUCHEND, this.onTouchEnd, this);
    }

    // 6. Auto-zoom out kamera untuk layar HP portrait agar ke-3 tong terlihat penuh
    this.sesuaikanKameraLayar();
    this._onResize = this.sesuaikanKameraLayar.bind(this);
    window.addEventListener('resize', this._onResize);

    // 7. Coba nyalakan kamera WebRTC (fallback otomatis ke Mode Orbit jika gagal)
    this.aktifkanModeAR();

    this.on('destroy', function () {
        this.matikanKamera();
        if (this._onResize) {
            window.removeEventListener('resize', this._onResize);
        }
        if (this.hudContainer && this.hudContainer.parentNode) {
            this.hudContainer.parentNode.removeChild(this.hudContainer);
        }
        if (this.videoEl && this.videoEl.parentNode) {
            this.videoEl.parentNode.removeChild(this.videoEl);
        }
    }, this);
};

// --- TRANSPARANSI CANVAS & KAMERA UNTUK WEBAR ---
ArTopik26Mutya.prototype.siapkanTransparansiCanvas = function () {
    if (this.cameraEntity && this.cameraEntity.camera) {
        this.cameraEntity.camera.clearColor = new pc.Color(0, 0, 0, 0);
        this.cameraEntity.camera.clearColorBuffer = true;
    }

    // Paksa semua lapisan HTML bawaan PlayCanvas menjadi transparan
    document.documentElement.style.setProperty('background', 'transparent', 'important');
    document.body.style.setProperty('background', 'transparent', 'important');

    var canvas = this.app.graphicsDevice && this.app.graphicsDevice.canvas;
    if (canvas) {
        canvas.style.setProperty('background', 'transparent', 'important');
        canvas.style.position = 'fixed';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.zIndex = '2';
    }
};

// --- AUTO-ZOOM OUT KAMERA UNTUK HP PORTRAIT / LAPTOP LANDSCAPE ---
ArTopik26Mutya.prototype.sesuaikanKameraLayar = function () {
    if (!this.cameraEntity) return;
    var isPortrait = window.innerHeight > window.innerWidth;
    if (isPortrait) {
        this.cameraEntity.setLocalPosition(0, 2.2, 7.2);
        this.cameraEntity.setLocalEulerAngles(-16, 0, 0);
    } else {
        this.cameraEntity.setLocalPosition(0, 1.5, 4.0);
        this.cameraEntity.setLocalEulerAngles(-15, 0, 0);
    }
};

// --- 1. DATA JSON & OFFLINE CACHE ---
ArTopik26Mutya.prototype.muatDataJson = function () {
    this.dataSampah = OFFLINE_CACHE.daftar_sampah;
    this.statusData = 'Offline Cache';

    if (this.jsonAsset && this.jsonAsset.resource) {
        var res = this.jsonAsset.resource;
        if (res.item_utama && res.kategori) {
            this.dataSampah = [
                { nama: res.item_utama, kategori: res.kategori, warna: [0.20, 0.60, 0.90], poin: res.poin || 10 }
            ].concat(OFFLINE_CACHE.daftar_sampah);
            this.statusData = 'JSON Lokal';
        }
    }
};

// --- 2. KAMERA WEBRTC & FALLBACK 3D ORBIT ---
ArTopik26Mutya.prototype.aktifkanModeAR = function () {
    var self = this;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.aktifkanModeOrbit('Kamera tidak didukung');
        return;
    }

    this.siapkanTransparansiCanvas();

    var mulaiStream = function (stream) {
        self.mediaStream = stream;
        if (!self.videoEl) {
            self.videoEl = document.createElement('video');
            self.videoEl.setAttribute('playsinline', '');
            self.videoEl.setAttribute('autoplay', '');
            self.videoEl.setAttribute('muted', '');
            self.videoEl.muted = true;
            self.videoEl.style.position = 'fixed';
            self.videoEl.style.top = '0';
            self.videoEl.style.left = '0';
            self.videoEl.style.width = '100%';
            self.videoEl.style.height = '100%';
            self.videoEl.style.objectFit = 'cover';
            self.videoEl.style.zIndex = '1';
            self.videoEl.style.pointerEvents = 'none';
            document.body.insertBefore(self.videoEl, document.body.firstChild);
        }
        self.videoEl.srcObject = stream;
        self.videoEl.play();
        self.videoEl.style.display = 'block';
        document.documentElement.style.setProperty('background', 'transparent', 'important');
        document.body.style.setProperty('background', 'transparent', 'important');
        self.modeAR = true;
        self.updateHUD('AR Live aktif');
    };

    navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
    }).then(mulaiStream).catch(function () {
        navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
        }).then(mulaiStream).catch(function (err) {
            self.aktifkanModeOrbit((err && err.name) ? err.name : 'Izin kamera ditolak');
        });
    });
};

ArTopik26Mutya.prototype.matikanKamera = function () {
    if (this.mediaStream) {
        var tracks = this.mediaStream.getTracks();
        for (var i = 0; i < tracks.length; i++) {
            tracks[i].stop();
        }
        this.mediaStream = null;
    }
    if (this.videoEl) {
        this.videoEl.srcObject = null;
        this.videoEl.style.display = 'none';
    }
};

ArTopik26Mutya.prototype.aktifkanModeOrbit = function (alasan) {
    this.matikanKamera();
    this.modeAR = false;
    document.documentElement.style.background = '#1e2430';
    document.body.style.background = '#1e2430';
    this.updateHUD(alasan ? 'Orbit (' + alasan + ')' : 'Mode 3D Orbit');
};

ArTopik26Mutya.prototype.toggleMode = function () {
    if (this.modeAR) {
        this.aktifkanModeOrbit('Kamera dimatikan');
    } else {
        this.aktifkanModeAR();
    }
};

// --- 3. WEB AUDIO API (BEEP BENAR / SALAH) ---
ArTopik26Mutya.prototype.putarAudio = function (benar) {
    try {
        if (!this.audioCtx) {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume();
        }
        var osc = this.audioCtx.createOscillator();
        var gain = this.audioCtx.createGain();
        osc.type = benar ? 'sine' : 'sawtooth';
        osc.frequency.setValueAtTime(benar ? 880 : 220, this.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.15, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.25);
    } catch (e) {
        // Abaikan jika browser memblokir audio sebelum interaksi
    }
};

// --- 4. LOGIKA SAMPAH & RAYCAST (TANPA AMMO.JS / RIGIDBODY) ---
ArTopik26Mutya.prototype.tampilkanSampah = function () {
    if (!this.sampahEntity || !this.dataSampah.length) return;
    this.sampahAktif = this.dataSampah[this.indexSampah % this.dataSampah.length];
    this.sampahTerpilih = false;
    this.sampahEntity.setLocalScale(0.5, 0.5, 0.5);

    var render = this.sampahEntity.render;
    if (render && render.meshInstances && render.meshInstances.length > 0) {
        var mat = render.meshInstances[0].material.clone();
        var w = this.sampahAktif.warna;
        mat.diffuse.set(w[0], w[1], w[2]);
        mat.update();
        render.meshInstances[0].material = mat;
    }
    this.updateHUD('Ketuk sampah lalu pilih tong');
};

ArTopik26Mutya.prototype.acakSampah = function () {
    this.indexSampah = (this.indexSampah + 1) % this.dataSampah.length;
    this.tampilkanSampah();
};

ArTopik26Mutya.prototype.resetSkor = function () {
    this.skor = 0;
    this.acakSampah();
    this.updateHUD('Skor direset ke 0');
};

ArTopik26Mutya.prototype.lakukanRaycast = function (x, y) {
    if (!this.cameraEntity || !this.cameraEntity.camera) return;

    var from = this.cameraEntity.getPosition();
    var to = this.cameraEntity.camera.screenToWorld(x, y, this.cameraEntity.camera.farClip);
    var dir = new pc.Vec3().sub2(to, from).normalize();
    var ray = new pc.Ray(from, dir);

    var daftarNama = ['Sampah_Aktif', 'Tong_Organik', 'Tong_Anorganik', 'Tong_B3'];
    var ent = null;
    var jarakTerdekat = Infinity;
    var hitPoint = new pc.Vec3();

    for (var i = 0; i < daftarNama.length; i++) {
        var kandidat = this.app.root.findByName(daftarNama[i]);
        if (!kandidat || !kandidat.render || !kandidat.render.meshInstances.length) continue;

        var aabb = kandidat.render.meshInstances[0].aabb;
        if (aabb.intersectsRay(ray, hitPoint)) {
            var jarak = from.distance(hitPoint);
            if (jarak < jarakTerdekat) {
                jarakTerdekat = jarak;
                ent = kandidat;
            }
        }
    }

    if (!ent) return;

    if (ent.tags.has('Sampah_Aktif') || ent.name === 'Sampah_Aktif') {
        this.sampahTerpilih = true;
        ent.setLocalScale(0.62, 0.62, 0.62);
        this.putarAudio(true);
        this.updateHUD('Terpilih: ' + this.sampahAktif.nama + ' -> ketuk tong!');
        return;
    }

    var kategoriTong = null;
    if (ent.tags.has('Tong_Organik') || ent.name === 'Tong_Organik') kategoriTong = 'ORGANIK';
    if (ent.tags.has('Tong_Anorganik') || ent.name === 'Tong_Anorganik') kategoriTong = 'ANORGANIK';
    if (ent.tags.has('Tong_B3') || ent.name === 'Tong_B3') kategoriTong = 'B3';

    if (kategoriTong) {
        if (!this.sampahTerpilih) {
            this.updateHUD('Ketuk objek Sampah_Aktif dulu!');
            return;
        }
        if (kategoriTong === this.sampahAktif.kategori) {
            this.skor += this.sampahAktif.poin;
            this.putarAudio(true);
            this.updateHUD('BENAR! ' + this.sampahAktif.nama + ' -> ' + kategoriTong);
            this.acakSampah();
        } else {
            this.putarAudio(false);
            this.updateHUD('SALAH! Coba tong lain (' + this.sampahAktif.nama + ')');
        }
    }
};

// Event Mouse
ArTopik26Mutya.prototype.onPointerDown = function (e) {
    if (e.button !== pc.MOUSEBUTTON_LEFT) return;
    this.isDragging = true;
    this.lastX = e.x;
    this.lakukanRaycast(e.x, e.y);
};

ArTopik26Mutya.prototype.onPointerMove = function (e) {
    if (!this.isDragging || this.modeAR || !this.arenaEntity) return;
    var dx = e.x - this.lastX;
    this.lastX = e.x;
    this.orbitYaw += dx * 0.4;
    this.arenaEntity.setEulerAngles(0, this.orbitYaw, 0);
};

ArTopik26Mutya.prototype.onPointerUp = function () {
    this.isDragging = false;
};

// Event Touch (HP)
ArTopik26Mutya.prototype.onTouchStart = function (e) {
    if (e.touches.length === 1) {
        this.isDragging = true;
        this.lastX = e.touches[0].x;
        this.lakukanRaycast(e.touches[0].x, e.touches[0].y);
    }
};

ArTopik26Mutya.prototype.onTouchMove = function (e) {
    if (!this.isDragging || this.modeAR || !this.arenaEntity || e.touches.length !== 1) return;
    var dx = e.touches[0].x - this.lastX;
    this.lastX = e.touches[0].x;
    this.orbitYaw += dx * 0.4;
    this.arenaEntity.setEulerAngles(0, this.orbitYaw, 0);
};

ArTopik26Mutya.prototype.onTouchEnd = function () {
    this.isDragging = false;
};

// --- 5. HUD ATAS & TOMBOL BAWAH (THUMB ZONE) ---
ArTopik26Mutya.prototype.buatHUD = function () {
    var self = this;
    this.hudContainer = document.createElement('div');
    this.hudContainer.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:system-ui,sans-serif;z-index:99;';

    // Panel Info Atas
    this.topHud = document.createElement('div');
    this.topHud.style.cssText = 'position:absolute;top:12px;left:12px;right:12px;background:rgba(15,23,42,0.82);color:#fff;padding:10px 14px;border-radius:12px;font-size:12px;line-height:1.45;';
    this.hudContainer.appendChild(this.topHud);

    // Panel Tombol Bawah (Thumb Zone)
    var bottomBar = document.createElement('div');
    bottomBar.style.cssText = 'position:absolute;bottom:16px;left:12px;right:12px;display:flex;gap:8px;justify-content:center;pointer-events:auto;';

    function buatTombol(teks, warna, onClick) {
        var btn = document.createElement('button');
        btn.textContent = teks;
        btn.style.cssText = 'flex:1;padding:12px 8px;border:none;border-radius:10px;background:' + warna + ';color:#fff;font-weight:600;font-size:12px;cursor:pointer;';
        btn.addEventListener('click', onClick);
        return btn;
    }

    bottomBar.appendChild(buatTombol('Mode AR / Orbit', '#2563eb', function () { self.toggleMode(); }));
    bottomBar.appendChild(buatTombol('Acak Sampah', '#16a34a', function () { self.acakSampah(); }));
    bottomBar.appendChild(buatTombol('Reset Skor', '#dc2626', function () { self.resetSkor(); }));

    this.hudContainer.appendChild(bottomBar);
    document.body.appendChild(this.hudContainer);
    this.updateHUD('Siap');
};

ArTopik26Mutya.prototype.updateHUD = function (pesan) {
    if (!this.topHud) return;
    var modeLabel = this.modeAR ? 'AR Camera' : '3D Orbit';
    var itemLabel = this.sampahAktif ? this.sampahAktif.nama + ' (' + this.sampahAktif.kategori + ')' : '-';
    this.topHud.innerHTML =
        '<b>' + this.namaLengkap + ' (' + this.nim + ')</b><br>' +
        'Mode: <b>' + modeLabel + '</b> | Data: ' + this.statusData + ' | FPS: <b>' + this.fps + '</b> | Skor: <b>' + this.skor + '</b><br>' +
        'Sampah: <b>' + itemLabel + '</b><br>' +
        '<span style="color:#93c5fd;">Status: ' + (pesan || '-') + '</span>';
};

ArTopik26Mutya.prototype.update = function (dt) {
    this.frameCount++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
        this.fps = Math.round(this.frameCount / this.fpsTimer);
        this.frameCount = 0;
        this.fpsTimer = 0;
        this.updateHUD(this.sampahTerpilih ? 'Ketuk tong tujuan!' : 'Ketuk sampah lalu pilih tong');
    }

    if (this.sampahEntity) {
        this.sampahEntity.rotateLocal(0, 35 * dt, 0);
    }
};