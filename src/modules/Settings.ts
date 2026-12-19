import { CustomEvents } from "./Misc/CustomEvents"
import LocalStorage from "./Misc/LocalStorage"
import $ from "jquery"

let initialized = false

export default class Settings {
    _data: UglifierSettings | null = null
    _lastdata: UglifierSettings | null = null
    _inputs = new Map<string, JQuery<HTMLInputElement>>()
    _events = new Map<string, CustomEvent>()

    settingsModal = $("#settings-modal")
    settingsContent = $("#settings-modal>.modal-content")
    settingTemplateElement = $(".template-setting")
    settingsResetDefault = $("#settings-reset-default")

    constructor(
        public storageKey = "_GLUStorage"
    ) {
        if (!LocalStorage.Exists(this.storageKey)) {
            LocalStorage.Create(this.storageKey, { settings: defaultSettings })
        } else if (!LocalStorage.Get(this.storageKey, "settings")) {
            LocalStorage.Set(this.storageKey, "settings", defaultSettings)
        }
    }

    Init() {
        if (initialized) throw Error("Settings module is already initialized!")

        const initTime = Date.now()

        this._data = LocalStorage.Get<UglifierSettings>(this.storageKey, "settings", defaultSettings)
        this._lastdata = this._data

        this.settingsList.forEach(setting => {
            const element = this.settingTemplateElement.contents().clone()
            if (setting.type == "header") {
                element.children(`:not(.setting-name)`).remove()
                element.addClass("setting-header")
                    .appendTo(this.settingsContent)

                element.find(".setting-name")
                    .addClass("tooltipped")
                    .attr("tooltip-align", "right")
                    .attr("tooltip-content", setting.description)
                    .text(setting.name)
                return
            }

            element.children(`:not(#${setting.type === "number" ? "text" : setting.type}, .setting-name)`).remove()

            const input = element.find<HTMLInputElement>(".settinginput")
            if (input.length === 0) {
                element.remove()
                console.warn(`unable to add setting '${setting.id}'. (missing input element)`)

                return
            }

            const settingNameElement = element.find(".setting-name")
                .addClass("tooltipped")
                .attr("tooltip-align", "right")
                .attr("tooltip-content", setting.description)

            if (setting.tag && typeof (setting.tag) == "string") {
                settingNameElement.html(`<span>${setting.name}</span><span class="setting-tag">${setting.tag}</span>`)
            } else settingNameElement.text(setting.name)

            input.attr("id", setting.id)
            input.on(setting.type === "dropdown" ? "change" : "input", () => this.UpdateSetting(setting, input))
            this._data[setting.id] ??= defaultSettings[setting.id]

            switch (setting.type) {
                case "checkbox":
                    input.prop("checked", this._data[setting.id])
                    break;
                case "text":
                    input.val(this._data[setting.id])
                    break;
                case "number":
                    input.val(parseFloat(this._data[setting.id]))
                    break;
                case "dropdown":
                    setting.values?.forEach((value, index) => {
                        input.append($(document.createElement("option")).attr("value", index).text(value))
                    })

                    const options: HTMLOptionsCollection = input.prop("options")

                    if (!options.item(this._data[setting.id])) {
                        this._data[setting.id] = setting.values[defaultSettings[setting.id]]
                        this.UpdateSetting(setting, input)
                    }

                    input.val(this._data[setting.id])
                    break;
                default:
                    console.warn(`unable to set setting value for '${setting.id}'. (unknown input type)`)
                    break;
            }

            element.appendTo(this.settingsContent)

            this._inputs.set(setting.id, input)
            this._events.set(setting.id, CustomEvents.CreateEvent(setting.id))
        })

        this.settingsResetDefault.on("click", () => {
            Object.keys(defaultSettings).forEach(key => {
                const setting = this.settingsList.find(setting => setting.id === key)
                if (!setting) return

                this.UpdateSetting(setting, this._inputs.get(setting.id)!, true)
            })
        })

        initialized = true
        console.log(`Loaded Settings. (took ${Date.now() - initTime}ms)`);
        return this
    }

