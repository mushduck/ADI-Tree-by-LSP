var tmp = {}
var temp = tmp // Proxy for tmp
var funcs = {}
var NaNalert = false;

// Tmp will not call these
var activeFunctions = [
	"startData", "onPrestige", "doReset", "update", "automate",
	"buy", "buyMax", "respec", "onPress", "onClick", "onHold", "masterButtonPress",
	"sellOne", "sellAll", "pay", "actualCostFunction", "actualEffectFunction",
	"effectDescription", "display", "fullDisplay", "effectDisplay", "rewardDisplay",
	"tabFormat", "content",
	"onComplete", "onPurchase", "onEnter", "onExit", "done",
	"getUnlocked", "getStyle", "getCanClick", "getTitle", "getDisplay"
]

var noCall = doNotCallTheseFunctionsEveryTick
for (item in noCall) {
	activeFunctions.push(noCall[item])
}

// Add the names of classes to traverse
var traversableClasses = []

function setupTemp() {
	tmp = {}
	tmp.pointGen = {}
	tmp.backgroundStyle = {}
	tmp.displayThings = []
	tmp.scrolled = 0
	tmp.gameEnded = false
	funcs = {}
	
	setupTempData(layers, tmp, funcs)
	for (layer in layers){
		tmp[layer].resetGain = {}
		tmp[layer].nextAt = {}
		tmp[layer].nextAtDisp = {}
		tmp[layer].canReset = {}
		tmp[layer].notify = {}
		tmp[layer].prestigeNotify = {}
		tmp[layer].computedNodeStyle = []
		setupBuyables(layer)
		tmp[layer].trueGlowColor = []
	}

	tmp.other = {
		lastPoints: player.points || decimalZero,
		oomps: decimalZero,
		screenWidth: 0,
		screenHeight: 0,
    }

	updateWidth()

	temp = tmp
}

const boolNames = ["unlocked", "deactivated"]

function setupTempData(layerData, tmpData, funcsData) {
	for (item in layerData){
		if (layerData[item] == null) {
			tmpData[item] = null
		}
		else if (layerData[item] instanceof Decimal)
			tmpData[item] = layerData[item]
		else if (Array.isArray(layerData[item])) {
			tmpData[item] = []
			funcsData[item] = []
			setupTempData(layerData[item], tmpData[item], funcsData[item])
		}
		else if ((!!layerData[item]) && (layerData[item].constructor === Object)) {
			tmpData[item] = {}
			funcsData[item] = []
			setupTempData(layerData[item], tmpData[item], funcsData[item])
		}
		else if ((!!layerData[item]) && (typeof layerData[item] === "object") && traversableClasses.includes(layerData[item].constructor.name)) {
			tmpData[item] = new layerData[item].constructor()
			funcsData[item] = new layerData[item].constructor()
		}
		else if (isFunction(layerData[item]) && !activeFunctions.includes(item)){
			funcsData[item] = layerData[item]
			if (boolNames.includes(item))
				tmpData[item] = false
			else
				tmpData[item] = decimalOne // The safest thing to put probably?
		} else {
			tmpData[item] = layerData[item]
		}
	}	
}


function updateTemp() {
	if (tmp === undefined)
		setupTemp()

	// Continuum / CC1 的反解缓存按 tick 失效（引擎每帧都会走这里）
	if (typeof ADI_continuumClearCache === "function") ADI_continuumClearCache()

	updateTempData(layers, tmp, funcs)

	for (layer in layers){
		tmp[layer].resetGain = getResetGain(layer)
		tmp[layer].nextAt = getNextAt(layer)
		tmp[layer].nextAtDisp = getNextAt(layer, true)
		tmp[layer].canReset = canReset(layer)
		tmp[layer].trueGlowColor = tmp[layer].glowColor
		tmp[layer].notify = shouldNotify(layer)
		tmp[layer].prestigeNotify = prestigeNotify(layer)
		if (tmp[layer].passiveGeneration === true) tmp[layer].passiveGeneration = 1 // new Decimal(true) = decimalZero

	}

	tmp.pointGen = getPointGen()
	tmp.backgroundStyle = readData(backgroundStyle)

	tmp.displayThings = []
	for (thing in displayThings){
		let text = displayThings[thing]
		if (isFunction(text)) text = text()
		tmp.displayThings.push(text) 
	}
}

