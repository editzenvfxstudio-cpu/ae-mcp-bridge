/*
 * Adobe After Effects ExtendScript Execution Engine (Strict ES3)
 * AE MCP Bridge — host.jsx
 *
 * ES3 Rules:
 * - No const/let, no arrow functions, no template literals, no Array.map/forEach/filter.
 * - After Effects collections (items, layers, keys) are 1-indexed.
 */
#include "json2.js"

function AEMCP_isArray(val) {
    return Object.prototype.toString.apply(val) === "[object Array]";
}

function AEMCP_trim(str) {
    return String(str).replace(/^\s+|\s+$/g, "");
}

function AEMCP_normalizeColor(c) {
    if (typeof c === "string") {
        var hex = AEMCP_trim(c).replace(/^#/, "");
        if (hex.length === 3) {
            hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
        }
        if (hex.length === 6 || hex.length === 8) {
            var hr = parseInt(hex.substr(0, 2), 16) / 255;
            var hg = parseInt(hex.substr(2, 2), 16) / 255;
            var hb = parseInt(hex.substr(4, 2), 16) / 255;
            if (hex.length === 8) {
                var ha = parseInt(hex.substr(6, 2), 16) / 255;
                return [hr, hg, hb, ha];
            }
            return [hr, hg, hb];
        }
    }
    if (!AEMCP_isArray(c) || c.length < 3) {
        return [1, 1, 1];
    }
    var r = Number(c[0]);
    var g = Number(c[1]);
    var b = Number(c[2]);
    if (r > 1 || g > 1 || b > 1) {
        r = r / 255;
        g = g / 255;
        b = b / 255;
    }
    if (c.length >= 4) {
        var a = Number(c[3]);
        if (a > 1) { a = a / 255; }
        return [r, g, b, a];
    }
    return [r, g, b];
}

function AEMCP_ensureRGBA(c) {
    var rgb = AEMCP_normalizeColor(c);
    if (rgb.length === 3) {
        return [rgb[0], rgb[1], rgb[2], 1];
    }
    return rgb;
}

function AEMCP_ensureFolder(folderName) {
    if (!folderName) { return null; }
    var i;
    for (i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (it instanceof FolderItem && it.name === folderName) {
            return it;
        }
    }
    return app.project.items.addFolder(String(folderName));
}

function AEMCP_safeValue(val) {
    if (val === null || val === undefined) {
        return null;
    }
    var t = typeof val;
    if (t === "number" || t === "string" || t === "boolean") {
        return val;
    }
    if (AEMCP_isArray(val)) {
        var out = [];
        var i;
        for (i = 0; i < val.length; i++) {
            out.push(AEMCP_safeValue(val[i]));
        }
        return out;
    }
    if (val instanceof TextDocument) {
        return {
            text: val.text,
            font: val.font,
            fontSize: val.fontSize,
            fillColor: val.applyFill ? val.fillColor : null,
            strokeColor: val.applyStroke ? val.strokeColor : null,
            strokeWidth: val.applyStroke ? val.strokeWidth : 0,
            tracking: val.tracking,
            leading: val.leading
        };
    }
    return String(val);
}

function AEMCP_resolveComp(compId) {
    var proj = app.project;
    if (!proj) {
        throw new Error("No After Effects project is open.");
    }
    if (compId !== undefined && compId !== null && compId !== "") {
        var idNum = Number(compId);
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            var item = proj.item(i);
            if (item instanceof CompItem && item.id === idNum) {
                return item;
            }
        }
        throw new Error("Composition with id " + compId + " not found.");
    }
    var active = proj.activeItem;
    if (active && active instanceof CompItem) {
        return active;
    }
    throw new Error("No active composition selected, and no compId provided.");
}

function AEMCP_resolveLayer(comp, layerIndex, layerName) {
    if (layerIndex !== undefined && layerIndex !== null && layerIndex !== "") {
        var idx = Number(layerIndex);
        if (isNaN(idx) || idx < 1 || idx > comp.numLayers) {
            throw new Error("Layer index " + layerIndex + " out of range (1.." + comp.numLayers + ").");
        }
        return comp.layer(idx);
    }
    if (layerName !== undefined && layerName !== null && layerName !== "") {
        var i;
        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).name === layerName) {
                return comp.layer(i);
            }
        }
        throw new Error("Layer named '" + layerName + "' not found in comp '" + comp.name + "'.");
    }
    throw new Error("Either layerIndex (1-based) or layerName must be provided.");
}

function AEMCP_getLayerType(layer) {
    if (layer instanceof TextLayer) { return "Text"; }
    if (layer instanceof ShapeLayer) { return "Shape"; }
    if (layer instanceof CameraLayer) { return "Camera"; }
    if (layer instanceof LightLayer) { return "Light"; }
    if (layer.nullLayer) { return "Null"; }
    if (layer.adjustmentLayer) { return "Adjustment"; }
    if (layer instanceof AVLayer) {
        if (layer.source instanceof CompItem) { return "Precomp"; }
        if (layer.source && layer.source.mainSource instanceof SolidSource) { return "Solid"; }
        return "AVLayer";
    }
    return "Unknown";
}

function AEMCP_blendingModeToString(mode) {
    if (mode === BlendingMode.NORMAL) { return "NORMAL"; }
    if (mode === BlendingMode.DISSOLVE) { return "DISSOLVE"; }
    if (mode === BlendingMode.DARKEN) { return "DARKEN"; }
    if (mode === BlendingMode.MULTIPLY) { return "MULTIPLY"; }
    if (mode === BlendingMode.COLOR_BURN) { return "COLOR_BURN"; }
    if (mode === BlendingMode.LINEAR_BURN) { return "LINEAR_BURN"; }
    if (mode === BlendingMode.DARKER_COLOR) { return "DARKER_COLOR"; }
    if (mode === BlendingMode.ADD) { return "ADD"; }
    if (mode === BlendingMode.LIGHTEN) { return "LIGHTEN"; }
    if (mode === BlendingMode.SCREEN) { return "SCREEN"; }
    if (mode === BlendingMode.COLOR_DODGE) { return "COLOR_DODGE"; }
    if (mode === BlendingMode.LINEAR_DODGE) { return "LINEAR_DODGE"; }
    if (mode === BlendingMode.LIGHTER_COLOR) { return "LIGHTER_COLOR"; }
    if (mode === BlendingMode.OVERLAY) { return "OVERLAY"; }
    if (mode === BlendingMode.SOFT_LIGHT) { return "SOFT_LIGHT"; }
    if (mode === BlendingMode.HARD_LIGHT) { return "HARD_LIGHT"; }
    if (mode === BlendingMode.VIVID_LIGHT) { return "VIVID_LIGHT"; }
    if (mode === BlendingMode.LINEAR_LIGHT) { return "LINEAR_LIGHT"; }
    if (mode === BlendingMode.PIN_LIGHT) { return "PIN_LIGHT"; }
    if (mode === BlendingMode.HARD_MIX) { return "HARD_MIX"; }
    if (mode === BlendingMode.DIFFERENCE) { return "DIFFERENCE"; }
    if (mode === BlendingMode.EXCLUSION) { return "EXCLUSION"; }
    if (mode === BlendingMode.SUBTRACT) { return "SUBTRACT"; }
    if (mode === BlendingMode.DIVIDE) { return "DIVIDE"; }
    if (mode === BlendingMode.HUE) { return "HUE"; }
    if (mode === BlendingMode.SATURATION) { return "SATURATION"; }
    if (mode === BlendingMode.COLOR) { return "COLOR"; }
    if (mode === BlendingMode.LUMINOSITY) { return "LUMINOSITY"; }
    return String(mode);
}

function AEMCP_stringToBlendingMode(name) {
    var key = String(name).toUpperCase().replace(/[\s-]+/g, "_");
    if (BlendingMode[key] !== undefined) {
        return BlendingMode[key];
    }
    throw new Error("Unknown blending mode: " + name);
}

function AEMCP_trackMatteToString(tm) {
    if (tm === TrackMatteType.NO_TRACK_MATTE) { return "NONE"; }
    if (tm === TrackMatteType.ALPHA) { return "ALPHA"; }
    if (tm === TrackMatteType.ALPHA_INVERTED) { return "ALPHA_INVERTED"; }
    if (tm === TrackMatteType.LUMA) { return "LUMA"; }
    if (tm === TrackMatteType.LUMA_INVERTED) { return "LUMA_INVERTED"; }
    return String(tm);
}

function AEMCP_stringToTrackMatte(name) {
    var key = String(name).toUpperCase().replace(/[\s-]+/g, "_");
    if (key === "NONE" || key === "NO_TRACK_MATTE") { return TrackMatteType.NO_TRACK_MATTE; }
    if (key === "ALPHA") { return TrackMatteType.ALPHA; }
    if (key === "ALPHA_INVERTED") { return TrackMatteType.ALPHA_INVERTED; }
    if (key === "LUMA") { return TrackMatteType.LUMA; }
    if (key === "LUMA_INVERTED") { return TrackMatteType.LUMA_INVERTED; }
    throw new Error("Unknown track matte type: " + name);
}