    UpdateSetting(setting: Setting, input: JQuery<HTMLInputElement>, reset?: boolean) {
        let value = null
        switch (setting.type) {
            case "checkbox":
                value = reset ? defaultSettings[setting.id] : input.prop("checked")
                input.prop("checked", value)
                break;
            case "text":
                value = reset ? defaultSettings[setting.id] : input.prop("value")
                input.val(value)
                break;
            case "number":
                let raw = input.val().toString().trim();

                if (raw === "") {
                    value = 0
                } else {
                    value = reset ? defaultSettings[setting.id] : parseFloat(raw)

                    if (Number.isNaN(value)) {
                        value = this._lastdata[setting.id];
                    }
                }

                let clamped = value
                if (setting.min && clamped < setting.min) {
                    clamped = setting.min
                } else if (setting.max && clamped > setting.max) {
                    clamped = setting.max
                }

                if (reset || clamped !== value) input.val(clamped)
                value = clamped
                break;
            case "dropdown":
                value = reset ? defaultSettings[setting.id] : parseInt(input.prop("value"))
                input.val(value)
                break;
        }

        if (value === null) return console.warn(`unable to update setting value for '${setting.id}'. (unknown input type)`)

        this._lastdata = this._data
        this._data[setting.id] = value
        LocalStorage.Edit(this.storageKey, "settings", setting.id, value)

        if (this._events.get(setting.id)) CustomEvents.DispatchEvent(window, this._events.get(setting.id))
    }

    GetSettings(id?: string) {
        const parsedSettings = {}

        Object.keys(this._data ?? {}).forEach(key => {
            const setting = this.settingsList.find(setting => setting.id === key)
            if (!setting) return

            if (setting.type === "dropdown") {
                parsedSettings[setting.id] = setting.values[this._data[setting.id]]
            } else parsedSettings[setting.id] = this._data[setting.id]
        })

        return id ? parsedSettings[id] : parsedSettings
    }

