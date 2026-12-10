// 浏览器埋点 SDK：兼容 Go 采集器 /pingd/front/web（旧参数名不变）。
// 用法：
//   <script src="/sdk/dist/index.js"></script>
//   <script>siteH5.configure({ pvid: '800800' }); siteH5.pgv();</script>
interface SiteH5Options {
	collectUrl?: string;
	pvid?: string | number;
}

interface SiteH5 {
	configure(opts?: SiteH5Options | null): void;
	pgv(): void;
	clickStat(evName: string): void;
}

type ReportParams = Record<string, string | number>;
type StorageKind = 'local' | 'session';

declare global {
	interface Window {
		siteH5?: SiteH5;
	}
}

const DEFAULT_PATH = '/pingd/front/web';
const UVMARK_KEY = 'uvmark';
const SESSION_KEY = 'nodelogs_session_id';

const settings: { collectUrl: string | null; pvid: string | number } = { collectUrl: null, pvid: '800800' };

function defaultCollectUrl() {
	try {
		if (window.location && window.location.origin) return window.location.origin + DEFAULT_PATH;
	} catch (e) { /* 忽略：退化为相对路径 */ }
	return DEFAULT_PATH;
}

function collectUrl() {
	return settings.collectUrl || defaultCollectUrl();
}

function storage(kind: StorageKind) {
	try {
		return kind === 'session' ? window.sessionStorage : window.localStorage;
	} catch (e) {
		return null;
	}
}

function genId() {
	try {
		const crypto = window.crypto;
		if (crypto && typeof crypto.randomUUID === 'function') {
			return crypto.randomUUID().replace(/-/g, '');
		}
		if (crypto && typeof crypto.getRandomValues === 'function') {
			const bytes = new Uint8Array(16);
			crypto.getRandomValues(bytes);
			let hex = '';
			for (let i = 0; i < bytes.length; i++) {
				hex += ('0' + bytes[i].toString(16)).slice(-2);
			}
			return hex;
		}
	} catch (e) { /* 忽略：退化为 Math.random */ }
	return Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function getOrCreate(kind: StorageKind, key: string) {
	const store = storage(kind);
	if (store) {
		try {
			const val = store.getItem(key);
			if (val) return val;
			const created = genId();
			try { store.setItem(key, created); } catch (e) { /* 存储不可写：仅本次有效 */ }
			return created;
		} catch (e) { /* 存储不可读：退化为本次有效 */ }
	}
	return genId();
}

function safe<T, F>(fn: () => T, fallback: F): NonNullable<T> | F {
	try {
		const v = fn();
		return v === undefined || v === null ? fallback : v;
	} catch (e) {
		return fallback;
	}
}

// 每次调用生成全新参数对象：保留全部旧参数名，新增 event_id/session_id。
function buildParams(overrides?: ReportParams): ReportParams {
	const loc: Partial<Location> = window.location || {};
	const screen: Partial<Screen> = window.screen || {};
	const nav: Partial<Navigator> & { userLanguage?: string } = window.navigator || {};
	const params: ReportParams = {
		dm: safe(function () { return loc.host; }, ''),
		pvid: settings.pvid,
		uvmark: getOrCreate('local', UVMARK_KEY),
		session_id: getOrCreate('session', SESSION_KEY),
		event_id: genId(),
		url: safe(function () { return loc.pathname; }, ''),
		arg: safe(function () { return loc.search; }, ''),
		ty: 0,
		v: '1.0.0',
		scr: safe(function () { return screen.width + 'x' + screen.height; }, ''),
		scl: safe(function () { return screen.colorDepth + '-bit'; }, ''),
		lg: safe(function () { return (nav.language || nav.userLanguage || '').toLowerCase(); }, ''),
		tz: safe(function () { return new Date().getTimezoneOffset() / 60; }, ''),
		d: Date.now(),
		random: safe(function () { return Math.random().toString().slice(2, 24); }, '')
	};
	const refHost = safe(function () {
		const ref = window.document.referrer;
		if (ref === '') return '';
		if (typeof ref !== 'string') return null;
		const parsed = new window.URL(ref);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.hostname : null;
	}, null);
	if (refHost !== null) params.ref_host = refHost;
	if (overrides) {
		for (const k in overrides) {
			if (Object.prototype.hasOwnProperty.call(overrides, k)) params[k] = overrides[k];
		}
	}
	return params;
}

function serialize(obj: ReportParams) {
	const str = [];
	for (const p in obj) {
		if (Object.prototype.hasOwnProperty.call(obj, p)) {
			str.push(encodeURIComponent(p) + '=' + encodeURIComponent(obj[p]));
		}
	}
	return str.join('&');
}

function sendBeacon(query: string) {
	try {
		const nav = window.navigator;
		if (nav && typeof nav.sendBeacon === 'function') {
			return nav.sendBeacon(collectUrl() + '?' + query);
		}
	} catch (e) { /* 静默失败 */ }
	return false;
}

function sendImage(query: string) {
	try {
		// fmt=gif：图片 Beacon 兼容场景下服务端返回透明 GIF。
		const img = new window.Image();
		img.onload = img.onabort = img.onerror = function () {
			img.onload = img.onabort = img.onerror = null;
		};
		img.src = collectUrl() + '?' + query + '&fmt=gif';
		return true;
	} catch (e) { /* 静默失败 */ }
	return false;
}

function report(overrides?: ReportParams) {
	const query = serialize(buildParams(overrides));
	if (!sendBeacon(query)) sendImage(query);
}

const siteH5: SiteH5 = {
	configure: function (opts) {
		if (!opts) return;
		if (opts.collectUrl) settings.collectUrl = opts.collectUrl;
		if (opts.pvid) settings.pvid = opts.pvid;
	},
	pgv: function () { report(); },
	clickStat: function (evName) { report({ dm: 'click', url: evName }); }
};

try {
	if (typeof window.addEventListener === 'function') {
		window.addEventListener('unload', function () {
			try { sendBeacon(serialize(buildParams({ d: Date.now() }))); } catch (e) { /* 静默失败 */ }
		});
	}
} catch (e) { /* 忽略 */ }

window.siteH5 = siteH5;
