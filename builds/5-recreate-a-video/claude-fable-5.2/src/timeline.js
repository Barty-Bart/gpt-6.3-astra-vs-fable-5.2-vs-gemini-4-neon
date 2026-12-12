// Master timeline of the film. One entry per scene module (src/scenes/<file>).
// `start`/`end` are the nominal hand-over times in seconds; consecutive scenes abut.
// `xin` describes the transition INTO a scene, centred on its `start`:
//    { dur: seconds, type: 'cut'|'fade'|'zoomfade'|'blurfade'|'wipeup'|'wipedown'|'dipwhite'|'dipblack', param }
// A scene must therefore produce valid images for [start - 0.5, end + 0.5].
export const FPS = 24;
export const W = 1920;
export const H = 1080;
export const FRAMES = 3106;            // reference: 3106 frames @ 24 fps
export const DURATION = FRAMES / FPS;  // 129.4167 s

export const SCENES = [
  { id: 'space',    file: 'space.js',    start: 0.0,    end: 22.7 },                                           // stars → night Earth + title → wire globe → day Earth push-in
  { id: 'port',     file: 'port.js',     start: 22.7,   end: 31.15, xin: { dur: 0.4, type: 'zoomfade' } },     // clouds → sunset container port → x-ray port → contracts prompt
  { id: 'holo',     file: 'holo.js',     start: 31.15,  end: 43.2,  xin: { dur: 0.5, type: 'blurfade' } },     // fuel-price chart, routes, cyclone, delay curve, network → white implosion
  { id: 'code',     file: 'code.js',     start: 43.2,   end: 53.8,  xin: { dur: 0, type: 'cut' } },            // white prompt → glyph burst → code → dashboard → landing → code-ocean
  { id: 'whale',    file: 'whale.js',    start: 53.8,   end: 68.15, xin: { dur: 0.6, type: 'fade' } },         // sunset ocean → breach → underwater HUD whale
  { id: 'fisha',    file: 'fisha.js',    start: 68.15,  end: 80.1,  xin: { dur: 0.5, type: 'wipeup' } },       // watercolor clownfish → claymation
  { id: 'fishb',    file: 'fishb.js',    start: 80.1,   end: 90.8,  xin: { dur: 0.3, type: 'fade' } },         // pixel-art game → real reef → manta → surface
  { id: 'wingsuit', file: 'wingsuit.js', start: 90.8,   end: 110.7, xin: { dur: 0.4, type: 'fade' } },         // night city wingsuit flight, blueprint study, bridge, marina
  { id: 'f1',       file: 'f1.js',       start: 110.7,  end: 124.2, xin: { dur: 0.3, type: 'fade' } },         // wet night race, grandstand
  { id: 'finale',   file: 'finale.js',   start: 124.2,  end: DURATION + 1, xin: { dur: 0.25, type: 'fade' } }, // firework → wordmark → logo
];