function AEMCP_interpToString(t) {
    if (t === KeyframeInterpolationType.LINEAR) { return "LINEAR"; }
    if (t === KeyframeInterpolationType.BEZIER) { return "BEZIER"; }
    if (t === KeyframeInterpolationType.HOLD) { return "HOLD"; }
    return String(t);
}

function AEMCP_stringToInterp(name) {
    var key = String(name).toUpperCase();
    if (key === "LINEAR") { return KeyframeInterpolationType.LINEAR; }
    if (key === "BEZIER") { return KeyframeInterpolationType.BEZIER; }
    if (key === "HOLD") { return KeyframeInterpolationType.HOLD; }
    return KeyframeInterpolationType.BEZIER;
}

function AEMCP_resolveProperty(layer, propertyPath) {
    if (!propertyPath) {
        return layer;
    }
    var parts = AEMCP_isArray(propertyPath) ? propertyPath : String(propertyPath).split(".");
    var cur = layer;
    var i;
    var j;

    var aliasMap = {
        "Transform": "ADBE Transform Group",
        "Effects": "ADBE Effect Parade",
        "Layer Styles": "ADBE Layer Styles",
        "Text": "ADBE Text Properties",
        "Source Text": "ADBE Text Document",
        "Masks": "ADBE Mask Parade",
        "Contents": "ADBE Root Vectors Group",
        "Anchor Point": "ADBE Anchor Point",
        "Position": "ADBE Position",
        "Scale": "ADBE Scale",
        "Orientation": "ADBE Orientation",
        "X Rotation": "ADBE Rotate X",
        "Y Rotation": "ADBE Rotate Y",
        "Z Rotation": "ADBE Rotate Z",
        "Rotation": "ADBE Rotate Z",
        "Opacity": "ADBE Opacity"
    };

    for (i = 0; i < parts.length; i++) {
        var seg = AEMCP_trim(parts[i]).replace(/^["']+|["']+$/g, "");
        if (!seg) { continue; }
        var found = null;

        // Direct property() lookup by name or matchName
        try {
            found = cur.property(seg);
        } catch (e1) {
            found = null;
        }

        // Alias lookup
        if (!found && aliasMap[seg]) {
            try {
                found = cur.property(aliasMap[seg]);
            } catch (e2) {
                found = null;
            }
        }

        // Case-insensitive scan across children
        if (!found && cur.numProperties !== undefined) {
            var segLower = seg.toLowerCase();
            for (j = 1; j <= cur.numProperties; j++) {
                var child = cur.property(j);
                if (child.name.toLowerCase() === segLower || child.matchName.toLowerCase() === segLower) {
                    found = child;
                    break;
                }
            }
        }

        if (!found) {
            throw new Error("Property segment '" + seg + "' not found under '" + cur.name + "' (path: " + propertyPath + ").");
        }
        cur = found;
    }
    return cur;
}

function AEMCP_inspectProperty(prop, depth, maxDepth, includeKeyframes) {
    var info = {
        name: prop.name,
        matchName: prop.matchName,
        propertyType: prop.propertyType === PropertyType.PROPERTY ? "PROPERTY"
            : (prop.propertyType === PropertyType.INDEXED_GROUP ? "INDEXED_GROUP" : "NAMED_GROUP")
    };

    if (prop.propertyType === PropertyType.PROPERTY) {
        info.canSetExpression = Boolean(prop.canSetExpression);
        if (prop.canSetExpression) {
            info.expression = prop.expression || "";
            info.expressionEnabled = Boolean(prop.expressionEnabled);
            info.expressionError = prop.expressionError || "";
        }
        info.numKeys = prop.numKeys || 0;
        if (prop.propertyValueType !== PropertyValueType.NO_VALUE) {
            try {
                info.value = AEMCP_safeValue(prop.value);
            } catch (e) {
                info.value = null;
            }
        }
        if (includeKeyframes && prop.numKeys > 0) {
            var keys = [];
            var k;
            for (k = 1; k <= prop.numKeys; k++) {
                keys.push({
                    index: k,
                    time: prop.keyTime(k),
                    value: AEMCP_safeValue(prop.keyValue(k)),
                    inInterpolationType: AEMCP_interpToString(prop.keyInInterpolationType(k)),
                    outInterpolationType: AEMCP_interpToString(prop.keyOutInterpolationType(k))
                });
            }
            info.keyframes = keys;
        }
    } else if (depth < maxDepth && prop.numProperties !== undefined) {
        var children = [];
        var i;
        for (i = 1; i <= prop.numProperties; i++) {
            children.push(AEMCP_inspectProperty(prop.property(i), depth + 1, maxDepth, includeKeyframes));
        }
        info.properties = children;
    } else if (prop.numProperties !== undefined) {
        info.numProperties = prop.numProperties;
    }

    return info;
}

// ============================================================================
// Tool Handlers
// ============================================================================

function AEMCP_get_project_overview(args) {
    var proj = app.project;
    if (!proj) {
        throw new Error("No After Effects project is open.");
    }
    var items = [];
    var i;
    for (i = 1; i <= proj.numItems; i++) {
        var it = proj.item(i);
        var entry = {
            id: it.id,
            index: i,
            name: it.name,
            typeName: it.typeName,
            parentFolderId: it.parentFolder ? it.parentFolder.id : null
        };
        if (it instanceof CompItem) {
            entry.width = it.width;
            entry.height = it.height;
            entry.frameRate = it.frameRate;
            entry.duration = it.duration;
            entry.numLayers = it.numLayers;
        } else if (it instanceof FootageItem) {
            entry.width = it.width;
            entry.height = it.height;
            entry.frameRate = it.frameRate;
            entry.duration = it.duration;
            entry.filePath = it.file ? it.file.fsName : null;
        }
        items.push(entry);
    }

    var activeComp = null;
    if (proj.activeItem && proj.activeItem instanceof CompItem) {
        var ac = proj.activeItem;
        activeComp = {
            id: ac.id,
            name: ac.name,
            width: ac.width,
            height: ac.height,
            frameRate: ac.frameRate,
            duration: ac.duration,
            time: ac.time,
            numLayers: ac.numLayers
        };
    }

    return {
        ok: true,
        aeVersion: app.version,
        projectName: proj.file ? proj.file.name : "Untitled Project",
        projectPath: proj.file ? proj.file.fsName : null,
        numItems: proj.numItems,
        activeComp: activeComp,
        items: items
    };
}

function AEMCP_get_comp_hierarchy(args) {
    var comp = AEMCP_resolveComp(args ? args.compId : null);
    var layers = [];
    var i;

    for (i = 1; i <= comp.numLayers; i++) {
        var l = comp.layer(i);
        var effects = [];
        var fxGroup = null;
        try {
            fxGroup = l.property("ADBE Effect Parade");
        } catch (eFx) {
            fxGroup = null;
        }
        if (fxGroup) {
            var e;
            for (e = 1; e <= fxGroup.numProperties; e++) {
                var fx = fxGroup.property(e);
                effects.push({
                    index: e,
                    name: fx.name,
                    matchName: fx.matchName,
                    enabled: Boolean(fx.enabled)
                });
            }
        }

        var tr = {};
        try {
            var tg = l.property("ADBE Transform Group");
            if (tg) {
                var ap = tg.property("ADBE Anchor Point");
                var pos = tg.property("ADBE Position");
                var sc = tg.property("ADBE Scale");
                var op = tg.property("ADBE Opacity");
                if (ap && ap.propertyValueType !== PropertyValueType.NO_VALUE) { tr.anchorPoint = AEMCP_safeValue(ap.value); }
                if (pos && pos.propertyValueType !== PropertyValueType.NO_VALUE) { tr.position = AEMCP_safeValue(pos.value); }
                if (sc && sc.propertyValueType !== PropertyValueType.NO_VALUE) { tr.scale = AEMCP_safeValue(sc.value); }
                if (op && op.propertyValueType !== PropertyValueType.NO_VALUE) { tr.opacity = AEMCP_safeValue(op.value); }
                if (l.threeDLayer) {
                    var ori = tg.property("ADBE Orientation");
                    var rx = tg.property("ADBE Rotate X");
                    var ry = tg.property("ADBE Rotate Y");
                    var rz = tg.property("ADBE Rotate Z");
                    if (ori) { tr.orientation = AEMCP_safeValue(ori.value); }
                    if (rx) { tr.xRotation = AEMCP_safeValue(rx.value); }
                    if (ry) { tr.yRotation = AEMCP_safeValue(ry.value); }
                    if (rz) { tr.zRotation = AEMCP_safeValue(rz.value); }
                } else {
                    var rot = tg.property("ADBE Rotate Z");
                    if (rot) { tr.rotation = AEMCP_safeValue(rot.value); }
                }
            }
        } catch (eTr) {}

        var tmLayerIndex = null;
        try {
            if (l.trackMatteLayer) {
                tmLayerIndex = l.trackMatteLayer.index;
            }
        } catch (eTm) {}

        var layerInfo = {
            index: l.index,
            name: l.name,
            type: AEMCP_getLayerType(l),
            threeDLayer: Boolean(l.threeDLayer),
            enabled: Boolean(l.enabled),
            shy: Boolean(l.shy),
            solo: Boolean(l.solo),
            locked: Boolean(l.locked),
            parentIndex: l.parent ? l.parent.index : null,
            inPoint: l.inPoint,
            outPoint: l.outPoint,
            startTime: l.startTime,
            blendingMode: l.blendingMode !== undefined ? AEMCP_blendingModeToString(l.blendingMode) : null,
            trackMatteType: l.trackMatteType !== undefined ? AEMCP_trackMatteToString(l.trackMatteType) : "NONE",
            trackMatteLayerIndex: tmLayerIndex,
            effects: effects,
            transform: tr
        };

        if (l instanceof TextLayer) {
            try {
                var td = l.property("ADBE Text Properties").property("ADBE Text Document").value;
                layerInfo.text = td.text;
            } catch (eTxt) {}
        }

        layers.push(layerInfo);
    }

    return {
        ok: true,
        comp: {
            id: comp.id,
            name: comp.name,
            width: comp.width,
            height: comp.height,
            frameRate: comp.frameRate,
            duration: comp.duration,
            time: comp.time,
            bgColor: comp.bgColor,
            numLayers: comp.numLayers
        },
        layers: layers
    };
}

function AEMCP_get_layer_properties(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layer = AEMCP_resolveLayer(comp, args.layerIndex, args.layerName);
    var rootProp = AEMCP_resolveProperty(layer, args.propertyPath || null);
    var maxDepth = args.maxDepth !== undefined ? Number(args.maxDepth) : 4;
    var includeKeyframes = args.includeKeyframes !== undefined ? Boolean(args.includeKeyframes) : true;

    return {
        ok: true,
        compId: comp.id,
        layerIndex: layer.index,
        layerName: layer.name,
        property: AEMCP_inspectProperty(rootProp, 0, maxDepth, includeKeyframes)
    };
}

function AEMCP_manage_composition(args) {
    var action = String(args.action || "create").toLowerCase();
    var comp;

    if (action === "create") {
        var name = args.name || "MCP Comp";
        var w = Number(args.width || 1920);
        var h = Number(args.height || 1080);
        var pa = Number(args.pixelAspect || 1.0);
        var dur = Number(args.duration || 10.0);
        var fps = Number(args.frameRate || 30.0);
        comp = app.project.items.addComp(name, w, h, pa, dur, fps);
        if (args.bgColor) {
            comp.bgColor = AEMCP_normalizeColor(args.bgColor);
        }
        if (args.open !== false) {
            comp.openInViewer();
        }
    } else if (action === "duplicate") {
        comp = AEMCP_resolveComp(args.compId);
        comp = comp.duplicate();
        if (args.name) { comp.name = args.name; }
        if (args.open) { comp.openInViewer(); }
    } else if (action === "resize" || action === "set_properties") {
        comp = AEMCP_resolveComp(args.compId);
        if (args.name) { comp.name = args.name; }
        if (args.width) { comp.width = Number(args.width); }
        if (args.height) { comp.height = Number(args.height); }
        if (args.pixelAspect) { comp.pixelAspect = Number(args.pixelAspect); }
        if (args.duration) { comp.duration = Number(args.duration); }
        if (args.frameRate) { comp.frameRate = Number(args.frameRate); }
        if (args.bgColor) { comp.bgColor = AEMCP_normalizeColor(args.bgColor); }
        if (args.time !== undefined) { comp.time = Number(args.time); }
    } else if (action === "open") {
        comp = AEMCP_resolveComp(args.compId);
        comp.openInViewer();
    } else {
        throw new Error("Unsupported manage_composition action: " + action);
    }

    return {
        ok: true,
        comp: {
            id: comp.id,
            name: comp.name,
            width: comp.width,
            height: comp.height,
            pixelAspect: comp.pixelAspect,
            duration: comp.duration,
            frameRate: comp.frameRate,
            bgColor: comp.bgColor
        }
    };
}

function AEMCP_create_layer(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layerType = String(args.layerType || "solid").toLowerCase();
    var layer = null;
    var dur = args.duration !== undefined ? Number(args.duration) : comp.duration;

    if (layerType === "text") {
        if (args.boxSize && AEMCP_isArray(args.boxSize) && args.boxSize.length >= 2) {
            layer = comp.layers.addBoxText([Number(args.boxSize[0]), Number(args.boxSize[1])]);
        } else {
            layer = comp.layers.addText(args.text || "Text");
        }
        var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        var td = textProp.value;
        if (args.text !== undefined) { td.text = String(args.text); }
        if (args.font) { td.font = String(args.font); }
        if (args.fontSize !== undefined) { td.fontSize = Number(args.fontSize); }
        if (args.color) {
            td.applyFill = true;
            td.fillColor = AEMCP_normalizeColor(args.color);
        }
        if (args.tracking !== undefined) { td.tracking = Number(args.tracking); }
        if (args.justification) {
            var j = String(args.justification).toLowerCase();
            if (j === "left") { td.justification = ParagraphJustification.LEFT_JUSTIFY; }
            else if (j === "center") { td.justification = ParagraphJustification.CENTER_JUSTIFY; }
            else if (j === "right") { td.justification = ParagraphJustification.RIGHT_JUSTIFY; }
        }
        textProp.setValue(td);
        if (args.name) { layer.name = args.name; }
    } else if (layerType === "solid" || layerType === "adjustment") {
        var sName = args.name || (layerType === "adjustment" ? "Adjustment Layer" : "Solid");
        var sColor = args.color ? AEMCP_normalizeColor(args.color) : [0.5, 0.5, 0.5];
        var sw = Number(args.width || comp.width);
        var sh = Number(args.height || comp.height);
        layer = comp.layers.addSolid(sColor, sName, sw, sh, comp.pixelAspect, dur);
        if (layerType === "adjustment") {
            layer.adjustmentLayer = true;
        }
    } else if (layerType === "null") {
        layer = comp.layers.addNull(dur);
        if (args.name) { layer.name = args.name; }
    } else if (layerType === "shape") {
        layer = comp.layers.addShape();
        layer.name = args.name || "Shape Layer";
        var contents = layer.property("ADBE Root Vectors Group");
        var shapes = AEMCP_isArray(args.shapes) ? args.shapes : [{ type: "rect", size: [200, 200], fillColor: [1, 1, 1] }];
        var si;
        for (si = 0; si < shapes.length; si++) {
            var shCfg = shapes[si];
            var grp = contents.addProperty("ADBE Vector Group");
            grp.name = shCfg.name || ("Shape " + (si + 1));
            var grpContents = grp.property("ADBE Vectors Group");
            var st = String(shCfg.type || "rect").toLowerCase();

            if (st === "rect" || st === "rectangle") {
                var rect = grpContents.addProperty("ADBE Vector Shape - Rect");
                if (shCfg.size) { rect.property("ADBE Vector Rect Size").setValue(shCfg.size); }
                if (shCfg.position) { rect.property("ADBE Vector Rect Position").setValue(shCfg.position); }
                if (shCfg.roundness !== undefined) { rect.property("ADBE Vector Rect Roundness").setValue(Number(shCfg.roundness)); }
            } else if (st === "ellipse" || st === "circle") {
                var ell = grpContents.addProperty("ADBE Vector Shape - Ellipse");
                if (shCfg.size) { ell.property("ADBE Vector Ellipse Size").setValue(shCfg.size); }
                if (shCfg.position) { ell.property("ADBE Vector Ellipse Position").setValue(shCfg.position); }
            } else if (st === "star" || st === "polygon") {
                var star = grpContents.addProperty("ADBE Vector Shape - Star");
                if (st === "polygon") { star.property("ADBE Vector Star Type").setValue(2); }
                if (shCfg.points !== undefined) { star.property("ADBE Vector Star Points").setValue(Number(shCfg.points)); }
                if (shCfg.outerRadius !== undefined) { star.property("ADBE Vector Star Outer Radius").setValue(Number(shCfg.outerRadius)); }
                if (shCfg.innerRadius !== undefined) { star.property("ADBE Vector Star Inner Radius").setValue(Number(shCfg.innerRadius)); }
            } else if (st === "path" && shCfg.vertices) {
                var pathProp = grpContents.addProperty("ADBE Vector Shape - Group");
                var myShape = new Shape();
                myShape.vertices = shCfg.vertices;
                if (shCfg.inTangents) { myShape.inTangents = shCfg.inTangents; }
                if (shCfg.outTangents) { myShape.outTangents = shCfg.outTangents; }
                myShape.closed = shCfg.closed !== false;
                pathProp.property("ADBE Vector Shape").setValue(myShape);
            }

            if (shCfg.fillColor !== null && shCfg.fillColor !== undefined) {
                var fill = grpContents.addProperty("ADBE Vector Graphic - Fill");
                fill.property("ADBE Vector Fill Color").setValue(AEMCP_normalizeColor(shCfg.fillColor));
                if (shCfg.fillOpacity !== undefined) {
                    fill.property("ADBE Vector Fill Opacity").setValue(Number(shCfg.fillOpacity));
                }
            }
            if (shCfg.strokeColor) {
                var stroke = grpContents.addProperty("ADBE Vector Graphic - Stroke");
                stroke.property("ADBE Vector Stroke Color").setValue(AEMCP_normalizeColor(shCfg.strokeColor));
                if (shCfg.strokeWidth !== undefined) {
                    stroke.property("ADBE Vector Stroke Width").setValue(Number(shCfg.strokeWidth));
                }
            }
        }
    } else if (layerType === "camera") {
        var cName = args.name || "Camera";
        var center = [comp.width / 2, comp.height / 2];
        layer = comp.layers.addCamera(cName, center);
        if (args.oneNode) {
            layer.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
        }
        if (args.zoom !== undefined) {
            layer.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(Number(args.zoom));
        }
        if (args.pointOfInterest) {
            layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue(args.pointOfInterest);
        }
    } else if (layerType === "light") {
        var lName = args.name || "Light";
        var lCenter = [comp.width / 2, comp.height / 2];
        layer = comp.layers.addLight(lName, lCenter);
        if (args.lightType) {
            var lt = String(args.lightType).toLowerCase();
            if (lt === "parallel") { layer.lightType = LightType.PARALLEL; }
            else if (lt === "spot") { layer.lightType = LightType.SPOT; }
            else if (lt === "point") { layer.lightType = LightType.POINT; }
            else if (lt === "ambient") { layer.lightType = LightType.AMBIENT; }
        }
        var lo = layer.property("ADBE Light Options Group");
        if (args.color) { lo.property("ADBE Light Color").setValue(AEMCP_normalizeColor(args.color)); }
        if (args.intensity !== undefined) { lo.property("ADBE Light Intensity").setValue(Number(args.intensity)); }
        if (args.coneAngle !== undefined && lo.property("ADBE Light Cone Angle")) {
            lo.property("ADBE Light Cone Angle").setValue(Number(args.coneAngle));
        }
        if (args.coneFeather !== undefined && lo.property("ADBE Light Cone Feather 2")) {
            lo.property("ADBE Light Cone Feather 2").setValue(Number(args.coneFeather));
        }
        if (args.castsShadows !== undefined) {
            lo.property("ADBE Light Casts Shadows").setValue(args.castsShadows ? 1 : 0);
        }
        if (args.shadowDarkness !== undefined) {
            lo.property("ADBE Light Shadow Darkness").setValue(Number(args.shadowDarkness));
        }
        if (args.shadowDiffusion !== undefined) {
            lo.property("ADBE Light Shadow Diffusion").setValue(Number(args.shadowDiffusion));
        }
    } else {
        throw new Error("Unsupported layerType: " + layerType);
    }

    if (args.threeDLayer !== undefined && layerType !== "camera" && layerType !== "light") {
        layer.threeDLayer = Boolean(args.threeDLayer);
    }
    if (args.position && AEMCP_isArray(args.position)) {
        layer.property("ADBE Transform Group").property("ADBE Position").setValue(args.position);
    }
    if (args.startTime !== undefined) { layer.startTime = Number(args.startTime); }
    if (args.inPoint !== undefined) { layer.inPoint = Number(args.inPoint); }
    if (args.outPoint !== undefined) { layer.outPoint = Number(args.outPoint); }
    if (args.parentIndex !== undefined && args.parentIndex !== null) {
        layer.parent = AEMCP_resolveLayer(comp, args.parentIndex, null);
    }

    return {
        ok: true,
        compId: comp.id,
        layer: {
            index: layer.index,
            name: layer.name,
            type: AEMCP_getLayerType(layer),
            threeDLayer: Boolean(layer.threeDLayer)
        }
    };
}

var AEMCP_LAYER_STYLE_CMD_IDS = {
    "Drop Shadow": 9000,
    "Inner Shadow": 9001,
    "Outer Glow": 9002,
    "Inner Glow": 9003,
    "Bevel and Emboss": 9004,
    "Satin": 9005,
    "Color Overlay": 9006,
    "Gradient Overlay": 9007,
    "Stroke": 9008
};

function AEMCP_applyStyleCmd(comp, layer, menuName, matchName) {
    var ls = layer.property("ADBE Layer Styles");
    if (!ls) { return null; }
    var styleGroup = ls.property(matchName);
    if (!styleGroup) { return null; }
    if (!styleGroup.enabled) {
        var cmdId = AEMCP_LAYER_STYLE_CMD_IDS[menuName] || app.findMenuCommandId(menuName);
        if (!cmdId) {
            throw new Error("Menu command not found for Layer Style '" + menuName + "'.");
        }
        var prevSelected = [];
        var i;
        for (i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).selected) {
                prevSelected.push(i);
            }
        }
        var attempt;
        for (attempt = 0; attempt < 2; attempt++) {
            var viewer = comp.openInViewer();
            if (viewer && typeof viewer.setActive === "function") {
                viewer.setActive();
            }
            for (i = 1; i <= comp.numLayers; i++) {
                comp.layer(i).selected = false;
            }
            layer.selected = true;
            app.executeCommand(cmdId);
            styleGroup = ls.property(matchName);
            if (styleGroup && styleGroup.enabled) {
                break;
            }
            if (attempt === 0) {
                $.sleep(50);
            }
        }
        layer.selected = false;
        for (i = 0; i < prevSelected.length; i++) {
            comp.layer(prevSelected[i]).selected = true;
        }
        if (!styleGroup || !styleGroup.enabled) {
            throw new Error("Layer Style '" + menuName + "' did not activate via command " + cmdId + ".");
        }
    }
    return styleGroup;
}

