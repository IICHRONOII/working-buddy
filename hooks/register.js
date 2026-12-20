"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.register = void 0;
var claude_code_1 = require("claude-code");
var work = (0, claude_code_1.atom)({ plugin: 'working-buddy', key: 'work' }, null);
// ---------- what Claude is doing, in plain words ----------
var base = function (p) { return String(p !== null && p !== void 0 ? p : '').split(/[\\/]/).pop() || 'a file'; };
var clip = function (s, n) {
    if (n === void 0) { n = 60; }
    return (s.length > n ? s.slice(0, n - 1) + '…' : s);
};
var words = function (s) { return s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); };
function describe(e) {
    var _a, _b, _c, _d, _e, _f;
    var t = e.tool;
    switch (t) {
        case 'Read': return { kind: 'reading', label: "Reading ".concat(base(e.file_path)) };
        case 'Glob':
        case 'Grep': return { kind: 'searching', label: "Searching for ".concat(clip(String((_a = e.pattern) !== null && _a !== void 0 ? _a : 'files'), 40)) };
        case 'Edit':
        case 'Write':
        case 'NotebookEdit': return { kind: 'writing', label: "Editing ".concat(base((_b = e.file_path) !== null && _b !== void 0 ? _b : e.notebook_path)) };
        case 'Bash': return { kind: 'running', label: clip(String(e.description || 'Running a command')) };
        case 'WebFetch':
        case 'WebSearch': return { kind: 'searching', label: 'Looking something up online' };
        case 'Agent': return { kind: 'helpers', label: clip("Sending a helper: ".concat(String((_c = e.description) !== null && _c !== void 0 ? _c : ''))) };
        case 'Skill': return { kind: 'thinking', label: "Loading ".concat(String((_d = e.skill) !== null && _d !== void 0 ? _d : 'a skill')) };
    }
    var m = /^mcp__(.+?)__(.+)$/.exec(t);
    if (m) {
        var server = words((_e = m[1]) !== null && _e !== void 0 ? _e : ''), tool = (_f = m[2]) !== null && _f !== void 0 ? _f : '';
        if (/search|list|read|get|query/i.test(tool))
            return { kind: 'reading', label: clip("".concat(server, ": ").concat(words(tool))) };
        if (/publish|edit_version|create|write|draft|upload/i.test(tool))
            return { kind: 'shipping', label: clip("".concat(server, ": ").concat(words(tool))) };
        if (/memory/i.test(server))
            return { kind: 'thinking', label: 'Checking my notes' };
        return { kind: 'running', label: clip("".concat(server, ": ").concat(words(tool))) };
    }
    return { kind: 'thinking', label: "Using ".concat(words(t)) };
}
// ---------- the pixel buddy ----------
// 16 x 16 sprite. Letters are palette keys; '.' is empty.
var PAL = {
    k: '#1b2233', // outline
    o: '#d97757', // body (warm orange)
    O: '#b85c3e', // body shade
    w: '#fff4e6', // face plate
    e: '#1b2233', // eyes
    c: '#f2a65a', // cheeks
    a: '#7fd1c7', // antenna light
    g: '#8a94a6', // grey prop
    y: '#ffd45c', // yellow prop
    b: '#5aa9e6', // blue prop
    p: '#ffffff', // paper
};
var BODY = [
    '.......a........',
    '.......k........',
    '....kkkkkkkk....',
    '...koooooooook..',
    '...kowwwwwwwok..',
    '...kowewwwewok..',
    '...kowwwwwwwok..',
    '...kocwwkkwcok..',
    '...koooooooook..',
    '....kkkkkkkk....',
    '.....kOooOk.....',
    '....kOoooooOk...',
    '....kooooooook..',
    '....kOoooooOk...',
    '.....kk..kk.....',
    '.....kk..kk.....',
];
// little props held to the right of the buddy, 6 x 8, drawn at x=10, y=8
var PROPS = {
    thinking: ['......', '......', '......', '......', '......', '......', '......', '......'],
    reading: ['.kkkkk', '.kpppk', '.kpkpk', '.kpppk', '.kpkpk', '.kpppk', '.kkkkk', '......'],
    searching: ['.kkk..', 'kbbbk.', 'kbbbk.', 'kbbbk.', '.kkkk.', '....kk', '.....k', '......'],
    writing: ['....ky', '...kyk', '..kyk.', '.kyk..', 'kgk...', 'kk....', '......', '......'],
    running: ['kkkkkk', 'kbbbbk', 'kbkbbk', 'kbbbbk', 'kkkkkk', 'gggggg', '......', '......'],
    shipping: ['..kk..', '.kyyk.', 'kyyyyk', 'kgyygk', 'kggggk', 'kkkkkk', '......', '......'],
    helpers: ['......', '.kkk..', 'kooOk.', 'kwewk.', 'kooOk.', '.k.k..', '......', '......'],
    powering: ['......', '......', '......', '......', '......', '......', '......', '......'],
    done: ['.....k', '....ky', 'k..ky.', 'ykky..', '.yy...', '......', '......', '......'],
};
// the powered-up form: golden body, glowing eyes, a little crown of spikes
var POWER_PAL = { o: '#ffcf4a', O: '#e0a526', e: '#2fd6ff', a: '#ffffff', c: '#ffe9a8' };
var CROWN = [
    '..y..y..y..',
    '..yk.yk.yk.',
    '.kyykyykyyk',
];
var PX = 3;
function rects(rows, ox, oy, pal) {
    if (pal === void 0) { pal = PAL; }
    var out = '';
    rows.forEach(function (row, y) {
        var _a, _b;
        for (var x = 0; x < row.length; x++) {
            var ch = (_a = row[x]) !== null && _a !== void 0 ? _a : '.';
            var c = (_b = pal[ch]) !== null && _b !== void 0 ? _b : PAL[ch];
            if (c)
                out += "<rect x=\"".concat((ox + x) * PX, "\" y=\"").concat((oy + y) * PX, "\" width=\"").concat(PX, "\" height=\"").concat(PX, "\" fill=\"").concat(c, "\"/>");
        }
    });
    return out;
}
var SVG_OPEN = function (W, H) {
    return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 ".concat(W, " ").concat(H, "\" width=\"").concat(W, "\" height=\"").concat(H, "\" shape-rendering=\"crispEdges\">");
};
var W = 18 * PX, H = 17 * PX;
var CX = 7.5 * PX, CY = 9 * PX;
// a soft golden glow behind the powered-up buddy
var glow = function (dur) {
    return "<ellipse cx=\"".concat(CX, "\" cy=\"").concat(CY, "\" rx=\"").concat(8 * PX, "\" ry=\"").concat(8 * PX, "\" fill=\"#ffd45c\" opacity=\"0.18\"><animate attributeName=\"opacity\" values=\"0.1;0.3;0.1\" dur=\"").concat(dur, "\" repeatCount=\"indefinite\"/></ellipse>");
};
function body(powered) {
    return powered
        ? rects(BODY.slice(2), 0, 3, POWER_PAL) + rects(CROWN, 2, 0)
        : rects(BODY, 0, 1);
}
// powering up: energy swirls around him, he shakes, sparks rise, then a flash and he transforms
function powerUp() {
    var T = 2.4; // seconds of charging before the transform
    var colors = ['#ffd45c', '#7fd1c7', '#ffffff', '#ffd45c', '#7fd1c7', '#ffffff', '#ffd45c', '#7fd1c7'];
    // two rings of pixels orbiting him in opposite directions
    var ring = function (r, dur, dir) { return colors.map(function (c, i) {
        var a = (i / colors.length) * Math.PI * 2;
        var x = CX + Math.cos(a) * r * PX, y = CY + Math.sin(a) * r * 0.85 * PX;
        return "<rect x=\"".concat(x - PX / 2, "\" y=\"").concat(y - PX / 2, "\" width=\"").concat(PX, "\" height=\"").concat(PX, "\" fill=\"").concat(c, "\"/>");
    }).join('') +
        "<animateTransform attributeName=\"transform\" type=\"rotate\" values=\"0 ".concat(CX, " ").concat(CY, ";").concat(dir * 360, " ").concat(CX, " ").concat(CY, "\" dur=\"").concat(dur, "\" repeatCount=\"indefinite\"/>"); };
    // sparks rising up from his feet
    var sparks = [2, 5, 9, 13, 15].map(function (x, i) {
        return "<rect x=\"".concat(x * PX, "\" y=\"").concat(15 * PX, "\" width=\"").concat(PX, "\" height=\"").concat(PX * 2, "\" fill=\"").concat(i % 2 ? '#ffd45c' : '#7fd1c7', "\" opacity=\"0\">") +
            "<animate attributeName=\"y\" values=\"".concat(15 * PX, ";").concat(2 * PX, "\" dur=\"0.7s\" begin=\"").concat(i * 0.14, "s\" repeatCount=\"indefinite\"/>") +
            "<animate attributeName=\"opacity\" values=\"0;1;0\" dur=\"0.7s\" begin=\"".concat(i * 0.14, "s\" repeatCount=\"indefinite\"/></rect>");
    }).join('');
    // the aura grows brighter while he charges
    var aura = "<ellipse cx=\"".concat(CX, "\" cy=\"").concat(CY, "\" rx=\"").concat(8 * PX, "\" ry=\"").concat(8 * PX, "\" fill=\"#ffd45c\" opacity=\"0\">") +
        "<animate attributeName=\"opacity\" values=\"0;0.35\" dur=\"".concat(T, "s\" fill=\"freeze\"/>") +
        "<animate attributeName=\"rx\" values=\"".concat(6 * PX, ";").concat(8.5 * PX, ";").concat(7.5 * PX, ";").concat(8.5 * PX, "\" dur=\"0.4s\" repeatCount=\"indefinite\"/></ellipse>");
    var shake = "<animateTransform attributeName=\"transform\" type=\"translate\" values=\"0 0;-1 0;1 -1;0 0;1 0;-1 -1;0 0\" dur=\"0.18s\" repeatCount=\"indefinite\"/>";
    var hide = "<set attributeName=\"opacity\" to=\"0\" begin=\"".concat(T, "s\" fill=\"freeze\"/>");
    var show = "<animate attributeName=\"opacity\" values=\"0;1\" begin=\"".concat(T, "s\" dur=\"0.15s\" fill=\"freeze\"/>");
    var flash = "<rect x=\"0\" y=\"0\" width=\"".concat(W, "\" height=\"").concat(H, "\" fill=\"#ffffff\" opacity=\"0\"><animate attributeName=\"opacity\" values=\"0;0.95;0\" begin=\"").concat(T - 0.1, "s\" dur=\"0.4s\" fill=\"freeze\"/></rect>");
    var bob = "<animateTransform attributeName=\"transform\" type=\"translate\" values=\"0 0;0 -".concat(PX, ";0 0\" dur=\"0.8s\" repeatCount=\"indefinite\"/>");
    return SVG_OPEN(W, H) +
        "<g>".concat(hide).concat(aura, "<g>").concat(ring(7, '1s', 1), "</g><g>").concat(ring(5, '0.7s', -1), "</g><g>").concat(shake).concat(body(false), "</g>").concat(sparks, "</g>") +
        "<g opacity=\"0\">".concat(show).concat(glow('1.4s'), "<g>").concat(bob).concat(body(true), "</g></g>") +
        flash + '</svg>';
}
function sprite(kind, powered) {
    if (powered === void 0) { powered = false; }
    if (kind === 'powering')
        return powerUp();
    var busy = kind !== 'done';
    // gentle bob while working, a hop when done; the prop wiggles; the antenna blinks
    var bob = busy
        ? "<animateTransform attributeName=\"transform\" type=\"translate\" values=\"0 0;0 -".concat(PX, ";0 0\" dur=\"0.8s\" repeatCount=\"indefinite\"/>")
        : "<animateTransform attributeName=\"transform\" type=\"translate\" values=\"0 0;0 -".concat(PX * 2, ";0 0\" dur=\"0.5s\" repeatCount=\"3\"/>");
    var wiggle = busy
        ? "<animateTransform attributeName=\"transform\" type=\"rotate\" values=\"-8 ".concat(13 * PX, " ").concat(12 * PX, ";8 ").concat(13 * PX, " ").concat(12 * PX, ";-8 ").concat(13 * PX, " ").concat(12 * PX, "\" dur=\"0.6s\" repeatCount=\"indefinite\"/>")
        : '';
    var blink = "<animate attributeName=\"opacity\" values=\"1;0.2;1\" dur=\"1.2s\" repeatCount=\"indefinite\"/>";
    var dots = kind === 'thinking'
        ? [0, 1, 2].map(function (i) { return "<rect x=\"".concat((12 + i * 2) * PX, "\" y=\"").concat(1 * PX, "\" width=\"").concat(PX, "\" height=\"").concat(PX, "\" fill=\"#1b2233\"><animate attributeName=\"opacity\" values=\"0;1;0\" dur=\"1.2s\" begin=\"").concat(i * 0.3, "s\" repeatCount=\"indefinite\"/></rect>"); }).join('')
        : '';
    var antenna = powered ? '' : "<g>".concat(blink).concat(rects(['a'], 7, 1), "</g>");
    return SVG_OPEN(W, H) + (powered ? glow('1.4s') : '') +
        "<g>".concat(bob).concat(body(powered)).concat(antenna, "<g>").concat(wiggle).concat(rects(PROPS[kind], 11, 8, powered ? POWER_PAL : PAL), "</g></g>").concat(dots, "</svg>");
}
// a text buddy for the terminal
var TEXT_FACE = {
    thinking: '[o_o] …', reading: '[o_o]▤', searching: '[o_o]⌕', writing: '[o_o]✎',
    running: '[o_o]▣', shipping: '[o_o]⇪', helpers: '[o_o][o]', powering: '[O_O]⚡ ~*~', done: '[^_^]✓',
};
// ---------- hooks ----------
var POWER_AT = 10; // steps in one turn before he powers up
var register = function (on) {
    var clearTimer = null;
    on('turn.start', function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        var now;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    clearTimer === null || clearTimer === void 0 ? void 0 : clearTimer.cancel();
                    clearTimer = null;
                    return [4 /*yield*/, $.clock.now()];
                case 1:
                    now = _a.sent();
                    return [4 /*yield*/, (0, claude_code_1.update)($, work, function () { return ({ active: true, kind: 'thinking', label: 'Thinking it over', steps: 0, startedAt: now, summary: '' }); })];
                case 2:
                    _a.sent();
                    return [2 /*return*/, next(e)];
            }
        });
    }); });
    on('tool.call', function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        var d, now, result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    d = describe(e);
                    return [4 /*yield*/, $.clock.now()];
                case 1:
                    now = _a.sent();
                    return [4 /*yield*/, (0, claude_code_1.update)($, work, function (w) {
                            if (!w || !w.active)
                                return w;
                            // a big job: after enough steps he powers up once, then stays transformed for the rest of the turn
                            if (!w.powered && w.steps >= POWER_AT)
                                return __assign(__assign({}, w), { kind: 'powering', label: 'Powering up for a big job', powered: true, chargeUntil: now + 3000 });
                            if (w.chargeUntil && now < w.chargeUntil)
                                return w;
                            return __assign(__assign({}, w), { kind: d.kind, label: d.label });
                        })];
                case 2:
                    _a.sent();
                    return [4 /*yield*/, next(e)];
                case 3:
                    result = _a.sent();
                    return [4 /*yield*/, (0, claude_code_1.update)($, work, function (w) { return w && w.active ? __assign(__assign({}, w), { steps: w.steps + 1 }) : w; })];
                case 4:
                    _a.sent();
                    return [2 /*return*/, result];
            }
        });
    }); });
    on('turn.complete', function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        var now, w, secs, time_1, how_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, $.clock.now()];
                case 1:
                    now = _a.sent();
                    return [4 /*yield*/, (0, claude_code_1.read)($, work)];
                case 2:
                    w = _a.sent();
                    if (!(w && w.active)) return [3 /*break*/, 4];
                    secs = Math.max(1, Math.round((now - w.startedAt) / 1000));
                    time_1 = secs >= 60 ? "".concat(Math.floor(secs / 60), "m ").concat(secs % 60, "s") : "".concat(secs, "s");
                    how_1 = e.reason === 'aborted' ? 'Stopped' : e.reason === 'answer' ? 'All done' : 'Finished';
                    return [4 /*yield*/, (0, claude_code_1.update)($, work, function () { return (__assign(__assign({}, w), { active: false, kind: 'done', label: how_1, summary: "".concat(w.steps, " step").concat(w.steps === 1 ? '' : 's', " \u00B7 ").concat(time_1) })); })];
                case 3:
                    _a.sent();
                    clearTimer === null || clearTimer === void 0 ? void 0 : clearTimer.cancel();
                    clearTimer = $.clock.after(8000, function () { void (0, claude_code_1.update)($, work, function (x) { return (x && !x.active ? null : x); }); });
                    _a.label = 4;
                case 4: return [2 /*return*/, next(e)];
            }
        });
    }); });
    on('ui.render', { component: 'AbovePrompt' }, function ($, e, next) { return __awaiter(void 0, void 0, void 0, function () {
        var w, ui, Box, Text, value, figure, Svg, Progress;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, (0, claude_code_1.read)($, work)];
                case 1:
                    w = _a.sent();
                    if (!w)
                        return [2 /*return*/, next(e)];
                    ui = $.ui.resolve(e);
                    Box = ui.Box, Text = ui.Text;
                    value = w.active ? 1 - Math.pow(0.82, w.steps + 1) : 1;
                    figure = w.active ? "step ".concat(w.steps + 1) : w.summary;
                    if (!('Svg' in ui) || !('Progress' in ui)) {
                        return [2 /*return*/, (<Box gap="sm">
          <Text color="claude">{w.powered && w.kind !== 'powering' ? TEXT_FACE[w.kind].replace('[o_o]', '[★_★]').replace('[^_^]', '[★▽★]') : TEXT_FACE[w.kind]}</Text>
          <Text>{w.label}</Text>
          <Text dimColor>{figure}</Text>
        </Box>)];
                    }
                    Svg = ui.Svg, Progress = ui.Progress;
                    return [2 /*return*/, (<Box gap="sm" alignItems="center">
        <Svg source={sprite(w.kind, w.powered)} alt={"Claude's helper: ".concat(w.label)} width={54} height={51} isInteractive/>
        <Box flexDirection="column" flexGrow={1} gap="xs">
          <Box gap="sm">
            <Text bold>{w.label}</Text>
            <Text dimColor>{figure}</Text>
          </Box>
          <Progress label={w.label} value={value} valueText={figure} color={w.active ? '#d97757' : 'success'}/>
        </Box>
      </Box>)];
            }
        });
    }); });
};
exports.register = register;
