// How the weather and the light of each map look. Everything that depends on a map id in the map renderer is here.
const LOOKS = {
  city: {
    snow: true, wet: 1, hemi: [0xb4ccf0, 0x7e889e], fill: 0.32, env: 0.66, air: 'snow', backdrop: 'town', horizon: 'town', far: 0x5a6488, skirt: 0xdce4ef, birds: 0x242832, chimneys: true,
    fog: { baseY: -0.5, falloff: 0.045, heightStr: 0.34, sunStr: 0.55, thickColor: 0xcbd5e1, thickNear: 2.5, thickFar: 50 },
  },
  jungle: {
    snow: false, wet: 1, mud: 0.8, hemi: [0xe2f0cf, 0x6f7348], fill: 0.36, env: 0.95, air: 'fireflies', backdrop: 'jungle', horizon: 'jungle', far: 0x3f6a52, birds: 0x2c3624, rock: [0.13, 0.195, 0.07, 0.23, 0.31, 0.11],
    fog: { baseY: -0.8, falloff: 0.075, heightStr: 0.48, sunStr: 0.48, thickColor: 0xb7c6a5, thickNear: 2, thickFar: 50 },
  },
  mountains: {
    snow: true, hemi: [0xbcd6fa, 0x8a97ad], fill: 0.36, env: 0.72, air: 'snow', horizon: 'alps', far: 0x4f6f9c, birds: 0x20242e, chimneys: true, rock: [0.72, 0.78, 0.88, 0.86, 0.91, 0.98],
    fog: { baseY: -0.5, falloff: 0.06, heightStr: 0.2, sunStr: 0.35, thickColor: 0xd3dfeb, thickNear: 2.5, thickFar: 50 },
  },
  dogpark: {
    snow: false, wet: 0.7, mud: 0.25, hemi: [0xffe8c8, 0x7a7042], fill: 0.22, env: 0.6, air: 'pollen', horizon: 'hills', far: 0x6f6a5a, birds: 0x3a3226, grass: [1.3, 0.98, 0.72], rock: [0.2, 0.2, 0.07, 0.3, 0.27, 0.1],
    fog: { baseY: -0.5, falloff: 0.07, heightStr: 0.26, sunStr: 0.6, thickColor: 0xdac8a6, thickNear: 2.2, thickFar: 50 },
  },
  bay: {
    snow: false, wet: 0.8, litter: 'sand', hemi: [0xffe2cc, 0x7e7458], fill: 0.22, env: 0.6, air: 'pollen', horizon: 'coast', far: 0x5d5f86, birds: 0xf2f2ee, grass: [1.12, 1, 0.8], rock: [0.17, 0.22, 0.075, 0.27, 0.31, 0.12],
    fog: { baseY: -0.4, falloff: 0.055, heightStr: 0.24, sunStr: 0.65, thickColor: 0xd9cabb, thickNear: 2.2, thickFar: 50 },
  },
};

/** snow, light colours, fog, air particles, scenery beyond the edge, wet and mud = puddles on asphalt and on soil, litter = ground that blows over hard places, `rock` = two linear colours of what grows on top of rocks. */
export const lookOf = (map) => LOOKS[map.id] ?? (map.env.snow ? LOOKS.mountains : LOOKS.dogpark);
