const UI = {
    element: 'Al',
    electrons: 100,
    energy: 10,
    angle: 0,
    radius: 30,
    width: 2000,
    height: 2000,
    thickness: 1300,
    divisions: 50,
    distribution: 'uniform'
};

function bindSlider(id, key) {
    const slider = document.getElementById(`input-${id}`);
    const valDisplay = document.getElementById(`val-${id}`);
    slider.addEventListener('input', (e) => {
        UI[key] = parseFloat(e.target.value);
        valDisplay.textContent = e.target.value;
    });
}
bindSlider('electrons', 'electrons');
bindSlider('energy', 'energy');
bindSlider('angle', 'angle');
bindSlider('radius', 'radius');
bindSlider('width', 'width');
bindSlider('height', 'height');
bindSlider('thickness', 'thickness');
bindSlider('divisions', 'divisions');

document.getElementById('input-distribution').addEventListener('change', (e) => {
    UI.distribution = e.target.value;
});

const modal = document.getElementById('periodic-table-modal');
document.getElementById('btn-select-element').addEventListener('click', () => modal.classList.remove('hidden'));
document.getElementById('btn-close-modal').addEventListener('click', () => modal.classList.add('hidden'));

    // 元素選択モーダルの構築 (CSS Gridとxpos/yposを利用した本物の周期表レイアウト)
    const grid = document.getElementById('periodic-grid');
    grid.innerHTML = '';
    
    // カテゴリごとの背景色定義
    const categoryColors = {
        "diatomic nonmetal": "#FF6B6B",
        "noble gas": "#4ECDC4",
        "alkali metal": "#FFE66D",
        "alkaline earth metal": "#FFA07A",
        "metalloid": "#00B4D8",
        "polyatomic nonmetal": "#FF6B6B",
        "post-transition metal": "#5EAAA8",
        "transition metal": "#C7CEEA",
        "lanthanide": "#B5EAD7",
        "actinide": "#E2F0CB",
        "unknown, probably transition metal": "#ccc"
    };

    Object.values(window.ElementData).forEach(el => {
        const btn = document.createElement('div');
        btn.className = 'element-cell';
        // Grid上の絶対位置を指定
        btn.style.gridColumn = el.xpos;
        btn.style.gridRow = el.ypos;
        
        // カテゴリによる背景色
        if (el.category && categoryColors[el.category]) {
            btn.style.backgroundColor = categoryColors[el.category] + '40'; // 透過を追加
            btn.style.borderColor = categoryColors[el.category];
        }

        btn.innerHTML = `<strong>${el.symbol}</strong><br><span style="font-size:0.6em;">${el.Z}</span>`;
        btn.onclick = () => {
            UI.element = el.symbol;
            document.getElementById('selected-element-symbol').textContent = el.symbol;
            document.getElementById('selected-element-z').textContent = `Z=${el.Z}`;
            document.getElementById('periodic-table-modal').classList.add('hidden');
        };
        grid.appendChild(btn);
    });

// Three.js
const container = document.getElementById('renderer-container');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 50000);
camera.position.set(2000, 2000, 2000);
camera.up.set(0, 1, 0); // Default UP

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
});

let gridHelper, targetMesh, axesHelper;
let incidentGroup = new THREE.Group();
scene.add(incidentGroup);

function updateSceneHelpers() {
    if (gridHelper) scene.remove(gridHelper);
    if (targetMesh) scene.remove(targetMesh);
    if (axesHelper) scene.remove(axesHelper);
    
    const maxSide = Math.max(UI.width, UI.height);
    const size = Math.max(maxSide * 1.5, 2000);
    gridHelper = new THREE.GridHelper(size, 20, 0x888888, 0x444444);
    // 床を自然なX-Z平面に配置（Y=0を表面とする）
    scene.add(gridHelper);

    const geo = new THREE.BoxGeometry(UI.width, UI.thickness, UI.height);
    geo.translate(0, -UI.thickness / 2, 0); // BoxはY=0から下へ向かって伸びる
    const mat = new THREE.MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.05, wireframe: true, depthWrite: false });
    targetMesh = new THREE.Mesh(geo, mat);
    scene.add(targetMesh);
    
    // 軸ヘルパー（より大きく、太く）
    axesHelper = new THREE.AxesHelper(Math.max(UI.thickness * 1.2, 800));
    // ブラウザ・WebGLによっては太さは変わらない場合があります
    if (axesHelper.material) axesHelper.material.linewidth = 3;
    scene.add(axesHelper);
    
    // update controls target to center of box
    controls.target.set(0, -UI.thickness / 2, 0);
    controls.update();
}
updateSceneHelpers();
document.getElementById('input-width').addEventListener('change', updateSceneHelpers);
document.getElementById('input-height').addEventListener('change', updateSceneHelpers);
document.getElementById('input-thickness').addEventListener('change', updateSceneHelpers);

let paths = [];

