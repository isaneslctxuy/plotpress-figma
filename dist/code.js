// PlotPress Studio for Figma / FigJam / Figma Slides — Main Sandbox Controller
// Inserts 100% editable native Figma Vector + Text nodes, supports 1-click Re-Sync on
// previously generated charts, and syncs publication color themes to Figma Local Paint Styles.

figma.showUI(__html__, { width: 920, height: 660, themeColors: false });

const PLUGIN_DATA_KEY = 'plotpress_spec_v1';
const LICENSE_STORAGE_KEY = 'plotpress_pro_license_v1';

async function initPlugin() {
  const savedKey = await figma.clientStorage.getAsync(LICENSE_STORAGE_KEY);
  const selectedSpec = readSelectedChartSpec();
  figma.ui.postMessage({
    type: 'INIT_STATE',
    isPro: Boolean(savedKey),
    licenseKey: savedKey || '',
    selectedSpec
  });
}

function readSelectedChartSpec() {
  const sel = figma.currentPage.selection;
  if (!sel || sel.length !== 1) return null;
  const node = sel[0];
  const raw = node.getPluginData(PLUGIN_DATA_KEY);
  if (!raw) return null;
  try {
    return { nodeId: node.id, nodeName: node.name, spec: JSON.parse(raw) };
  } catch (e) {
    return null;
  }
}

figma.on('selectionchange', () => {
  figma.ui.postMessage({
    type: 'SELECTION_SPEC',
    selectedSpec: readSelectedChartSpec()
  });
});

function hexToRgb(hex) {
  const clean = String(hex || '#1A1C1A').replace('#', '').trim();
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255
  };
}

async function syncThemePaintStyles(themeName, swatches) {
  const existing = await figma.getLocalPaintStylesAsync();
  let created = 0;
  let updated = 0;

  for (const item of swatches) {
    const fullName = `PlotPress/${themeName}/${item.name}`;
    let style = existing.find((s) => s.name === fullName);
    if (!style) {
      style = figma.createPaintStyle();
      style.name = fullName;
      created++;
    } else {
      updated++;
    }
    style.paints = [{ type: 'SOLID', color: hexToRgb(item.hex) }];
  }
  return { created, updated };
}

figma.ui.onmessage = async (msg) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'SAVE_LICENSE') {
    await figma.clientStorage.setAsync(LICENSE_STORAGE_KEY, msg.key || '');
    figma.notify('PlotPress Pro activated across Figma!');
    return;
  }

  if (msg.type === 'SYNC_STYLES') {
    try {
      const res = await syncThemePaintStyles(msg.themeName, msg.swatches || []);
      figma.notify(`Synced ${res.created + res.updated} PlotPress color styles (${res.created} new, ${res.updated} updated).`);
    } catch (err) {
      figma.notify('Could not sync local styles in this editor: ' + String(err.message || err), { error: true });
    }
    return;
  }

  if (msg.type === 'INSERT_CHART' || msg.type === 'UPDATE_CHART') {
    try {
      const svgNode = figma.createNodeFromSvg(msg.svg);
      svgNode.name = 'PlotPress · ' + (msg.title || 'Editorial Chart');
      svgNode.setPluginData(PLUGIN_DATA_KEY, JSON.stringify(msg.spec || {}));

      let replaced = false;
      if (msg.type === 'UPDATE_CHART' && msg.targetNodeId) {
        const oldNode = await figma.getNodeByIdAsync(msg.targetNodeId);
        if (oldNode && oldNode.parent && 'appendChild' in oldNode.parent) {
          const parent = oldNode.parent;
          const oldIndex = parent.children.indexOf(oldNode);
          const oldX = 'x' in oldNode ? oldNode.x : 0;
          const oldY = 'y' in oldNode ? oldNode.y : 0;
          if (oldIndex >= 0) parent.insertChild(oldIndex, svgNode);
          else parent.appendChild(svgNode);
          svgNode.x = oldX;
          svgNode.y = oldY;
          oldNode.remove();
          replaced = true;
        }
      }

      if (!replaced) {
        figma.currentPage.appendChild(svgNode);
        const center = figma.viewport.center;
        svgNode.x = Math.round(center.x - svgNode.width / 2);
        svgNode.y = Math.round(center.y - svgNode.height / 2);
      }

      figma.currentPage.selection = [svgNode];
      figma.viewport.scrollAndZoomIntoView([svgNode]);
      figma.notify(replaced ? 'Updated PlotPress chart in place!' : 'Inserted editable PlotPress vector chart!');
      figma.ui.postMessage({
        type: 'SELECTION_SPEC',
        selectedSpec: readSelectedChartSpec()
      });
    } catch (err) {
      figma.notify('Render error: ' + String(err.message || err), { error: true });
    }
  }
};

initPlugin();
