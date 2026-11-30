// The checks in contract/contract.mjs themselves: each one finds what it is there to find, so a passing contract test means
// something. No browser: messages, pictures, policies, retired names and theme looks made up for the purpose.
import { loadSpec, studio, messageProblems, svgProblems, cspProblems, retiredProblems, sameLooks, menuProblems, same } from '../contract/contract.mjs';
import { failures } from '../contract/contract.mjs';

const s = loadSpec(), d = studio(s, 'diagram'), m = studio(s, 'mindmap');
same('the spec has three studios, ten app themes and seven document themes', [s.studios.length, s.appThemes.length, s.docThemes.length], [3, 10, 7]);
same('a field the spec does not list is reported (mode, the old name of theme)', messageProblems(s, d, { type: 'diagram:init', xml: '', title: 't', mode: 'x' }, 'host'), ['diagram:init: unexpected field mode']);
same('a field listed for one studio is allowed there', messageProblems(s, d, { type: 'diagram:init', xml: '', title: 't', notice: 'n' }, 'host'), []);
same('and not for another', messageProblems(s, m, { type: 'mindmap:init', map: '', title: 't', notice: 'n' }, 'host'), ['mindmap:init: unexpected field notice']);
same('a wrong type and a missing field are reported', messageProblems(s, m, { type: 'mindmap:save', map: '', svg: '', width: '1', height: 1 }, 'studio'), ['mindmap:save: width is string, not number', 'mindmap:save: missing title']);
same('the error form of rendered is allowed', messageProblems(s, m, { type: 'mindmap:rendered', id: 'x', error: 'bad' }, 'studio'), []);
same('a message from the wrong side is reported', messageProblems(s, m, { type: 'mindmap:dirty', dirty: true }, 'host'), ['mindmap:dirty is not a message the host sends']);
same('a picture with a script, an event attribute and a network image is reported', svgProblems('<svg onload="x()"><script/><image href="https://x/y.png"/></svg>'), ['no <title>', 'has a <script>', 'has an on... event attribute', 'loads something from the network']);
same('a weak policy is reported', cspProblems(s, '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src https://cdn.example.com">', 'a.html'), ["default-src is 'self', not 'none'", "base-uri is missing, not 'none'", "form-action is missing, not 'none'", 'script-src allows https://cdn.example.com from the network']);
same('a missing policy is reported', cspProblems(s, '<p>', 'a.html'), ['no Content-Security-Policy meta']);
same('the one network host listed is allowed for its app only', [cspProblems(s, '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; base-uri \'none\'; form-action \'none\'; connect-src https://api.anthropic.com">', 'my-data-model-studio.html').length, cspProblems(s, '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; base-uri \'none\'; form-action \'none\'; connect-src https://api.anthropic.com">', 'my-mind-map-studio.html').length], [0, 1]);
same('a retired name is reported', retiredProblems(s, [{ name: 'f', text: 'a\n:root[data-ui-theme="x"]{}' }]), ['f:2 uses data-ui-theme (now data-app-theme)']);
same('unless it is where old work is moved across', retiredProblems(s, [{ name: 'f', text: '// kept under data-ui-theme before the rename\nconst A = 1;\nif (x) y("data-ui-theme");' }]), []);
same('two themes that look the same are reported; Follow system may match a Studio theme', sameLooks({ system: 'a', 'studio-light': 'a', 'studio-dark': 'b', classic: 'b' }), ['studio-dark looks the same as classic']);
// View, Snap to grid (studios that place things freely): after App theme, before the panels
const V = l => l.map(t => (t === '-' ? '-' : { t, sc: '' })), view = l => menuProblems({ File: [], Edit: [], View: V(l), Map: [], Help: [] }, { name: 'X' }).filter(x => /^View:.*Snap to grid/.test(x));
same('Snap to grid between App theme and the panels is allowed', view(['Screenshot mode', 'App theme', '-', 'Snap to grid', '-', 'Outline panel']), []);
same('Snap to grid before App theme is reported', view(['Snap to grid', 'Screenshot mode', 'App theme', '-', 'Outline panel']).length, 1);
same('a View without Snap to grid is reported', menuProblems({ File: [], Edit: [], View: V(['Screenshot mode', 'App theme', '-', 'Outline panel']), Map: [], Help: [] }, { name: 'X' }).filter(x => /^View: no Snap to grid/.test(x)).length, 1);
same('Snap to grid among the panels is reported', view(['Screenshot mode', 'App theme', '-', 'Outline panel', 'Snap to grid']).length, 1);
process.exit(failures() ? 1 : 0);