document.getElementById('btn-start').addEventListener('click', () => {
    const sr = document.getElementById('sidebar-right');
    if (sr.classList.contains('hidden')) {
        sr.classList.remove('hidden');
        // パネル出現によるレイアウト変更後、Canvasサイズを再計算させる
        setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
    }
    
    // スマホ等で縦スクロールモードになっている場合、自動的にキャンバス部分へスクロール
    if (window.innerWidth <= 800) {
        setTimeout(() => {
            document.getElementById('renderer-container').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
    }
    
    paths.forEach(p => scene.remove(p));
    paths = [];
    
    const engine = new window.PhysicsEngine(UI);
    
    document.getElementById('stat-total-run').textContent = UI.electrons;
    const startTime = performance.now();
    
    // NOTE: Sync execution could freeze UI for large electrons, 
    // real app would use setTimeout chunks or WebWorker.
    engine.run((current, max) => {}, (trajectories, eta) => {
        const timeStr = ((performance.now() - startTime)/1000).toFixed(2);
        document.getElementById('stat-time').textContent = `${timeStr}s`;
        document.getElementById('stat-current-run').textContent = UI.electrons;
        document.getElementById('stat-eta').textContent = `${eta.toFixed(2)} %`;
        
        window.lastTrajectories = trajectories; // CSV用に保持
        drawTrajectories(trajectories);
    });
});

function drawTrajectories(trajectories) {
    const material = new THREE.LineBasicMaterial({ vertexColors: true, opacity: 0.8, transparent: true });
    
    incidentGroup.clear(); // 毎回リセット
    
    // 全体の入射ビーム矢印方向を描画
    // 三次元空間上、Y軸(下)に向かって撃ち込むようにマッピング
    let angleRad = UI.angle * Math.PI / 180;
    let dir = new THREE.Vector3(Math.sin(angleRad), -Math.cos(angleRad), 0).normalize();
    let arrowLen = Math.max(UI.thickness / 2, 400);
    let startP = new THREE.Vector3().copy(dir).multiplyScalar(-arrowLen); // 上空から
    const arrow = new THREE.ArrowHelper(dir, startP, arrowLen, 0xff00aa, arrowLen*0.15, arrowLen*0.08);
    incidentGroup.add(arrow);
    
    const dotPts = [];
    
    trajectories.forEach(orbit => {
        const pts = [];
        const colors = [];
        const maxE = UI.energy;
        
        orbit.forEach(p => {
            // Three.js標準(Y-up)に合わせて Physics(X, Y, Z) -> Three(X, -Z, Y) にマッピング
            pts.push(new THREE.Vector3(p.x, -p.z, p.y));
            const ratio = Math.max(0, p.e / maxE); 
            
            const isOutside = Math.abs(p.x) > UI.width/2 + 0.001 || Math.abs(p.y) > UI.height/2 + 0.001 || p.z < -0.001 || p.z > UI.thickness + 0.001;
            
            if (isOutside) {
                // はみ出た部分は真っ黄色
                colors.push(1.0, 1.0, 0.0);
            } else {
                // 内部(通常)は青 -> 赤
                colors.push(1 - ratio, 0.2 + 0.2*ratio, ratio);
            }
        });
        
        // 開始位置を保存
        if (orbit.length > 0) {
            dotPts.push(new THREE.Vector3(orbit[0].x, -orbit[0].z, orbit[0].y));
        }
        
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const line = new THREE.Line(geo, material);
        scene.add(line);
        paths.push(line);
    });
    
    // 開始位置に赤いドットを打つ
    if(dotPts.length > 0) {
        const dotGeo = new THREE.BufferGeometry().setFromPoints(dotPts);
        const dotMat = new THREE.PointsMaterial({ color: 0xff3333, size: Math.max(UI.radius*1.5, 8), sizeAttenuation: true });
        const dots = new THREE.Points(dotGeo, dotMat);
        incidentGroup.add(dots);
    }
}

document.getElementById('view-mode').addEventListener('change', (e) => {
    const mode = e.target.value;
    if(mode === '3d') {
        camera.position.set(2000, 2000, 2000);
    } else if(mode === 'xz') {
        camera.position.set(0, -UI.thickness/2, Math.max(3000, UI.height*1.5)); 
    } else if(mode === 'xy') {
        camera.position.set(0, Math.max(3000, UI.radius*100), 0); 
    }
    controls.update();
});

document.getElementById('btn-reset-view').addEventListener('click', () => {
    camera.position.set(2000, 2000, 2000);
    controls.target.set(0, -UI.thickness/2, 0);
    controls.update();
});

document.getElementById('toggle-grid').addEventListener('change', (e) => {
    gridHelper.visible = e.target.checked;
});

// CSV出力機能の実装
document.getElementById('btn-csv').addEventListener('click', () => {
    if (!window.lastTrajectories || window.lastTrajectories.length === 0) {
        alert("出力するデータがありません。先にシミュレーションを実行してください。");
        return;
    }
    
    // CSVデータの構築
    const headers = "ElectronID,Step,X_nm,Y_nm,Z_nm,Energy_keV\n";
    const rows = window.lastTrajectories.map((orbit, eIdx) => {
        return orbit.map((p, sIdx) => 
            `${eIdx + 1},${sIdx},${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)},${p.e.toFixed(4)}`
        ).join("\n");
    }).join("\n");
    
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `emc3d_${UI.element}_${UI.energy}keV_${UI.electrons}e.csv`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
});

document.getElementById('toggle-incident-pos').addEventListener('change', (e) => {
    incidentGroup.visible = e.target.checked;
});
// 初期状態の反映
const initCheck = document.getElementById('toggle-incident-pos');
if(initCheck) incidentGroup.visible = initCheck.checked;

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
animate();
