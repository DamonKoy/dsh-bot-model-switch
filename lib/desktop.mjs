/**
 * dsh-bot-model-switch — DS Bot desktop entry (`dsBot.ui`).
 *
 * DS Bot's own window no longer runs DSH web client plugins, so the card that
 * lives in `client.js` never showed there. This entry mounts the very same card
 * as a Settings section of the desktop window: one implementation, two hosts.
 *
 * The desktop window forbids eval (`script-src 'self'`), so `client.js` is
 * loaded as an ordinary same-origin script through a loader shim that only
 * captures this package's module and hands every other call on unchanged.
 */

const PACKAGE_ID = "dsh-bot-model-switch"
const SECTION_ID = "model-switch"

let pending = null

function loadCard(react) {
	if (pending) return pending
	pending = new Promise((resolve, reject) => {
		const previous = window.__ModuleLoader__
		let settled = false
		const restore = () => {
			if (window.__ModuleLoader__ === shim) {
				if (previous === undefined) delete window.__ModuleLoader__
				else window.__ModuleLoader__ = previous
			}
		}
		const shim = {
			load(spec) {
				if (spec && spec.id === PACKAGE_ID && typeof spec.factory === "function") {
					try {
						const exported = spec.factory((name) => {
							if (name === "react") return react
							throw new Error(`${PACKAGE_ID}: no module "${name}" on the desktop`)
						})
						settled = true
						resolve(exported)
					} catch (error) {
						settled = true
						reject(error)
					}
					return undefined
				}
				return previous && typeof previous.load === "function" ? previous.load(spec) : undefined
			},
		}
		window.__ModuleLoader__ = shim
		const script = document.createElement("script")
		script.src = new URL("./client.js", import.meta.url).href
		script.async = true
		script.onload = () => {
			restore()
			script.remove()
			if (!settled) reject(new Error(`${PACKAGE_ID}: client.js loaded but registered nothing`))
		}
		script.onerror = () => {
			restore()
			script.remove()
			reject(new Error(`${PACKAGE_ID}: client.js could not be loaded`))
		}
		document.head.appendChild(script)
	})
	pending.catch(() => {
		pending = null
	})
	return pending
}

function localeIsZh() {
	const lang = String(document.documentElement.lang || navigator.language || "zh").toLowerCase()
	return lang.startsWith("zh")
}

// The card is styled with DSH web tokens; map them onto the desktop's own.
const TOKENS = {
	"--dsw-alias-bg-layer-2": "var(--bt-surface-2, var(--bt-surface, rgba(127, 127, 127, 0.08)))",
	"--dsw-alias-border-l2": "var(--bt-border, rgba(127, 127, 127, 0.28))",
	"--dsw-alias-label-primary": "var(--bt-accent, #4D6BFE)",
	"--dsw-alias-label-danger": "var(--bt-danger, #E02135)",
	"--dsw-alias-label-success": "var(--bt-success, #10B981)",
}

export function apply(ctx) {
	const react = ctx.get("react")
	if (!react || typeof ctx.slot !== "function") return undefined
	const h = react.createElement

	function Section() {
		const [card, setCard] = react.useState(null)
		const [error, setError] = react.useState("")
		react.useEffect(() => {
			let alive = true
			loadCard(react).then(
				(exported) => {
					if (alive) setCard(() => exported)
				},
				(failure) => {
					if (alive) setError(failure && failure.message ? failure.message : String(failure))
				},
			)
			return () => {
				alive = false
			}
		}, [])
		if (error) return h("div", { style: { padding: "12px", color: "var(--bt-danger, #E02135)" } }, error)
		if (!card || typeof card.ModelSwitchCard !== "function") {
			return h("div", { style: { padding: "12px", opacity: 0.7 } }, localeIsZh() ? "加载中…" : "Loading…")
		}
		const dict = (card.dictionaries && (localeIsZh() ? card.dictionaries.zh : card.dictionaries.en)) || {}
		const fallback = (card.dictionaries && card.dictionaries.en) || {}
		const t = (key) => dict[key] || fallback[key] || key
		return h(
			"div",
			{ style: { ...TOKENS, padding: "4px 0" }, "data-plugin-config": PACKAGE_ID },
			h(card.ModelSwitchCard, { t }),
		)
	}

	return ctx.slot(
		{
			name: "settings.section",
			id: SECTION_ID,
			priority: 60,
			meta: { label: () => (localeIsZh() ? "批量切模型" : "Model switch") },
		},
		Section,
	)
}

export default apply
