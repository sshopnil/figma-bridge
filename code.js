// Figma Live Bridge - Main Plugin Sandbox

figma.showUI(__html__, { width: 340, height: 260, themeColors: true });

// Built-in Helper Utilities exposed to executing scripts
const utils = {
  // Convert HEX #RRGGBB to Figma RGB (0..1)
  hexToRgb(hex) {
    hex = hex.replace(/^#/, '');
    if (hex.length === 3) {
      hex = hex.split('').map(c => c + c).join('');
    }
    const num = parseInt(hex, 16);
    return {
      r: ((num >> 16) & 255) / 255,
      g: ((num >> 8) & 255) / 255,
      b: (num & 255) / 255
    };
  },

  // Create a Figma Solid Paint fill from HEX
  hexFill(hex, opacity = 1) {
    return [{
      type: 'SOLID',
      color: utils.hexToRgb(hex),
      opacity: opacity
    }];
  },

  // Helper to safely load fonts and create text
  async createText(options = {}) {
    const {
      text = '',
      fontSize = 14,
      fontWeight = 'Regular', // 'Regular' | 'Medium' | 'Semi Bold' | 'Bold'
      fontFamily = 'Inter',
      color = '#000000',
      x = 0,
      y = 0,
      parent = figma.currentPage
    } = options;

    const fontName = { family: fontFamily, style: fontWeight };
    try {
      await figma.loadFontAsync(fontName);
    } catch (e) {
      // Fallback font if requested not found
      await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
    }

    const textNode = figma.createText();
    textNode.fontName = fontName;
    textNode.characters = String(text);
    textNode.fontSize = fontSize;
    if (color) {
      textNode.fills = utils.hexFill(color);
    }
    textNode.x = x;
    textNode.y = y;

    if (parent && parent !== figma.currentPage) {
      parent.appendChild(textNode);
    }
    return textNode;
  },

  // Helper to create auto-layout frames
  createFrame(options = {}) {
    const {
      name = 'Frame',
      width,
      height,
      layoutMode = 'NONE', // 'NONE' | 'HORIZONTAL' | 'VERTICAL'
      primaryAxisAlignItems = 'MIN', // 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN'
      counterAxisAlignItems = 'MIN', // 'MIN' | 'CENTER' | 'MAX'
      primaryAxisSizingMode = 'AUTO', // 'FIXED' | 'AUTO'
      counterAxisSizingMode = 'AUTO', // 'FIXED' | 'AUTO'
      paddingTop = 0,
      paddingBottom = 0,
      paddingLeft = 0,
      paddingRight = 0,
      padding,
      itemSpacing = 0,
      fills = '#ffffff',
      cornerRadius = 0,
      strokes,
      strokeWeight = 1,
      x = 0,
      y = 0,
      parent = figma.currentPage
    } = options;

    const frame = figma.createFrame();
    frame.name = name;
    frame.x = x;
    frame.y = y;

    if (width || height) {
      frame.resize(width || frame.width, height || frame.height);
    }

    if (layoutMode !== 'NONE') {
      frame.layoutMode = layoutMode;
      frame.primaryAxisAlignItems = primaryAxisAlignItems;
      frame.counterAxisAlignItems = counterAxisAlignItems;
      frame.primaryAxisSizingMode = primaryAxisSizingMode;
      frame.counterAxisSizingMode = counterAxisSizingMode;
      frame.itemSpacing = itemSpacing;

      if (padding !== undefined) {
        frame.paddingTop = padding;
        frame.paddingBottom = padding;
        frame.paddingLeft = padding;
        frame.paddingRight = padding;
      } else {
        frame.paddingTop = paddingTop;
        frame.paddingBottom = paddingBottom;
        frame.paddingLeft = paddingLeft;
        frame.paddingRight = paddingRight;
      }
    }

    if (fills) {
      frame.fills = typeof fills === 'string' ? utils.hexFill(fills) : fills;
    } else {
      frame.fills = [];
    }

    if (cornerRadius) {
      frame.cornerRadius = cornerRadius;
    }

    if (strokes) {
      frame.strokes = typeof strokes === 'string' ? utils.hexFill(strokes) : strokes;
      frame.strokeWeight = strokeWeight;
    }

    if (parent && parent !== figma.currentPage) {
      parent.appendChild(frame);
    }

    return frame;
  },

  // Helper to create a rectangle
  createRectangle(options = {}) {
    const {
      name = 'Rectangle',
      width = 100,
      height = 100,
      fills = '#000000',
      cornerRadius = 0,
      x = 0,
      y = 0,
      parent = figma.currentPage
    } = options;

    const rect = figma.createRectangle();
    rect.name = name;
    rect.resize(width, height);
    rect.x = x;
    rect.y = y;
    if (fills) {
      rect.fills = typeof fills === 'string' ? utils.hexFill(fills) : fills;
    }
    if (cornerRadius) {
      rect.cornerRadius = cornerRadius;
    }
    if (parent && parent !== figma.currentPage) {
      parent.appendChild(rect);
    }
    return rect;
  }
};

figma.ui.onmessage = async (msg) => {
  if (msg.type === 'EXECUTE_SCRIPT') {
    const { id, script } = msg;
    try {
      // Async evaluation wrapper with access to figma and utils
      const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
      const fn = new AsyncFunction('figma', 'utils', script);
      const result = await fn(figma, utils);

      figma.ui.postMessage({
        id: id,
        type: 'EXECUTION_RESULT',
        status: 'success',
        message: 'Script executed successfully',
        result: result !== undefined ? JSON.stringify(result) : 'OK'
      });
    } catch (err) {
      console.error('Figma Execution Error:', err);
      figma.ui.postMessage({
        id: id,
        type: 'EXECUTION_RESULT',
        status: 'error',
        error: err.message || String(err),
        stack: err.stack
      });
    }
  }
};