    settingsList: Setting[] = [
        { name: "Output & Compatibility", type: "header" },
        { name: "Minify Output", id: "minify_output", type: "checkbox", description: "Automatically minifies your code to make it as compact as possible." },
        { name: "Remove Type Annotations", tag: "Experimental", id: "remove_type_annotations", type: "checkbox", description: "Automatically removes all LuaU type annotations to prevent syntax errors." },
        { name: "Code Transformations", type: "header" },
        { name: "Number Transform Offset", id: "number_transform_offset", min: 0, max: 9.99999999e+8, type: "number", description: "Maximum random offset applied when transforming numbers." },
        { name: "Meta Dispatch Decoys", id: "metadispatch_decoys", type: "number", min: 1, max: 4, description: "Maximum number of decoy dispatches." },
        { name: "Call Return Chance", id: "callreturn_chance", type: "number", min: 0, max: 1, description: "Probability that each supported expression gets transformed." },
        { name: "Control Flow Obfuscation", type: "header" },
        { name: "Control Flow State Type", id: "controlflow_state", type: "dropdown", description: "How flattened control-flow states are labeled.", values: ["number", "string", "opaque", "table", "tuple", "mixed"] },
        { name: "Control Flow Opaque", id: "controlflow_opaque", type: "checkbox", description: "Wraps each block in an always-true condition to look branch-heavy without changing behavior." },
        { name: "Control Flow Fakes", id: "controlflow_fake", type: "number", min: 0, max: 8, description: "Number of decoy states that never actually run. <b>(0 disables, max 8)</b>." },
        { name: "String Encryption", type: "header" },
        { name: "String Decryption Cache", id: "string_cache", type: "checkbox", description: "Cache decrypted strings and reuse them to avoid redundant decryption." },
        { name: "String Fragements", id: "string_fragment", type: "checkbox", description: "Splits strings into fragements." },
        { name: "String Deduplication", id: "string_dedupe", type: "checkbox", description: "Encrypt identical strings only once and reuse the same encrypted representation to reduce output size." },
        { name: "String Hook Protection", tag: "Roblox Only", id: "string_anti_tamper", type: "checkbox", description: "Detect hooked Lua string functions and prevent compromised decryption from exposing plaintext strings. <b>Roblox only</b>" },
        { name: "If-Statements", type: "header" },
        { name: "Reverse Condition", id: "if_reverse", type: "checkbox", description: "Flip two-branch ifs: <code>if c then A else B</code> becomes <code>if not c then B else A</code>." },
        { name: "Condition Splitting", id: "if_split", type: "checkbox", description: "Break <code>and/or</code> conditions into nested or <code>elseif ifs</code>, preserving short-circuit order." },
        { name: "Dead Branches", id: "if_dead_branch", type: "checkbox", description: "Add an always-false elseif filled with unreachable junk code." },
        { name: "Opaque Wrapping", id: "if_junk", type: "checkbox", description: "Wrap calls and assignments in an always-true if (never wraps local declarations)." },
        { name: "Loop Disguise", id: "if_loop_wrap", type: "checkbox", description: "Disguise an if as <code>while true do ... break end</code> (skipped when the body has a top-level break/continue)." },
        { name: "Transform Chance", id: "if_chance", type: "number", min: 0, max: 1, description: "Probability that each if-statement gets transformed." },
        { name: "Or-Split Body Limit", id: "if_or_body_max", type: "number", min: 0, max: 10, description: "Max statements an 'or'-split will duplicate." },
        { name: "Virtualization / FloVM", type: "header" },
        { name: "Bytecode Encoding", id: "flovm_encoding", type: "dropdown", description: "Encoding format used to serialize the bytecode chunk.", values: ["base64", "hex", "emoji", "numbers", "words", "binary", "octal", "base32", "decimal", "signed"] },
        { name: "String Encryption", id: "flovm_stringencryption", type: "dropdown", description: "String/number-constant encryption scheme.", values: ["sbox", "xor", "xtea", "rc4", "off"] },
        { name: "Virtualization Depth / Layers", tag: "Experimental", id: "flovm_layers", type: "number", min: 1, max: 3, description: "Number of additional virtualization layers applied to the output. <br/><b>WARNING:</b> Each layer significantly increases execution overhead (~10–50x) and output size (~3x)." },
        { name: "Opcode Alias Limit", id: "flovm_aliasmax", type: "number", min: 1, max: 10, description: "Maximum number of custom aliases assigned per opcode. Higher values increase dispatch complexity and output size." },
        { name: "Junk Code Injection", id: "flovm_junk", type: "checkbox", description: "Inject opaque predicates and dead bytecode instructions to complicate static analysis." },
        { name: "Mangle Identifiers", id: "flovm_mangle", type: "checkbox", description: "Replace internal identifiers with randomized, opaque names." },
        { name: "Instruction Layout Randomization", id: "flovm_fieldpermute", type: "checkbox", description: "Randomize instruction field ordering for each build." },
        { name: "Mutate Bytecode", id: "flovm_mutate", type: "checkbox", description: "Mutate the compiled bytecode before virtualizing." },
        { name: "Block Executors", tag: "Roblox Only", id: "flovm_blockExecutors", type: "checkbox", description: "Script crashes if run inside an ROBLOX exploit executor." },
        { name: "Executor Only", tag: "Roblox Only", id: "flovm_executorOnly", type: "checkbox", description: "Script only runs inside an ROBLOX exploit executor and crashes anywhere else." },
    ]
}

export const defaultSettings = {
    minify_output: true,
    controlflow_state: 0,
    controlflow_opaque: true,
    controlflow_fake: 2,
    flovm_encoding: 0,
    remove_type_annotations: false,
    number_transform_offset: 999999,
    vm_watermark: "GLU",
    hide_console: false,
    flovm_layers: 1,
    flovm_aliasmax: 4,
    flovm_junk: true,
    flovm_mangle: true,
    flovm_fieldpermute: true,
    flovm_stringencryption: 0,
    flovm_executorOnly: false,
    flovm_blockExecutors: false,
    flovm_spreadDecoders: true,
    flovm_mutate: true,
    string_anti_tamper: false,
    string_cache: false,
    string_dedupe: false,
    string_fragment: false,
    if_reverse: true,
    if_split: true,
    if_dead_branch: true,
    if_junk: true,
    if_loop_wrap: false,
    if_chance: 0.5,
    if_or_body_max: 3,
    metadispatch_decoys: 1,
    callreturn_chance: 0.5,
}

export type Setting = {
    name: string
    id?: string
    description?: string
    type: "text" | "number" | "checkbox" | "dropdown" | "header",
    values?: string[],
    tag?: string,
    min?: number,
    max?: number,
}

export type UglifierSettings = typeof defaultSettings