function AEMCP_create_3d_text(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var textStr = String(args.text || "TEXT");
    var font = args.font ? String(args.font) : "Impact";
    var fontSize = args.fontSize ? Number(args.fontSize) : 180;
    var tracking = (args.tracking !== undefined) ? Number(args.tracking) : 20;
    var layerName = args.name ? String(args.name) : ("3D_" + textStr.replace(/[^a-zA-Z0-9_-]/g, "_").substr(0, 24));
    var folder = AEMCP_ensureFolder(args.folderName ? String(args.folderName) : "3D_Text_Precomps");

    // Measure text bounds on a temporary text layer first so precomp has generous margin for extrusion + stroke + glow
    var probeComp = app.project.items.addComp("_aemcp_measure", 2400, 1200, 1, comp.duration, comp.frameRate);
    var probeTxt = probeComp.layers.addText(textStr);
    var probeDoc = probeTxt.property("Source Text").value;
    probeDoc.font = font;
    probeDoc.fontSize = fontSize;
    probeDoc.tracking = tracking;
    probeDoc.fillColor = [1, 1, 1];
    if (args.justification === "left") { probeDoc.justification = ParagraphJustification.LEFT_JUSTIFY; }
    else if (args.justification === "right") { probeDoc.justification = ParagraphJustification.RIGHT_JUSTIFY; }
    else { probeDoc.justification = ParagraphJustification.CENTER_JUSTIFY; }
    probeTxt.property("Source Text").setValue(probeDoc);
    var rect = probeTxt.sourceRectAtTime(0, false);
    probeComp.remove();

    var extrudeDepth = (args.extrudeDepth !== undefined) ? Math.max(0, Math.min(24, Math.round(Number(args.extrudeDepth)))) : 8;
    var extrudeOffset = (args.extrudeOffset && AEMCP_isArray(args.extrudeOffset)) ? [Number(args.extrudeOffset[0]), Number(args.extrudeOffset[1])] : [1.4, 2.0];
    var strokeSize = (args.strokeSize !== undefined) ? Number(args.strokeSize) : 12;
    var pad = Math.max(160, Math.ceil(strokeSize * 3 + extrudeDepth * 4 + 80));
    var pcW = Math.min(3840, Math.max(400, Math.ceil(rect.width + pad * 2)));
    var pcH = Math.min(2160, Math.max(240, Math.ceil(rect.height + pad * 2)));
    // Keep even dimensions
    if (pcW % 2 !== 0) { pcW += 1; }
    if (pcH % 2 !== 0) { pcH += 1; }

    var pc = app.project.items.addComp(layerName + "_Precomp", pcW, pcH, 1, comp.duration, comp.frameRate);
    if (folder) { pc.parentFolder = folder; }

    var cx = pcW / 2;
    var cy = pcH / 2;
    var strokeColor = args.strokeColor ? AEMCP_ensureRGBA(args.strokeColor) : [0.02, 0.03, 0.08, 1];
    var extrudeColor = args.extrudeColor ? AEMCP_normalizeColor(args.extrudeColor) : [0.04, 0.05, 0.13];
    if (extrudeColor.length > 3) { extrudeColor = [extrudeColor[0], extrudeColor[1], extrudeColor[2]]; }

    // 1. Build front text matte
    var matteTxt = pc.layers.addText(textStr);
    matteTxt.name = "Face_Text_Matte";
    var mDoc = matteTxt.property("Source Text").value;
    mDoc.font = font;
    mDoc.fontSize = fontSize;
    mDoc.tracking = tracking;
    mDoc.fillColor = [1, 1, 1];
    mDoc.justification = probeDoc.justification;
    matteTxt.property("Source Text").setValue(mDoc);
    var mRect = matteTxt.sourceRectAtTime(0, false);
    matteTxt.property("Anchor Point").setValue([mRect.left + mRect.width / 2, mRect.top + mRect.height / 2]);
    matteTxt.property("Position").setValue([cx, cy]);
    matteTxt.enabled = false;

    // 2. Build 4-color multi-stop gradient solid track-matted to front text
    var colors = (args.gradientColors && AEMCP_isArray(args.gradientColors) && args.gradientColors.length >= 2)
        ? args.gradientColors
        : [[1.0, 0.96, 0.45], [1.0, 0.72, 0.08], [1.0, 0.42, 0.02], [0.85, 0.20, 0.01]];
    var c1 = AEMCP_ensureRGBA(colors[0]);
    var c2 = AEMCP_ensureRGBA(colors.length >= 3 ? colors[1] : colors[0]);
    var c3 = AEMCP_ensureRGBA(colors.length >= 4 ? colors[2] : colors[colors.length - 1]);
    var c4 = AEMCP_ensureRGBA(colors[colors.length - 1]);

    var gradSolid = pc.layers.addSolid([1, 1, 1], "Face_Gradient_Fill", pcW, pcH, 1, comp.duration);
    var gFx = gradSolid.property("ADBE Effect Parade").addProperty("ADBE 4ColorGradient");
    var topY = cy - mRect.height * 0.48;
    var midY = cy;
    var botY = cy + mRect.height * 0.48;
    if (args.gradientAngle === "diagonal") {
        gFx.property("ADBE 4ColorGradient-0001").setValue([cx - mRect.width * 0.35, topY]);
        gFx.property("ADBE 4ColorGradient-0003").setValue([cx + mRect.width * 0.35, topY]);
        gFx.property("ADBE 4ColorGradient-0005").setValue([cx - mRect.width * 0.35, botY]);
        gFx.property("ADBE 4ColorGradient-0007").setValue([cx + mRect.width * 0.35, botY]);
    } else {
        gFx.property("ADBE 4ColorGradient-0001").setValue([cx - mRect.width * 0.25, topY]);
        gFx.property("ADBE 4ColorGradient-0003").setValue([cx + mRect.width * 0.25, topY + (midY - topY) * 0.4]);
        gFx.property("ADBE 4ColorGradient-0005").setValue([cx - mRect.width * 0.25, botY - (botY - midY) * 0.4]);
        gFx.property("ADBE 4ColorGradient-0007").setValue([cx + mRect.width * 0.25, botY]);
    }
    gFx.property("ADBE 4ColorGradient-0002").setValue(c1);
    gFx.property("ADBE 4ColorGradient-0004").setValue(c2);
    gFx.property("ADBE 4ColorGradient-0006").setValue(c3);
    gFx.property("ADBE 4ColorGradient-0008").setValue(c4);
    gFx.property("ADBE 4ColorGradient-0009").setValue(18);
    gradSolid.setTrackMatte(matteTxt, TrackMatteType.ALPHA);

    // 2b. Add a crisp front contour outline behind the gradient face so bright faces separate cleanly
    if (strokeSize > 0) {
        var frontOutline = matteTxt.duplicate();
        frontOutline.name = "Front_Outline_Stroke";
        frontOutline.enabled = true;
        var foDoc = frontOutline.property("Source Text").value;
        foDoc.fillColor = [strokeColor[0], strokeColor[1], strokeColor[2]];
        foDoc.strokeColor = [strokeColor[0], strokeColor[1], strokeColor[2]];
        foDoc.strokeWidth = Math.max(2, strokeSize * 1.35);
        foDoc.applyStroke = true;
        foDoc.strokeOverFill = false;
        frontOutline.property("Source Text").setValue(foDoc);
        frontOutline.moveAfter(matteTxt);
    }

    // 3. Build stepped 3D extrusion stack behind the face inside the precomp
    var stepIdx;
    for (stepIdx = 1; stepIdx <= extrudeDepth; stepIdx++) {
        var ex = pc.layers.addText(textStr);
        ex.name = "Extrude_" + stepIdx;
        var exDoc = ex.property("Source Text").value;
        exDoc.font = font;
        exDoc.fontSize = fontSize;
        exDoc.tracking = tracking;
        exDoc.fillColor = extrudeColor;
        exDoc.strokeColor = [strokeColor[0], strokeColor[1], strokeColor[2]];
        exDoc.strokeWidth = strokeSize * 0.75;
        exDoc.applyStroke = strokeSize > 0;
        exDoc.justification = probeDoc.justification;
        ex.property("Source Text").setValue(exDoc);
        ex.property("Anchor Point").setValue([mRect.left + mRect.width / 2, mRect.top + mRect.height / 2]);
        ex.property("Position").setValue([cx + stepIdx * extrudeOffset[0], cy + stepIdx * extrudeOffset[1]]);
        ex.moveToEnd();
    }

    // 4. Add precomp into target comp and apply Layer Styles (with effect fallbacks if menu commands are blocked)
    var mainLayer = comp.layers.add(pc);
    mainLayer.name = layerName;
    if (args.position && AEMCP_isArray(args.position)) {
        mainLayer.property("Position").setValue(args.position);
    } else {
        mainLayer.property("Position").setValue([comp.width / 2, comp.height / 2]);
    }
    if (args.rotation !== undefined) {
        mainLayer.property("Rotation").setValue(Number(args.rotation));
    }
    if (args.scale && AEMCP_isArray(args.scale)) {
        mainLayer.property("Scale").setValue(args.scale);
    }

    var compViewer = comp.openInViewer();
    if (compViewer && typeof compViewer.setActive === "function") {
        compViewer.setActive();
    }

    var stylesApplied = [];
    var fallbackEffects = [];
    var ep = mainLayer.property("ADBE Effect Parade");

    try {
        var bev = AEMCP_applyStyleCmd(comp, mainLayer, "Bevel and Emboss", "bevelEmboss/enabled");
        if (bev) {
            var techMap = { "smooth": 1, "chiselhard": 2, "chiselsoft": 3 };
            var techKey = String(args.bevelTechnique || "chiselhard").toLowerCase().replace(/[\s_-]+/g, "");
            bev.property("bevelEmboss/bevelStyle").setValue(2); // Inner Bevel
            bev.property("bevelEmboss/bevelTechnique").setValue(techMap[techKey] || 2);
            bev.property("bevelEmboss/strengthRatio").setValue(args.bevelDepth !== undefined ? Number(args.bevelDepth) : 230);
            bev.property("bevelEmboss/blur").setValue(args.bevelSize !== undefined ? Number(args.bevelSize) : 10);
            bev.property("bevelEmboss/softness").setValue(1);
            bev.property("bevelEmboss/localLightingAngle").setValue(120);
            bev.property("bevelEmboss/localLightingAltitude").setValue(45);
            bev.property("bevelEmboss/highlightOpacity").setValue(92);
            bev.property("bevelEmboss/shadowOpacity").setValue(65);
            stylesApplied.push("Bevel and Emboss");
        }
    } catch (eBev) {
        if (ep && ep.canAddProperty("ADBE Bevel Alpha")) {
            var bFx = ep.addProperty("ADBE Bevel Alpha");
            bFx.property(1).setValue(args.bevelSize !== undefined ? Math.max(2, Number(args.bevelSize) * 0.5) : 4.5);
            bFx.property(2).setValue(-45);
            bFx.property(4).setValue(0.85);
            fallbackEffects.push("ADBE Bevel Alpha");
        }
    }

    if (strokeSize > 0) {
        try {
            var stk = AEMCP_applyStyleCmd(comp, mainLayer, "Stroke", "frameFX/enabled");
            if (stk) {
                stk.property("frameFX/color").setValue(strokeColor);
                stk.property("frameFX/size").setValue(strokeSize);
                stk.property("frameFX/opacity").setValue(100);
                stk.property("frameFX/style").setValue(2); // Outside
                stylesApplied.push("Stroke");
            }
        } catch (eStk) {
            // Front_Outline_Stroke inside the precomp already provides crisp outer contours
        }
    }

    var dsOpacity = (args.dropShadowOpacity !== undefined) ? Number(args.dropShadowOpacity) : 90;
    if (dsOpacity > 0) {
        try {
            var ds = AEMCP_applyStyleCmd(comp, mainLayer, "Drop Shadow", "dropShadow/enabled");
            if (ds) {
                ds.property("dropShadow/color").setValue([0, 0, 0, 1]);
                ds.property("dropShadow/opacity").setValue(dsOpacity);
                ds.property("dropShadow/localLightingAngle").setValue(125);
                ds.property("dropShadow/distance").setValue(args.dropShadowDistance !== undefined ? Number(args.dropShadowDistance) : 18);
                ds.property("dropShadow/chokeMatte").setValue(22);
                ds.property("dropShadow/blur").setValue(args.dropShadowSize !== undefined ? Number(args.dropShadowSize) : 24);
                stylesApplied.push("Drop Shadow");
            }
        } catch (eDs) {
            if (ep && ep.canAddProperty("ADBE Drop Shadow")) {
                var dsFx = ep.addProperty("ADBE Drop Shadow");
                dsFx.property(1).setValue([0, 0, 0, 1]);
                dsFx.property(2).setValue(Math.round(dsOpacity * 2.55));
                dsFx.property(3).setValue(135);
                dsFx.property(4).setValue(args.dropShadowDistance !== undefined ? Number(args.dropShadowDistance) : 18);
                dsFx.property(5).setValue(args.dropShadowSize !== undefined ? Number(args.dropShadowSize) : 24);
                fallbackEffects.push("ADBE Drop Shadow");
            }
        }
    }

    if (args.outerGlowColor) {
        try {
            var og = AEMCP_applyStyleCmd(comp, mainLayer, "Outer Glow", "outerGlow/enabled");
            if (og) {
                og.property("outerGlow/color").setValue(AEMCP_ensureRGBA(args.outerGlowColor));
                og.property("outerGlow/opacity").setValue(args.outerGlowOpacity !== undefined ? Number(args.outerGlowOpacity) : 55);
                og.property("outerGlow/blur").setValue(args.outerGlowSize !== undefined ? Number(args.outerGlowSize) : 28);
                og.property("outerGlow/chokeMatte").setValue(10);
                stylesApplied.push("Outer Glow");
            }
        } catch (eOg) {
            if (ep && ep.canAddProperty("ADBE Glo2")) {
                var glFx = ep.addProperty("ADBE Glo2");
                glFx.property(1).setValue(2);
                glFx.property(2).setValue(70);
                glFx.property(3).setValue(args.outerGlowSize !== undefined ? Number(args.outerGlowSize) : 28);
                glFx.property(4).setValue(args.outerGlowOpacity !== undefined ? Number(args.outerGlowOpacity) / 100 : 0.45);
                fallbackEffects.push("ADBE Glo2");
            }
        }
    }

    return {
        ok: true,
        compId: comp.id,
        precomp: { id: pc.id, name: pc.name, width: pcW, height: pcH },
        layer: { index: mainLayer.index, name: mainLayer.name, extrudeDepth: extrudeDepth },
        layerStylesApplied: stylesApplied,
        fallbackEffectsApplied: fallbackEffects
    };
}

