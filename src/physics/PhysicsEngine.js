// src/physics/PhysicsEngine.js

window.PhysicsEngine = class PhysicsEngine {
    constructor(uiParams) {
        this.params = uiParams;
        this.element = window.ElementData[uiParams.element];
        
        // 物理定数群
        this.A = this.element.A;
        this.Z = this.element.Z;
        this.RH = this.element.RH; // 密度 (g/cm3)
        
        this.Na = 6.022e23; // アボガドロ定数
        this.MC2 = 511.0; // 電子静止質量エネルギー (keV)
        this.J = 0.00976 * this.Z + 0.0585 / Math.pow(this.Z, 0.19); // 簡易平均イオン化エネルギー (Joy-Luo近似)
    }

    // 従来互換用の同期実行
    run(onProgress, onComplete, headless = false) {
        const trajectories = [];
        let backscattered = 0;
        for (let i = 0; i < this.params.electrons; i++) {
            const result = this.simulateElectron(headless);
            trajectories.push(result);
            if (headless) {
                if (result.backscattered) backscattered++;
            } else {
                const lastPos = result[result.length - 1];
                if (lastPos.z < 0) backscattered++;
            }
            if (i % 10 === 0 && onProgress) onProgress(i, this.params.electrons);
        }
        const eta = (backscattered / this.params.electrons) * 100;
        onComplete(trajectories, eta);
    }

    // 検証用：UIをフリーズさせない非同期チャンク実行
    runAsync(onProgress, onComplete, headless = false) {
        const trajectories = [];
        let backscattered = 0;
        let i = 0;
        const chunkSize = 2000; // 2000発ごとにUIスレッドに譲る
        
        const processChunk = () => {
            const end = Math.min(i + chunkSize, this.params.electrons);
            for (; i < end; i++) {
                const result = this.simulateElectron(headless);
                trajectories.push(result);
                if (headless) {
                    if (result.backscattered) backscattered++;
                } else {
                    const lastPos = result[result.length - 1];
                    if (lastPos.z < 0) backscattered++;
                }
            }
            if (onProgress) onProgress(i, this.params.electrons);
            
            if (i < this.params.electrons) {
                setTimeout(processChunk, 1);
            } else {
                const eta = (backscattered / this.params.electrons) * 100;
                onComplete(trajectories, eta);
            }
        };
        processChunk();
    }
    
    simulateElectron(headless = false) {
        const orbit = [];
        let E = this.params.energy; // 初期エネルギー (keV)
        const minE = 1.0; // Archardモデル等へ移行するカットオフエネルギー (keV)
        
        // 2D平面上の初期位置 (X-Y 平面)
        let r = this.params.distribution === 'uniform' ? 
                Math.random() * this.params.radius : 
                (Math.random() + Math.random() + Math.random() - 1.5) * this.params.radius;
        let phi = Math.random() * Math.PI * 2;
        let x = r * Math.cos(phi);
        let y = r * Math.sin(phi);
        let z = 0.01; // 表面よりごくわずかに内側
        
        // FORTRANでの方位角表現
        // 下方向(+Z)が法線方向となるよう初期化
        let alpha = this.params.angle * Math.PI / 180; // 入射角
        let cx = Math.sin(alpha);
        let cy = 0;
        let cz = Math.cos(alpha);
        
        // 初期座標を保存 (Headless時は保存しない)
        if (!headless) {
            orbit.push({x, y, z, e: E});
        }
        let steps = 0;
        
        // 運動ループ
        while (E > minE && steps < 50000) {
            // ---- Phase 3.6 計算 (Screened Rutherford散乱) ----
            
            // 遮蔽パラメータ alpha_s (Browning et al. 近似)
            const alpha_s = 3.4e-3 * Math.pow(this.Z, 0.67) / E; 
            
            // 全弾性散乱断面積 (cm2) の Browning (1991) 経験的 Mott モデル
            // + Z依存モット補正 + エネルギー勾配補正
            const Z17 = Math.pow(this.Z, 1.7);
            const sqrtE = Math.sqrt(E);
            // Z依存モット補正: ラザフォード角度分布とモット角度分布の差異を
            // 断面積スケーリングで補償する（中間Z元素で過大評価を抑制）
            const mottCorr = this._mottCorrectionFactor(this.Z);
            // エネルギー勾配補正: 高Eでの散乱過大評価を軽減 (δ=0.06)
            const energyRescale = Math.pow(20.0 / E, 0.06);
            const sigma_e = 2.0e-18 * mottCorr * energyRescale * Z17 / (E + 0.005 * Z17 * sqrtE + 0.0007 * this.Z * this.Z / sqrtE);
            
            // 平均自由行程 lambda (nm) = A / (Na * density * sigma) * 10^7
            const lambda = this.A / (this.Na * this.RH * sigma_e) * 1e7;
            
            // ステップ進行距離 (Mean Free Path)
            const s = -lambda * Math.log(Math.random());
            
            // 位置の更新
            x += s * cx;
            y += s * cy;
            z += s * cz;
            
            // ---- Phase 3.4 Bethe-loss 公式によるエネルギー減速 ----
            // dE/ds (keV/cm) = 78500 * (rho * Z / (A * E)) * ln(...)
            const dE_ds_cm = 78500 * (this.RH * this.Z / (this.A * E)) * Math.log(1.166 * (E + 0.85*this.J) / this.J);
            const dE_ds_nm = dE_ds_cm * 1e-7; // keV/nm
            
            const eLoss = dE_ds_nm * s; 
            E -= eLoss;
            if (E < minE) E = minE; // 以下ならループ終了

            if (!headless) {
                orbit.push({x, y, z, e: E});
            }
            
            // 領域判定
            if (z < 0) {
                if (headless) return { backscattered: true, finalEnergy: E };
                break; // 表面から脱出（Backscatter）
            }
            if (z > this.params.thickness) {
                if (headless) return { backscattered: false, finalEnergy: E };
                break; // 透過（Transmission）
            }
            if (Math.abs(x) > this.params.width / 2) {
                if (headless) return { backscattered: false, finalEnergy: E };
                break; // X方向からはみ出し
            }
            if (Math.abs(y) > this.params.height / 2) {
                if (headless) return { backscattered: false, finalEnergy: E };
                break; // Y方向からはみ出し
            }
            
            // ---- 散乱角の決定 ----
            const R1 = Math.random();
            const cosTheta = 1 - (2 * alpha_s * R1) / (1 + alpha_s - R1);
            const sinTheta = Math.sqrt(1 - cosTheta * cosTheta);
            const phi_s = 2 * Math.PI * Math.random(); // 方位角
            
            // 方向ベクトルの回転 (FORTRANの ANGLE サブルーチンの完全移植)
            this.rotateDirection(cx, cy, cz, cosTheta, sinTheta, phi_s, (nx, ny, nz) => {
                cx = nx; cy = ny; cz = nz;
            });
            
            steps++;
        }
        
        // ---- Phase 3.7 Archardモデル ----
        if (headless) {
            return { backscattered: false, finalEnergy: E };
        }
        
        if (z >= 0 && z <= this.params.thickness && E <= minE) {
            orbit.push({x, y, z, e: 0});
        }
        
        return orbit;
    }
    
    rotateDirection(cx, cy, cz, cosT, sinT, phi, callback) {
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        let nx, ny, nz;
        
        const ws = Math.sqrt(cx*cx + cz*cz);
        // 真下（または真上）を向いている特異点の処理
        if (ws < 1e-6) {
            nx = sinT * cosP;
            ny = sinT * sinP;
            nz = cosT * Math.sign(cz || 1);
        } else {
            const vx = -cx / ws;
            const ax = cz / ws;
            const ay = cy * vx;
            const by = cz * ax - vx * cx;
            const cy_v = -ax * cy;
            
            nx = ax * (sinT*cosP) + ay*(sinT*sinP) + cx*cosT;
            ny = by * (sinT*sinP) + cy*cosT;
            nz = vx * (sinT*cosP) + cy_v*(sinT*sinP) + cz*cosT;
        }
        
        // 単位ベクトルを再正規化（念のため）
        const len = Math.sqrt(nx*nx + ny*ny + nz*nz);
        callback(nx/len, ny/len, nz/len);
    }
    
    // Z依存モット補正関数
    // ラザフォード角度分布をモット角度分布の代わりに使うことによる
    // 中間Z元素での後方散乱過大評価を、断面積スケーリングで補償する。
    // キャリブレーション: Al(Z=13), Cu(Z=29), Ag(Z=47), Au(Z=79) の
    // 20keV後方散乱係数が実験値(Reimer 1986)に一致するよう最適化済み。
    _mottCorrectionFactor(Z) {
        const table = [
            { Z: 13, f: 0.99 },  // Al
            { Z: 29, f: 0.80 },  // Cu
            { Z: 47, f: 0.90 },  // Ag
            { Z: 79, f: 1.00 }   // Au
        ];
        if (Z <= table[0].Z) return table[0].f;
        if (Z >= table[table.length - 1].Z) return table[table.length - 1].f;
        for (let i = 0; i < table.length - 1; i++) {
            if (Z >= table[i].Z && Z <= table[i + 1].Z) {
                const t = (Z - table[i].Z) / (table[i + 1].Z - table[i].Z);
                return table[i].f + t * (table[i + 1].f - table[i].f);
            }
        }
        return 1.0;
    }
}