function updateTempData(layerData, tmpData, funcsData, useThis) {
	for (item in funcsData){
		if (Array.isArray(layerData[item])) {
			if (item !== "tabFormat" && item !== "content") // These are only updated when needed
				updateTempData(layerData[item], tmpData[item], funcsData[item], useThis)
		}
		else if ((!!layerData[item]) && (layerData[item].constructor === Object) || (typeof layerData[item] === "object") && traversableClasses.includes(layerData[item].constructor.name)){
			updateTempData(layerData[item], tmpData[item], funcsData[item], useThis)
		}
		else if (isFunction(layerData[item]) && !isFunction(tmpData[item])){
			let value

			if (useThis !== undefined) value = layerData[item].bind(useThis)()
			else value = layerData[item]()
			Vue.set(tmpData, item, value)
		}
	}	
}

function updateChallengeTemp(layer)
{
	updateTempData(layers[layer].challenges, tmp[layer].challenges, funcs[layer].challenges)
}


function updateBuyableTemp(layer)
{
	updateTempData(layers[layer].buyables, tmp[layer].buyables, funcs[layer].buyables)
}

function updateClickableTemp(layer)
{
	updateTempData(layers[layer].clickables, tmp[layer].clickables, funcs[layer].clickables)
}

function setupBuyables(layer) {
	for (id in layers[layer].buyables) {
		if (isPlainObject(layers[layer].buyables[id])) {
			let b = layers[layer].buyables[id]
			b.actualCostFunction = b.cost
			b.cost = function(x) {
				x = (x === undefined ? player[this.layer].buyables[this.id] : x)
				return layers[this.layer].buyables[this.id].actualCostFunction(x)
			}
			b.actualEffectFunction = b.effect
			b.effect = function(x) {
				x = (x === undefined ? player[this.layer].buyables[this.id] : x)
				return layers[this.layer].buyables[this.id].actualEffectFunction(x)
			}
			// 默认口径显示（YG 定）：所有 buyable 的 tooltip 追加「有效购买数 / 价格购买数」，
			// display 末尾追加「购买数」。统一在这里包装，层定义不必各自写。
			// 用 b.layer/b.id（layerSupport 已绑定）读口径；避免重复包装（setupTemp 会多次调用）。
			if (!b._adiCountWrapped) {
				b._adiCountWrapped = true
				const origTooltip = b.tooltip
				const origDisplay = b.display
				// YG 2026-12-07：tooltip 的「有效购买数」显示总有效数；
				// Tickspeed(a/31) 走 ADI_tsEffPcs()（含 TB/IU3.1/C9C/CC3C/IC3C 加成），其他按钮走 ADI_effPcs。
				const totalEffPcs = function () {
					if (b.layer === "a" && Number(b.id) === 31 && typeof ADI_tsEffPcs === "function") return ADI_tsEffPcs()
					return ADI_effPcs(b.layer, b.id)
				}
				const countLines = function () {
					return "有效购买数：" + format(totalEffPcs()) +
						"\n价格购买数：" + format(ADI_costPcs(b.layer, b.id))
				}
				b.tooltip = function () {
					let base = typeof origTooltip === "function" ? origTooltip.call(this) :
						(origTooltip === undefined ? "" : String(origTooltip))
					// 剥掉原 tooltip 里的「有效购买数：X」片段（避免与统一追加的重复），
					// 只匹配独立整行/开头/结尾（<br> 或 \n 分隔），不动「每个有效购买数 ×X」这类描述。
					if (base) {
						base = base.replace(/(^|\n|<br\s*\/?>)有效购买数：[^<\n]*/g, "$1")
							.replace(/(<br\s*\/?>|\n)\s*$/, "")
					}
					return (base ? base + "\n" : "") + countLines()
				}
				b.display = function () {
					let base = typeof origDisplay === "function" ? origDisplay.call(this) :
						(origDisplay === undefined ? "" : String(origDisplay))
					// YG 2026-12-07：删除「购买数」行，按钮只显示来源于直接购买的有效购买数；
					// 剥掉原 display 自带的「有效购买数 X」行，统一在这里追加，避免重复。
					if (base) {
						base = base.replace(/(^|\n)有效购买数 [^<\n]*(\n|$)/g, "$1")
							.replace(/(<br\s*\/?>|\n)\s*$/, "")
					}
					return (base ? base + "\n" : "") + "有效购买数 " + format(ADI_effPcs(b.layer, b.id))
				}
			}
		}
	}
}

function checkDecimalNaN(x) {
	return (x instanceof Decimal) && !x.eq(x)
}