function AEMCP_create_radial_glow(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var rgb = args.color ? AEMCP_normalizeColor(args.color) : [0, 0.75, 1];
    if (rgb.length > 3) { rgb = [rgb[0], rgb[1], rgb[2]]; }
    var name = args.name ? String(args.name) : "Radial_Glow";
    var center = (args.center && AEMCP_isArray(args.center)) ? [Number(args.center[0]), Number(args.center[1])] : [comp.width / 2, comp.height / 2];
    var rx = args.radiusX ? Number(args.radiusX) : 340;
    var ry = args.radiusY ? Number(args.radiusY) : rx;
    var feather = (args.feather !== undefined) ? Number(args.feather) : 220;
    var opacity = (args.opacity !== undefined) ? Number(args.opacity) : 50;

    // Full-comp Solid + feathered elliptical Mask prevents Shape Layer Gaussian Blur rectangular clipping
    var sol = comp.layers.addSolid(rgb, name, comp.width, comp.height, 1, comp.duration);
    sol.property("Opacity").setValue(opacity);
    sol.blendingMode = AEMCP_stringToBlendingMode(args.blendingMode || "SCREEN");

    var m = sol.Masks.addProperty("ADBE Mask Atom");
    var s = new Shape();
    var cx = center[0], cy = center[1];
    s.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
    s.inTangents = [[-rx * 0.55, 0], [0, -ry * 0.55], [rx * 0.55, 0], [0, ry * 0.55]];
    s.outTangents = [[rx * 0.55, 0], [0, ry * 0.55], [-rx * 0.55, 0], [0, -ry * 0.55]];
    s.closed = true;
    m.property("ADBE Mask Shape").setValue(s);
    m.property("ADBE Mask Feather").setValue([feather, feather]);
    if (args.inverted) { m.inverted = true; }

    if (args.belowLayerIndex || args.belowLayerName) {
        var refLayer = AEMCP_resolveLayer(comp, args.belowLayerIndex, args.belowLayerName);
        sol.moveAfter(refLayer);
    }

    return {
        ok: true,
        compId: comp.id,
        layer: { index: sol.index, name: sol.name, center: center, radiusX: rx, radiusY: ry, feather: feather }
    };
}

