import './adapter.js';
// @imports
import './js/libs/godot.js';

async function start() {
    // @boot
    await GameGlobal.__adapter.prepareCrypto();
    await new Promise((resolve, reject) => wx.loadSubpackage({
        name: 'engine', success: resolve, fail: reject
    }));
    const pack = wx.getFileSystemManager().readFileSync('engine/godot.zip');
    const engine = new GameGlobal.Engine({
        executable: 'godot', canvas: GameGlobal.__adapter.canvas,
        persistentPaths: [], canvasResizePolicy: 0, focusCanvas: false,
        onPrint: console.log.bind(console), onPrintError: console.error.bind(console)
    });
    await Promise.all([engine.init('godot'), engine.preloadFile(new Uint8Array(pack), 'godot.zip')]);
    await engine.start({args: ['--main-pack', 'godot.zip']});
}

start().catch(error => console.error('MINI_START_FAILED', error));
