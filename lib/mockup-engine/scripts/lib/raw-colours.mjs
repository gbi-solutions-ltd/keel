/**
 * raw-colours.mjs: the colours a stylesheet writes itself instead of taking from a token, for the
 * inventory's raw-value rule. check-frontend.mjs asks the same of the converted app; it is copied
 * into apps on its own and imports nothing, so its list of names is a copy, held equal to this one by
 * test/raw-colours.test.mjs.
 */

// The CSS named colours (CSS Color 4), lowercase. Not transparent, currentcolor or the global keywords.
export const NAMED_COLOURS = new Set('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(' '));
// A colour property at the start of a declaration, so a selector such as .text-red is not read as one
const COLOUR_DECL = /(?:^|[;{\s])(color|background|background-color|border(?:-[a-z-]+)?|outline(?:-[a-z-]+)?|fill|stroke|box-shadow|text-decoration-color)\s*:\s*([^;{}]*)/gi;
const COLOUR_CALL = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi;
const blank = (text) => text.replace(/[^\n]/g, ' ');

/** The end of the call whose opening bracket is at `open`: the index after its closing one. */
function callEnd(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '(') depth++;
    else if (css[i] === ')' && --depth === 0) return i + 1;
  }
  return css.length;
}

/** css with every call `name` matches blanked, nested ones included, for which `drop` holds. */
function without(css, name, drop = () => true) {
  let out = css;
  for (const m of css.matchAll(name)) {
    const end = callEnd(css, m.index + m[0].length - 1);
    if (drop(css.slice(m.index, end))) out = out.slice(0, m.index) + blank(css.slice(m.index, end)) + out.slice(end);
  }
  return out;
}

/**
 * The lines of css, counted from 1, that hold a colour of their own: a hex, a colour function or a
 * name given to a colour property. Comments, strings, url() and var() are not read, nor is a colour
 * function that takes a var(), which makes its colour from a token.
 */
export function rawColourLines(css) {
  let code = css.replace(/\/\*[\s\S]*?\*\/|(["'])(?:\\.|(?!\1)[^\\\n])*\1/g, blank);
  code = without(code, /(?<![\w-])url\(/gi);
  code = without(code, COLOUR_CALL, (call) => /var\(\s*--/.test(call));
  code = without(code, /(?<![\w-])var\(/gi);
  return code.split('\n').flatMap((line, i) => {
    const named = [...line.matchAll(COLOUR_DECL)].some((m) => m[2].split(/[\s,()/]+/).some((w) => NAMED_COLOURS.has(w.toLowerCase())));
    return named || /#[0-9a-fA-F]{3,8}\b/.test(line) || line.search(COLOUR_CALL) >= 0 ? [i + 1] : [];
  });
}