function AEMCP_import_and_place_footage(args) {
    var f = new File(args.filePath);
    if (!f.exists) {
        throw new Error("File does not exist: " + args.filePath);
    }
    var io = new ImportOptions(f);
    if (args.sequence) {
        io.sequence = true;
    }
    var footage = app.project.importFile(io);

    if (args.folderName) {
        var targetFolder = null;
        var i;
        for (i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof FolderItem && it.name === args.folderName) {
                targetFolder = it;
                break;
            }
        }
        if (!targetFolder) {
            targetFolder = app.project.items.addFolder(args.folderName);
        }
        footage.parentFolder = targetFolder;
    }

    var placedLayer = null;
    if (args.addToComp !== false) {
        var comp = AEMCP_resolveComp(args.compId);
        placedLayer = comp.layers.add(footage);
        if (args.startTime !== undefined) { placedLayer.startTime = Number(args.startTime); }
        if (args.inPoint !== undefined) { placedLayer.inPoint = Number(args.inPoint); }
        if (args.outPoint !== undefined) { placedLayer.outPoint = Number(args.outPoint); }
    }

    return {
        ok: true,
        footage: {
            id: footage.id,
            name: footage.name,
            width: footage.width,
            height: footage.height,
            duration: footage.duration
        },
        layer: placedLayer ? {
            index: placedLayer.index,
            name: placedLayer.name
        } : null
    };
}

