// Expose a local DOM surface to the engine. Keep the host's globals untouched.
const metrics = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
const width = metrics.windowWidth, height = metrics.windowHeight;
const ratio = metrics.pixelRatio || 1;
const noop = () => {};

// Emscripten 的 random_get 是同步接口。微信返回随机字节的回调是异步的，
// 因此在引擎启动前预取，后续在剩余不足一批时补充，绝不重复使用已消费的字节。
const nativeCrypto = globalThis.crypto || GameGlobal.crypto;
const blockSize = 65536;
let available = new Uint8Array(0);
let refilling = false;

async function prepareCrypto() {
    if (nativeCrypto?.getRandomValues || refilling) return;
    refilling = true;
    try {
        const source = typeof wx.getRandomValues === 'function' ? wx : wx.getUserCryptoManager?.();
        if (!source?.getRandomValues) throw Error('WeChat secure random API unavailable');
        const result = await new Promise((resolve, reject) => source.getRandomValues({
            length: blockSize, success: resolve,
            fail: err => reject(Error(err?.errMsg || 'WeChat getRandomValues failed'))
        }));
        const block = new Uint8Array(result.randomValues);
        if (block.length !== blockSize) throw Error('Invalid WeChat random byte count');
        const next = new Uint8Array(available.length + block.length);
        next.set(available);
        next.set(block, available.length);
        available.fill(0);
        block.fill(0);
        available = next;
    } finally {
        refilling = false;
    }
}

const engineCrypto = nativeCrypto?.getRandomValues ? nativeCrypto : {
    getRandomValues(view) {
        if (!ArrayBuffer.isView(view) || view.byteLength > blockSize) throw Error('Invalid random buffer');
        const size = view.byteLength;
        if (size > available.length) throw Error('WeChat secure random buffer exhausted');
        new Uint8Array(view.buffer, view.byteOffset, size).set(available.subarray(0, size));
        available.fill(0, 0, size);
        available = available.subarray(size);
        if (available.length < blockSize / 2) prepareCrypto().catch(err => console.error('MINI_RANDOM_FAILED', err));
        return view;
    }
};

function events(target) {
    const listeners = new Map();
    return Object.assign(target, {
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
        dispatchEvent(event) {
            for (const fn of listeners.get(event.type) || []) fn.call(this, event);
            return !event.defaultPrevented;
        }
    });
}

function element(tag) {
    return events({
        tagName: tag.toUpperCase(), style: {}, children: [], value: '',
        appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
        removeChild(child) { this.children = this.children.filter(item => item !== child); },
        setAttribute(key, value) { this[key] = value; }, getAttribute(key) { return this[key]; },
        removeAttribute(key) { delete this[key]; }, focus: noop, blur: noop,
        remove: noop, click: noop, setSelectionRange: noop,
        getBoundingClientRect: () => ({left:0, top:0, bottom:height, right:width, x:0, y:0, width, height})
    });
}

const native = GameGlobal.canvas || wx.createCanvas();
const getContext = native.getContext.bind(native);
// Godot 会在画布的父节点挂载输入法元素。小游戏画布没有 DOM，
// 开发者工具的原生 DOM 也不能直接接收适配器创建的元素。
const body = element('body');
const attrs = Object.assign(element('canvas'), {
    id: 'canvas', parentElement: body, parentNode: body,
    tabIndex: 0, clientWidth: width, clientHeight: height,
    getContext: (type, options) => getContext(type, options)
});
let canvas;
try {
    Object.assign(native, attrs);
    canvas = native;
} catch {
    canvas = new Proxy(attrs, {
        get(target, name) {
            if (name in target) return target[name];
            const value = native[name];
            return typeof value === 'function' ? value.bind(native) : value;
        },
        set(target, name, value) {
            if (name === 'width' || name === 'height') native[name] = value;
            else target[name] = value;
            return true;
        }
    });
}
canvas.width = Math.round(width * ratio);
canvas.height = Math.round(height * ratio);
const doc = events({
    documentElement: body, body, head: element('head'), activeElement: canvas,
    hidden: false, visibilityState: 'visible', fullscreenElement: null,
    createElement(tag) {
        if (tag === 'canvas') return wx.createCanvas();
        if (tag === 'img') return wx.createImage();
        return element(tag);
    },
    querySelector: key => key === 'body' ? body : ['canvas','#canvas','#'].includes(key) ? canvas : null,
    getElementsByTagName: tag => tag === 'canvas' ? [canvas] : [],
    getElementById: key => key === 'canvas' ? canvas : null
});
const windowAdapter = events({
    canvas, document: doc, innerWidth: width, innerHeight: height, devicePixelRatio: ratio,
    navigator: {language: 'zh-CN', languages: ['zh-CN'], userAgent: 'WeChat MiniGame', platform: metrics.platform || 'WeChat'},
    location: {href:'game.js', protocol:'game:', pathname:'game.js'}, screen: {width,height},
    requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout, setInterval, clearInterval,
    isSecureContext: true, performance: globalThis.performance || {now: () => Date.now()},
    console, WebAssembly: WXWebAssembly, crypto: engineCrypto, focus: noop, alert: console.warn
});
windowAdapter.window = windowAdapter;
windowAdapter.self = windowAdapter;
doc.defaultView = windowAdapter;
GameGlobal.__adapter = {canvas, window: windowAdapter, document: doc, prepareCrypto};

function dispatch(type, data) {
    const points = array => Array.from(array || [], point => ({
        ...point, target: canvas, pageX: point.pageX ?? point.clientX, pageY: point.pageY ?? point.clientY
    }));
    const touches = points(data.touches);
    const event = {type, touches, targetTouches: touches, changedTouches: points(data.changedTouches),
        target: canvas, currentTarget: canvas, timeStamp: data.timeStamp || Date.now(),
        preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }};
    for (const surface of [canvas, doc, windowAdapter]) {
        event.currentTarget = surface;
        surface.dispatchEvent(event);
        if (event.stopped) break;
    }
}
wx.onTouchStart(data => dispatch('touchstart', data));
wx.onTouchMove(data => dispatch('touchmove', data));
wx.onTouchEnd(data => dispatch('touchend', data));
wx.onTouchCancel(data => dispatch('touchcancel', data));
function visibility(hidden) {
    doc.hidden = hidden;
    doc.visibilityState = hidden ? 'hidden' : 'visible';
    doc.dispatchEvent({type: 'visibilitychange', target: doc});
    windowAdapter.dispatchEvent({type: hidden ? 'blur' : 'focus', target: windowAdapter});
}
wx.onShow(() => visibility(false));
wx.onHide(() => visibility(true));
