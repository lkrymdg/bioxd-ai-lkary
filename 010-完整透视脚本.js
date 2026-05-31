// ==UserScript==
// @name         Bloxd.io 完整透视外挂 v10.0
// @namespace    http://tampermonkey.net/
// @version      10.0
// @description  🎮 完整透视系统 | 墙体穿透 | 玩家追踪 | 准星库 | 性能优化 | 无延迟
// @author       透视增强团队
// @match        *://bloxd.io/*
// @match        *://staging.bloxd.io/*
// @grant        none
// @license      GPLv3
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // ============================
    // 核心配置系统
    // ============================
    const CONFIG = {
        // 颜色配置
        colors: {
            primary: '#00ff00',
            secondary: '#00ffcc',
            accent: '#ff0080',
            warning: '#ffaa00',
            dark: '#0a0a0a'
        },
        // 透视配置
        xray: {
            enabled: false,
            opacity: 0.3,
            mode: 'block'  // 'block' 或 'smooth'
        },
        // 玩家配置
        player: {
            highlight: false,
            tracking: false,
            glow: true,
            distance: true
        },
        // 准星配置
        crosshair: {
            enabled: true,
            size: 30,
            style: 0,  // 0-6
            animation: true
        },
        // 性能配置
        performance: {
            fpsLimit: 60,
            renderOptimization: true,
            particleEnabled: true
        }
    };

    // 本地存储
    const STORAGE_KEY = 'bloxd-xray-v10';
    function loadConfig() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) Object.assign(CONFIG, JSON.parse(saved));
        } catch (e) {
            console.warn('配置加载失败');
        }
    }
    function saveConfig() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(CONFIG));
        } catch (e) {
            console.warn('配置保存失败');
        }
    }
    loadConfig();

    // ============================
    // UI 系统
    // ============================
    const UI = {
        toastQueue: [],
        toastShowing: false,

        toast(msg, duration = 1500) {
            this.toastQueue.push({ msg, duration });
            if (!this.toastShowing) this.showNextToast();
        },

        showNextToast() {
            if (this.toastQueue.length === 0) {
                this.toastShowing = false;
                return;
            }
            this.toastShowing = true;
            const { msg, duration } = this.toastQueue.shift();

            let toast = document.getElementById('xray-toast');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'xray-toast';
                Object.assign(toast.style, {
                    position: 'fixed',
                    top: '20px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: CONFIG.colors.dark,
                    color: CONFIG.colors.primary,
                    border: `2px solid ${CONFIG.colors.primary}`,
                    padding: '10px 20px',
                    borderRadius: '4px',
                    fontSize: '13px',
                    zIndex: '10003',
                    fontFamily: 'monospace',
                    boxShadow: `0 0 10px ${CONFIG.colors.primary}`,
                    transition: 'all 0.3s'
                });
                document.body.appendChild(toast);
            }

            toast.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
            toast.style.opacity = '1';
            setTimeout(() => {
                toast.style.opacity = '0';
                setTimeout(() => this.showNextToast(), 300);
            }, duration);
        },

        createPanel() {
            const panel = document.createElement('div');
            panel.id = 'xray-control-panel';
            Object.assign(panel.style, {
                position: 'fixed',
                bottom: '100px',
                right: '10px',
                background: CONFIG.colors.dark,
                border: `2px solid ${CONFIG.colors.primary}`,
                color: CONFIG.colors.primary,
                padding: '15px',
                borderRadius: '6px',
                fontSize: '12px',
                zIndex: '9998',
                fontFamily: 'monospace',
                minWidth: '200px',
                boxShadow: `0 0 15px ${CONFIG.colors.primary}`,
                maxHeight: '300px',
                overflowY: 'auto'
            });

            panel.innerHTML = `
                <div style="margin-bottom:10px; font-weight:bold; color:${CONFIG.colors.secondary};">
                    ⚙️ 透视控制面板 v10.0
                </div>
                <div style="border-top:1px solid ${CONFIG.colors.primary}; padding-top:10px;">
                    <button id="xray-toggle" style="${this.buttonStyle()}">🔍 透视: OFF</button>
                    <button id="player-toggle" style="${this.buttonStyle()}">👤 玩家高亮: OFF</button>
                    <button id="tracking-toggle" style="${this.buttonStyle()}">📍 追踪: OFF</button>
                    <button id="crosshair-toggle" style="${this.buttonStyle()}">🎯 准星: ON</button>
                    <button id="panel-close" style="${this.buttonStyle()}">✕ 关闭</button>
                </div>
            `;
            document.body.appendChild(panel);
            return panel;
        },

        buttonStyle() {
            return `
                width: 100%;
                margin: 5px 0;
                padding: 8px;
                background: ${CONFIG.colors.dark};
                color: ${CONFIG.colors.primary};
                border: 1px solid ${CONFIG.colors.primary};
                borderRadius: 3px;
                cursor: pointer;
                fontFamily: monospace;
                fontSize: 11px;
                transition: all 0.2s;
            `;
        }
    };

    // ============================
    // 透视系统核心
    // ============================
    const XRay = {
        originalOpacities: new Map(),
        originalFilters: new Map(),

        enable() {
            CONFIG.xray.enabled = true;
            saveConfig();
            this.applyXRay();
            UI.toast('✨ 透视模式已启用');
        },

        disable() {
            CONFIG.xray.enabled = false;
            saveConfig();
            this.removeXRay();
            UI.toast('❌ 透视模式已关闭');
        },

        applyXRay() {
            if (!CONFIG.xray.enabled) return;

            // 查找所有可能的墙体、方块等遮挡元素
            const elements = document.querySelectorAll(
                'div[class*="block"], ' +
                'div[class*="wall"], ' +
                'div[class*="structure"], ' +
                'div[class*="obstacle"], ' +
                'canvas'
            );

            elements.forEach(el => {
                if (el.id === 'xray-control-panel' || el.id === 'xray-toast') return;

                const key = el.constructor.name + '_' + Math.random();
                
                // 保存原始样式
                if (!this.originalOpacities.has(el)) {
                    this.originalOpacities.set(el, window.getComputedStyle(el).opacity);
                    this.originalFilters.set(el, window.getComputedStyle(el).filter);
                }

                // 应用透视效果
                el.style.opacity = CONFIG.xray.opacity.toString();
                el.style.pointerEvents = 'none';
                el.classList.add('xray-transparent');
            });

            // 对3D Canvas进行处理
            const canvas = document.querySelector('canvas');
            if (canvas && CONFIG.xray.mode === 'block') {
                canvas.style.opacity = CONFIG.xray.opacity.toString();
            }
        },

        removeXRay() {
            // 恢复所有元素
            document.querySelectorAll('.xray-transparent').forEach(el => {
                const opacity = this.originalOpacities.get(el);
                const filter = this.originalFilters.get(el);
                
                if (opacity !== undefined) el.style.opacity = opacity;
                if (filter !== undefined) el.style.filter = filter;
                
                el.style.pointerEvents = 'auto';
                el.classList.remove('xray-transparent');
            });

            this.originalOpacities.clear();
            this.originalFilters.clear();
        },

        adjustOpacity(delta) {
            CONFIG.xray.opacity = Math.max(0.1, Math.min(1, CONFIG.xray.opacity + delta));
            saveConfig();
            if (CONFIG.xray.enabled) {
                this.removeXRay();
                this.applyXRay();
            }
            UI.toast(`透视透明度: ${(CONFIG.xray.opacity * 100).toFixed(0)}%`);
        }
    };

    // ============================
    // 玩家系统
    // ============================
    const PlayerSystem = {
        playerElements: new Set(),

        enable() {
            CONFIG.player.highlight = true;
            saveConfig();
            this.applyHighlight();
            UI.toast('👤 玩家高亮已启用');
        },

        disable() {
            CONFIG.player.highlight = false;
            saveConfig();
            this.removeHighlight();
            UI.toast('❌ 玩家高亮已关闭');
        },

        applyHighlight() {
            if (!CONFIG.player.highlight) return;

            // 注入玩家高亮样式
            let style = document.getElementById('player-highlight-style');
            if (!style) {
                style = document.createElement('style');
                style.id = 'player-highlight-style';
                style.textContent = `
                    [class*="player"],
                    [class*="character"],
                    [class*="entity"],
                    [class*="avatar"] {
                        filter: drop-shadow(0 0 8px ${CONFIG.colors.secondary}) 
                                drop-shadow(0 0 4px ${CONFIG.colors.accent}) !important;
                        text-shadow: 0 0 10px ${CONFIG.colors.primary} !important;
                    }
                `;
                document.head.appendChild(style);
            }
        },

        removeHighlight() {
            const style = document.getElementById('player-highlight-style');
            if (style) style.remove();
        },

        enableTracking() {
            CONFIG.player.tracking = true;
            saveConfig();
            this.startTracking();
            UI.toast('📍 玩家追踪已启用');
        },

        disableTracking() {
            CONFIG.player.tracking = false;
            saveConfig();
            this.stopTracking();
            UI.toast('❌ 追踪已关闭');
        },

        startTracking() {
            setInterval(() => {
                if (!CONFIG.player.tracking) return;
                
                const players = document.querySelectorAll('[class*="player"]');
                players.forEach(player => {
                    const rect = player.getBoundingClientRect();
                    console.log(`玩家位置: X=${rect.left}, Y=${rect.top}, 距离=${Math.sqrt(rect.left**2 + rect.top**2)}`);
                });
            }, 1000);
        },

        stopTracking() {
            // 追踪停止
        }
    };

    // ============================
    // 准星系统
    // ============================
    const CrosshairSystem = {
        element: null,
        styles: [
            // 0: 十字准星
            () => `
                <div style="position:absolute;top:50%;left:0;width:100%;height:2px;
                    background:${CONFIG.colors.primary};transform:translateY(-50%);
                    box-shadow:0 0 5px ${CONFIG.colors.primary}"></div>
                <div style="position:absolute;top:0;left:50%;width:2px;height:100%;
                    background:${CONFIG.colors.primary};transform:translateX(-50%);
                    box-shadow:0 0 5px ${CONFIG.colors.primary}"></div>
            `,
            // 1: 圆点
            () => `
                <div style="position:absolute;top:50%;left:50%;width:10px;height:10px;
                    background:${CONFIG.colors.primary};border-radius:50%;
                    transform:translate(-50%,-50%);box-shadow:0 0 8px ${CONFIG.colors.primary}"></div>
            `,
            // 2: 菱形
            () => `
                <div style="position:absolute;top:50%;left:50%;width:12px;height:12px;
                    background:transparent;border:2px solid ${CONFIG.colors.primary};
                    transform:translate(-50%,-50%) rotate(45deg);
                    box-shadow:0 0 5px ${CONFIG.colors.primary}"></div>
            `,
            // 3: 方形
            () => `
                <div style="position:absolute;top:50%;left:50%;width:14px;height:14px;
                    background:transparent;border:2px solid ${CONFIG.colors.secondary};
                    transform:translate(-50%,-50%);
                    box-shadow:0 0 8px ${CONFIG.colors.secondary}"></div>
            `,
            // 4: 三角形
            () => `
                <div style="position:absolute;top:50%;left:50%;width:0;height:0;
                    border-left:8px solid transparent;border-right:8px solid transparent;
                    border-bottom:14px solid ${CONFIG.colors.primary};
                    transform:translate(-50%,-50%);
                    filter:drop-shadow(0 0 3px ${CONFIG.colors.primary})"></div>
            `,
            // 5: 圆环
            () => `
                <div style="position:absolute;top:50%;left:50%;width:16px;height:16px;
                    background:transparent;border:2px solid ${CONFIG.colors.accent};border-radius:50%;
                    transform:translate(-50%,-50%);
                    box-shadow:0 0 8px ${CONFIG.colors.accent};animation:spinCrosshair 3s linear infinite"></div>
            `,
            // 6: 复合准星
            () => `
                <div style="position:absolute;top:50%;left:0;width:100%;height:1px;
                    background:${CONFIG.colors.primary};transform:translateY(-50%);
                    box-shadow:0 0 4px ${CONFIG.colors.primary}"></div>
                <div style="position:absolute;top:0;left:50%;width:1px;height:100%;
                    background:${CONFIG.colors.primary};transform:translateX(-50%);
                    box-shadow:0 0 4px ${CONFIG.colors.primary}"></div>
                <div style="position:absolute;top:50%;left:50%;width:6px;height:6px;
                    background:${CONFIG.colors.secondary};border-radius:50%;
                    transform:translate(-50%,-50%);box-shadow:0 0 6px ${CONFIG.colors.secondary}"></div>
            `
        ],

        init() {
            // 注入动画样式
            let style = document.getElementById('crosshair-style');
            if (!style) {
                style = document.createElement('style');
                style.id = 'crosshair-style';
                style.textContent = `
                    @keyframes spinCrosshair {
                        0% { transform: translate(-50%, -50%) rotate(0deg); }
                        100% { transform: translate(-50%, -50%) rotate(360deg); }
                    }
                `;
                document.head.appendChild(style);
            }

            // 创建准星元素
            this.element = document.createElement('div');
            Object.assign(this.element.style, {
                position: 'fixed',
                top: '50%',
                left: '50%',
                width: CONFIG.crosshair.size + 'px',
                height: CONFIG.crosshair.size + 'px',
                zIndex: '9997',
                pointerEvents: 'none',
                transform: 'translate(-50%, -50%)',
                display: CONFIG.crosshair.enabled ? 'block' : 'none'
            });
            document.body.appendChild(this.element);
            this.updateStyle();
        },

        updateStyle() {
            if (!this.element) return;
            this.element.innerHTML = this.styles[CONFIG.crosshair.style]();
        },

        nextStyle() {
            CONFIG.crosshair.style = (CONFIG.crosshair.style + 1) % this.styles.length;
            saveConfig();
            this.updateStyle();
            UI.toast(`准星样式已切换: ${CONFIG.crosshair.style + 1}/${this.styles.length}`);
        },

        toggle() {
            CONFIG.crosshair.enabled = !CONFIG.crosshair.enabled;
            saveConfig();
            if (this.element) {
                this.element.style.display = CONFIG.crosshair.enabled ? 'block' : 'none';
            }
            UI.toast(`🎯 准星: ${CONFIG.crosshair.enabled ? '开启' : '关闭'}`);
        }
    };

    // ============================
    // 键盘控制系统
    // ============================
    const KeyControl = {
        init() {
            document.addEventListener('keydown', (e) => {
                // 调试: 按下 T 切换透视
                if (e.key === 't' || e.key === 'T') {
                    CONFIG.xray.enabled ? XRay.disable() : XRay.enable();
                }
                // 按下 P 切换玩家高亮
                if (e.key === 'p' || e.key === 'P') {
                    CONFIG.player.highlight ? PlayerSystem.disable() : PlayerSystem.enable();
                }
                // 按下 C 切换准星
                if (e.key === 'c' || e.key === 'C') {
                    CrosshairSystem.nextStyle();
                }
                // 按下 G 切换玩家追踪
                if (e.key === 'g' || e.key === 'G') {
                    CONFIG.player.tracking ? PlayerSystem.disableTracking() : PlayerSystem.enableTracking();
                }
                // 按下 O 增加透视透明度
                if (e.key === 'o' || e.key === 'O') {
                    XRay.adjustOpacity(0.1);
                }
                // 按下 I 降低透视透明度
                if (e.key === 'i' || e.key === 'I') {
                    XRay.adjustOpacity(-0.1);
                }
            });
        }
    };

    // ============================
    // 主控制面板
    // ============================
    function initializePanel() {
        const panel = UI.createPanel();

        document.getElementById('xray-toggle').addEventListener('click', () => {
            CONFIG.xray.enabled ? XRay.disable() : XRay.enable();
            document.getElementById('xray-toggle').textContent = 
                CONFIG.xray.enabled ? '🔍 透视: ON' : '🔍 透视: OFF';
        });

        document.getElementById('player-toggle').addEventListener('click', () => {
            CONFIG.player.highlight ? PlayerSystem.disable() : PlayerSystem.enable();
            document.getElementById('player-toggle').textContent = 
                CONFIG.player.highlight ? '👤 玩家高亮: ON' : '👤 玩家高亮: OFF';
        });

        document.getElementById('tracking-toggle').addEventListener('click', () => {
            CONFIG.player.tracking ? PlayerSystem.disableTracking() : PlayerSystem.enableTracking();
            document.getElementById('tracking-toggle').textContent = 
                CONFIG.player.tracking ? '📍 追踪: ON' : '📍 追踪: OFF';
        });

        document.getElementById('crosshair-toggle').addEventListener('click', () => {
            CrosshairSystem.toggle();
            document.getElementById('crosshair-toggle').textContent = 
                CONFIG.crosshair.enabled ? '🎯 准星: ON' : '🎯 准星: OFF';
        });

        document.getElementById('panel-close').addEventListener('click', () => {
            panel.remove();
        });
    }

    // ============================
    // 初始化
    // ============================
    function initialize() {
        console.log('🚀 Bloxd.io 透视外挂 v10.0 正在加载...');

        // 等待页面加载完成
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                CrosshairSystem.init();
                initializePanel();
                KeyControl.init();
                PlayerSystem.applyHighlight();
                UI.toast('✅ 透视外挂已加载完成！按 T=透视 P=高亮 C=准星 G=追踪');
            });
        } else {
            CrosshairSystem.init();
            initializePanel();
            KeyControl.init();
            PlayerSystem.applyHighlight();
            UI.toast('✅ 透视外挂已加载完成！按 T=透视 P=高亮 C=准星 G=追踪');
        }
    }

    // 延迟启动，确保页面完全加载
    setTimeout(initialize, 1000);

})();