function AEMCP_modify_layer_state(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layer = AEMCP_resolveLayer(comp, args.layerIndex, args.layerName);

    if (args.name !== undefined) { layer.name = String(args.name); }
    if (args.threeDLayer !== undefined) { layer.threeDLayer = Boolean(args.threeDLayer); }
    if (args.motionBlur !== undefined) { layer.motionBlur = Boolean(args.motionBlur); }
    if (args.shy !== undefined) { layer.shy = Boolean(args.shy); }
    if (args.solo !== undefined) { layer.solo = Boolean(args.solo); }
    if (args.enabled !== undefined) { layer.enabled = Boolean(args.enabled); }
    if (args.locked !== undefined) { layer.locked = Boolean(args.locked); }
    if (args.label !== undefined) { layer.label = Number(args.label); }
    if (args.startTime !== undefined) { layer.startTime = Number(args.startTime); }
    if (args.inPoint !== undefined) { layer.inPoint = Number(args.inPoint); }
    if (args.outPoint !== undefined) { layer.outPoint = Number(args.outPoint); }

    if (args.parentIndex !== undefined) {
        if (args.parentIndex === null || Number(args.parentIndex) === 0) {
            layer.parent = null;
        } else {
            layer.parent = AEMCP_resolveLayer(comp, args.parentIndex, null);
        }
    }

    if (args.blendingMode !== undefined) {
        layer.blendingMode = AEMCP_stringToBlendingMode(args.blendingMode);
    }

    if (args.trackMatteType !== undefined) {
        var tmType = AEMCP_stringToTrackMatte(args.trackMatteType);
        if (args.trackMatteLayerIndex !== undefined && args.trackMatteLayerIndex !== null && typeof layer.setTrackMatte === "function") {
            var matteLayer = AEMCP_resolveLayer(comp, args.trackMatteLayerIndex, null);
            layer.setTrackMatte(matteLayer, tmType);
        } else {
            layer.trackMatteType = tmType;
        }
    }

    if (args.timeRemapEnabled !== undefined && layer.canSetTimeRemapEnabled) {
        layer.timeRemapEnabled = Boolean(args.timeRemapEnabled);
    }

    return {
        ok: true,
        layer: {
            index: layer.index,
            name: layer.name,
            threeDLayer: Boolean(layer.threeDLayer),
            enabled: Boolean(layer.enabled),
            locked: Boolean(layer.locked),
            parentIndex: layer.parent ? layer.parent.index : null,
            inPoint: layer.inPoint,
            outPoint: layer.outPoint
        }
    };
}

function AEMCP_buildEaseArray(prop, easeSpec) {
    var count = 1;
    var val = prop.value;
    if (AEMCP_isArray(val)) {
        if (prop.propertyValueType === PropertyValueType.TwoD ||
            prop.propertyValueType === PropertyValueType.TwoD_SPATIAL ||
            prop.propertyValueType === PropertyValueType.ThreeD ||
            prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL) {
            // Spatial properties (Position, Anchor Point) take a 1-element KeyframeEase array
            if (prop.propertyValueType === PropertyValueType.TwoD_SPATIAL ||
                prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL) {
                count = 1;
            } else {
                count = val.length;
            }
        }
    }

    var speed = 0;
    var influence = 33.33;
    if (easeSpec) {
        if (AEMCP_isArray(easeSpec)) {
            speed = Number(easeSpec[0] || 0);
            influence = Number(easeSpec[1] !== undefined ? easeSpec[1] : 33.33);
        } else if (typeof easeSpec === "object") {
            speed = Number(easeSpec.speed || 0);
            influence = Number(easeSpec.influence !== undefined ? easeSpec.influence : 33.33);
        }
    }
    if (influence < 0.1) { influence = 0.1; }
    if (influence > 100) { influence = 100; }

    var arr = [];
    var i;
    for (i = 0; i < count; i++) {
        arr.push(new KeyframeEase(speed, influence));
    }
    return arr;
}

function AEMCP_set_property_or_keyframes(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layer = AEMCP_resolveLayer(comp, args.layerIndex, args.layerName);
    var prop = AEMCP_resolveProperty(layer, args.propertyPath);

    if (args.clearExistingKeyframes) {
        while (prop.numKeys > 0) {
            prop.removeKey(1);
        }
    }

    if (args.keyframes && AEMCP_isArray(args.keyframes)) {
        var i;
        for (i = 0; i < args.keyframes.length; i++) {
            var kf = args.keyframes[i];
            var t = Number(kf.time);
            var keyIdx = prop.addKey(t);
            prop.setValueAtKey(keyIdx, kf.value);

            var inInterp = kf.interpolationType ? AEMCP_stringToInterp(kf.interpolationType) : KeyframeInterpolationType.BEZIER;
            var outInterp = inInterp;

            if (kf.easeIn || kf.easeOut || kf.interpolationType === "BEZIER" || kf.interpolationType === "bezier") {
                var easeInArr = AEMCP_buildEaseArray(prop, kf.easeIn);
                var easeOutArr = AEMCP_buildEaseArray(prop, kf.easeOut);
                prop.setTemporalEaseAtKey(keyIdx, easeInArr, easeOutArr);
            }
            prop.setInterpolationTypeAtKey(keyIdx, inInterp, outInterp);
        }
    } else if (args.value !== undefined) {
        prop.setValue(args.value);
    } else {
        throw new Error("Provide either 'value' or 'keyframes' array.");
    }

    return {
        ok: true,
        layerIndex: layer.index,
        propertyName: prop.name,
        matchName: prop.matchName,
        numKeys: prop.numKeys,
        value: AEMCP_safeValue(prop.value)
    };
}

function AEMCP_set_expression(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layer = AEMCP_resolveLayer(comp, args.layerIndex, args.layerName);
    var prop = AEMCP_resolveProperty(layer, args.propertyPath);

    if (!prop.canSetExpression) {
        throw new Error("Property '" + prop.name + "' does not support expressions.");
    }

    prop.expression = args.expression !== undefined ? String(args.expression) : "";
    if (args.enabled !== undefined) {
        prop.expressionEnabled = Boolean(args.enabled);
    }

    var exprErr = prop.expressionError || "";
    return {
        ok: exprErr === "",
        layerIndex: layer.index,
        propertyName: prop.name,
        expressionEnabled: Boolean(prop.expressionEnabled),
        expressionError: exprErr,
        error: exprErr !== "" ? ("Expression error: " + exprErr) : null
    };
}

function AEMCP_apply_and_configure_effect(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layer = AEMCP_resolveLayer(comp, args.layerIndex, args.layerName);
    var fxParade = layer.property("ADBE Effect Parade");
    if (!fxParade) {
        throw new Error("Layer '" + layer.name + "' does not support effects.");
    }
    if (!fxParade.canAddProperty(args.effect)) {
        throw new Error("Cannot add effect '" + args.effect + "' to layer '" + layer.name + "'. Use list_available_effects to verify the matchName.");
    }

    var fx = fxParade.addProperty(args.effect);
    if (args.enabled !== undefined) {
        fx.enabled = Boolean(args.enabled);
    }

    var setParams = [];
    if (args.params && typeof args.params === "object") {
        var k;
        for (k in args.params) {
            if (args.params.hasOwnProperty(k)) {
                var p = AEMCP_resolveProperty(fx, k);
                var fxVal = args.params[k];
                if (p.propertyValueType === PropertyValueType.COLOR && (AEMCP_isArray(fxVal) || typeof fxVal === "string")) {
                    fxVal = AEMCP_ensureRGBA(fxVal);
                }
                p.setValue(fxVal);
                setParams.push({ name: p.name, value: AEMCP_safeValue(p.value) });
            }
        }
    }

    return {
        ok: true,
        layerIndex: layer.index,
        effect: {
            index: fx.propertyIndex,
            name: fx.name,
            matchName: fx.matchName,
            enabled: Boolean(fx.enabled),
            configuredParams: setParams
        }
    };
}

function AEMCP_apply_layer_style(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layer = AEMCP_resolveLayer(comp, args.layerIndex, args.layerName);
    var ls = layer.property("ADBE Layer Styles");
    if (!ls) {
        throw new Error("Layer '" + layer.name + "' does not support Layer Styles.");
    }

    var rawStyle = String(args.style || "");
    var key = rawStyle.toLowerCase().replace(/[\s_-]+/g, "");
    var styleMap = {
        "dropshadow": { menu: "Drop Shadow", match: "dropShadow/enabled" },
        "innershadow": { menu: "Inner Shadow", match: "innerShadow/enabled" },
        "outerglow": { menu: "Outer Glow", match: "outerGlow/enabled" },
        "innerglow": { menu: "Inner Glow", match: "innerGlow/enabled" },
        "bevelandemboss": { menu: "Bevel and Emboss", match: "bevelEmboss/enabled" },
        "bevelemboss": { menu: "Bevel and Emboss", match: "bevelEmboss/enabled" },
        "bevel": { menu: "Bevel and Emboss", match: "bevelEmboss/enabled" },
        "satin": { menu: "Satin", match: "chromeFX/enabled" },
        "coloroverlay": { menu: "Color Overlay", match: "solidFill/enabled" },
        "gradientoverlay": { menu: "Gradient Overlay", match: "gradientFill/enabled" },
        "stroke": { menu: "Stroke", match: "frameFX/enabled" }
    };

    var spec = styleMap[key];
    if (!spec) {
        throw new Error("Unknown Layer Style '" + rawStyle + "'. Supported: Drop Shadow, Inner Shadow, Outer Glow, Inner Glow, Bevel and Emboss, Satin, Color Overlay, Gradient Overlay, Stroke.");
    }

    var styleGroup = AEMCP_applyStyleCmd(comp, layer, spec.menu, spec.match);
    if (!styleGroup) {
        throw new Error("Layer Style group '" + spec.match + "' not found on '" + layer.name + "'.");
    }

    if (args.enabled !== undefined && styleGroup.canSetEnabled) {
        styleGroup.enabled = Boolean(args.enabled);
    }

    var enumMap = {
        "outside": 2, "center": 1, "inside": 3,
        "outerbevel": 1, "innerbevel": 2, "emboss": 3, "pillowemboss": 4, "strokeemboss": 5,
        "smooth": 1, "chiselhard": 2, "chiselsoft": 3,
        "softer": 1, "precise": 2,
        "normal": 1, "multiply": 5, "screen": 11,
        "up": 1, "down": 2
    };

    var setParams = [];
    if (args.params && typeof args.params === "object") {
        var k;
        for (k in args.params) {
            if (args.params.hasOwnProperty(k)) {
                var p = AEMCP_resolveProperty(styleGroup, k);
                var val = args.params[k];
                if (p.propertyValueType === PropertyValueType.COLOR && (AEMCP_isArray(val) || typeof val === "string")) {
                    val = AEMCP_ensureRGBA(val);
                } else if (typeof val === "string") {
                    var eKey = val.toLowerCase().replace(/[\s_-]+/g, "");
                    if (enumMap[eKey] !== undefined) {
                        val = enumMap[eKey];
                    }
                }
                p.setValue(val);
                setParams.push({ name: p.name, matchName: p.matchName, value: AEMCP_safeValue(p.value) });
            }
        }
    }

    return {
        ok: true,
        layerIndex: layer.index,
        layerName: layer.name,
        layerStyle: {
            name: styleGroup.name,
            matchName: styleGroup.matchName,
            enabled: Boolean(styleGroup.enabled),
            configuredParams: setParams
        }
    };
}

function AEMCP_clean_cutout_edges(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var layer = AEMCP_resolveLayer(comp, args.layerIndex, args.layerName);
    var ep = layer.property("ADBE Effect Parade");
    if (!ep) {
        throw new Error("Layer '" + layer.name + "' does not support effects.");
    }

    var applied = [];
    var bgColor = args.bgColor ? AEMCP_ensureRGBA(args.bgColor) : [0.031, 0.043, 0.078, 1];
    var rcm = ep.addProperty("ADBE Remove Color Matting");
    rcm.property("ADBE Remove Color Matting-0001").setValue(bgColor);
    if (args.clipping !== undefined) {
        rcm.property("ADBE Remove Color Matting-0002").setValue(Number(args.clipping));
    }
    applied.push({ effect: "Remove Color Matting", bgColor: bgColor });

    var chokePx = (args.chokeMatte !== undefined) ? Number(args.chokeMatte) : 0.75;
    if (chokePx !== 0) {
        var sc = ep.addProperty("ADBE Simple Choker");
        sc.property("ADBE Simple Choker-0002").setValue(chokePx);
        applied.push({ effect: "Simple Choker", chokeMatte: chokePx });
    }

    if (args.dropShadow) {
        var ds = ep.addProperty("ADBE Drop Shadow");
        ds.property("Opacity").setValue(args.dropShadowOpacity !== undefined ? Number(args.dropShadowOpacity) : 185);
        ds.property("Direction").setValue(130);
        ds.property("Distance").setValue(args.dropShadowDistance !== undefined ? Number(args.dropShadowDistance) : 20);
        ds.property("Softness").setValue(args.dropShadowSoftness !== undefined ? Number(args.dropShadowSoftness) : 34);
        applied.push({ effect: "Drop Shadow" });
    }

    if (args.rimLightColor) {
        var rimColor = AEMCP_ensureRGBA(args.rimLightColor);
        var rim = AEMCP_applyStyleCmd(comp, layer, "Inner Shadow", "innerShadow/enabled");
        if (rim) {
            rim.property("innerShadow/mode2").setValue(11); // Screen
            rim.property("innerShadow/color").setValue(rimColor);
            rim.property("innerShadow/opacity").setValue(args.rimLightOpacity !== undefined ? Number(args.rimLightOpacity) : 72);
            rim.property("innerShadow/localLightingAngle").setValue(args.rimLightAngle !== undefined ? Number(args.rimLightAngle) : 150);
            rim.property("innerShadow/distance").setValue(args.rimLightDistance !== undefined ? Number(args.rimLightDistance) : 10);
            rim.property("innerShadow/chokeMatte").setValue(args.rimLightChoke !== undefined ? Number(args.rimLightChoke) : 15);
            rim.property("innerShadow/blur").setValue(args.rimLightSize !== undefined ? Number(args.rimLightSize) : 22);
            applied.push({ style: "Inner Shadow (Rim Light)", color: rimColor });
        }
    }

    return {
        ok: true,
        layerIndex: layer.index,
        layerName: layer.name,
        applied: applied
    };
}

function AEMCP_list_available_effects(args) {
    var keyword = args && args.keyword ? String(args.keyword).toLowerCase() : "";
    var category = args && args.category ? String(args.category).toLowerCase() : "";
    var limit = args && args.limit ? Number(args.limit) : 100;

    var all = app.effects;
    var results = [];
    var i;
    for (i = 0; i < all.length; i++) {
        var fx = all[i];
        var dn = String(fx.displayName || "");
        var mn = String(fx.matchName || "");
        var cat = String(fx.category || "");
        if (keyword && dn.toLowerCase().indexOf(keyword) === -1 && mn.toLowerCase().indexOf(keyword) === -1) {
            continue;
        }
        if (category && cat.toLowerCase().indexOf(category) === -1) {
            continue;
        }
        results.push({
            displayName: dn,
            matchName: mn,
            category: cat
        });
        if (results.length >= limit) {
            break;
        }
    }

    return {
        ok: true,
        totalAvailable: all.length,
        returned: results.length,
        effects: results
    };
}

function AEMCP_capture_comp_frame(args) {
    var comp = AEMCP_resolveComp(args ? args.compId : null);
    var t = (args && args.timeInSeconds !== undefined && args.timeInSeconds !== null)
        ? Number(args.timeInSeconds)
        : comp.time;

    var outPath;
    if (args && args.outputPath) {
        outPath = String(args.outputPath);
    } else {
        // Use /private/tmp (never /tmp symlink or macOS-restricted TemporaryItems) so Folder.create() & Node readFile both succeed
        var outDir = new Folder("/private/tmp/ae-mcp-frames");
        if (!outDir.exists && !outDir.create()) {
            throw new Error("Failed to create temp frame directory: " + outDir.fsName);
        }
        outPath = outDir.fsName + "/frame_" + comp.id + "_" + (new Date().getTime()) + ".png";
    }

    var outFile = new File(outPath);
    if (outFile.parent && !outFile.parent.exists && !outFile.parent.create()) {
        throw new Error("Output parent directory does not exist and could not be created: " + outFile.parent.fsName);
    }
    if (outFile.exists) {
        outFile.remove();
    }

    comp.saveFrameToPng(t, outFile);

    // saveFrameToPng flushes asynchronously on AE's main UI/render thread after ExtendScript returns.
    // Do NOT block ExtendScript with $.sleep(); the Node MCP server polls the file to completion.
    return {
        ok: true,
        queued: true,
        compId: comp.id,
        compName: comp.name,
        width: comp.width,
        height: comp.height,
        timeInSeconds: t,
        filePath: outFile.fsName
    };
}

function AEMCP_queue_render(args) {
    var comp = AEMCP_resolveComp(args.compId);
    var rqItem = app.project.renderQueue.items.add(comp);

    if (args.renderSettingsTemplate) {
        rqItem.applyTemplate(String(args.renderSettingsTemplate));
    }

    var om = rqItem.outputModule(1);
    if (args.outputModuleTemplate) {
        om.applyTemplate(String(args.outputModuleTemplate));
    }
    if (args.outputPath) {
        om.file = new File(String(args.outputPath));
    }

    if (args.startRender) {
        app.project.renderQueue.render();
    }

    return {
        ok: true,
        compId: comp.id,
        renderQueueIndex: rqItem.index,
        outputPath: om.file ? om.file.fsName : null,
        started: Boolean(args.startRender)
    };
}

// ============================================================================
// Main Dispatcher
// ============================================================================

function AEMCP_dispatch(payloadJson) {
    var payload;
    try {
        payload = JSON.parse(payloadJson);
    } catch (parseErr) {
        return JSON.stringify({
            ok: false,
            error: "Failed to parse payload JSON: " + parseErr.toString()
        });
    }

    var fnName = payload.fn || "";
    var args = payload.args || {};

    // Read-only operations do not need an Undo Group
    var readOnly = {
        "get_project_overview": true,
        "get_comp_hierarchy": true,
        "get_layer_properties": true,
        "list_available_effects": true,
        "capture_comp_frame": true
    };

    if (payload.rawScript !== undefined) {
        var label = payload.undoLabel || "execute_custom_extendscript";
        app.beginUndoGroup("MCP: " + label);
        try {
            var fn = new Function(String(payload.rawScript));
            var rawRes = fn();
            return JSON.stringify({
                ok: true,
                result: rawRes === undefined ? null : rawRes
            });
        } catch (rawErr) {
            return JSON.stringify({
                ok: false,
                error: rawErr.toString(),
                line: rawErr.line !== undefined ? rawErr.line : null
            });
        } finally {
            app.endUndoGroup();
        }
    }

    var handlers = {
        "get_project_overview": AEMCP_get_project_overview,
        "get_comp_hierarchy": AEMCP_get_comp_hierarchy,
        "get_layer_properties": AEMCP_get_layer_properties,
        "manage_composition": AEMCP_manage_composition,
        "create_layer": AEMCP_create_layer,
        "create_3d_text": AEMCP_create_3d_text,
        "create_radial_glow": AEMCP_create_radial_glow,
        "import_and_place_footage": AEMCP_import_and_place_footage,
        "modify_layer_state": AEMCP_modify_layer_state,
        "set_property_or_keyframes": AEMCP_set_property_or_keyframes,
        "set_expression": AEMCP_set_expression,
        "apply_and_configure_effect": AEMCP_apply_and_configure_effect,
        "apply_layer_style": AEMCP_apply_layer_style,
        "clean_cutout_edges": AEMCP_clean_cutout_edges,
        "list_available_effects": AEMCP_list_available_effects,
        "capture_comp_frame": AEMCP_capture_comp_frame,
        "queue_render": AEMCP_queue_render
    };

    var handler = handlers[fnName];
    if (!handler) {
        return JSON.stringify({
            ok: false,
            error: "Unknown ExtendScript function: " + fnName
        });
    }

    if (readOnly[fnName]) {
        try {
            return JSON.stringify(handler(args));
        } catch (rErr) {
            return JSON.stringify({
                ok: false,
                error: rErr.toString(),
                line: rErr.line !== undefined ? rErr.line : null
            });
        }
    }

    app.beginUndoGroup("MCP: " + fnName);
    try {
        return JSON.stringify(handler(args));
    } catch (mErr) {
        return JSON.stringify({
            ok: false,
            error: mErr.toString(),
            line: mErr.line !== undefined ? mErr.line : null
        });
    } finally {
        app.endUndoGroup();
    }
}
