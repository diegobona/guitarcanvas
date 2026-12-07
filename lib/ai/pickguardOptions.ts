import { previewOutlines } from "../pickguard/previewMaterials";

/** Illustrative pixels, never physical measurements or production templates.
 * Families/routing references: docs/research/2026-12-02-pickguard-options.md.
 * The new paths are deliberately simplified, independently drawn silhouettes.
 */
export type PickupOpening = readonly [x: number, y: number, width: number, height: number, rotation?: number, radius?: number];
type PickupOption<Id extends string> = { id: Id; label: string; description: string; openings: readonly PickupOpening[] };
type ShapeDefinition = {
  id: string;
  label: string;
  group: string;
  note: string;
  width: number;
  height: number;
  edge: string;
  controls: readonly (readonly number[])[];
  screws: readonly (readonly number[])[];
  defaultLayout: string;
  layouts: readonly PickupOption<string>[];
};

const sharedLayoutDescriptions = {
  twoHumbuckers: "Two broad rectangular holes, one by the neck and one by the bridge.",
  twoSoapbars: "Two long, low rectangles for soapbar pickups, one at the neck and one at the bridge.",
  twoWideRange: "Two oversized rectangular holes for Wide Range pickups at the neck and bridge.",
  teleSingle: "One slim, rounded neck slot. The bridge pickup sits outside this guard.",
  neckHumbucker: "One deep rectangular neck opening for a standard humbucker.",
  neckSoapbar: "One long, low rectangle at the neck for the bar-shaped P90 cover.",
  sideGuard: "The pickups sit in notches along the edge. The artwork between them stays solid.",
};

export const aiPickguardShapes = [
  {
    ...previewOutlines.strat,
    id: "strat", label: "Strat-style", group: "Strat",
    note: "Choose a classic or custom route. H = humbucker, S = single-coil; abbreviations run bridge to neck.",
    defaultLayout: "sss",
    layouts: [
      {
        id: "sss", label: "SSS · three single-coils",
        description: "Three slim slots in a row for the neck, middle and slanted bridge pickups.",
        openings: [[63, 139, 128, 29], [67, 243, 128, 29], [68, 326, 128, 29, 9]],
      },
      {
        id: "hss", label: "HSS · humbucker at bridge",
        description: "Two slim slots at the neck and middle, with a wider rectangle at the bridge.",
        openings: [[63, 139, 128, 29], [67, 243, 128, 29], [66, 309, 136, 60]],
      },
      {
        id: "hsh", label: "HSH · humbuckers + middle single-coil",
        description: "A slim middle slot sits between larger humbucker holes at the neck and bridge.",
        openings: [[60, 128, 136, 60], [67, 243, 128, 29], [66, 309, 136, 60]],
      },
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[60, 128, 136, 60], [66, 309, 136, 60]],
      },
      {
        id: "bridge-h", label: "H · bridge humbucker only",
        description: "One broad opening near the bridge. The neck and middle areas stay solid.",
        openings: [[66, 309, 136, 60]],
      },
      {
        id: "p90-p90", label: "Two P90 soapbars · custom route",
        description: sharedLayoutDescriptions.twoSoapbars,
        openings: [[54, 138, 148, 40, 0, 3], [60, 319, 148, 40, 0, 3]],
      },
    ],
  },
  {
    ...previewOutlines.tele,
    id: "tele", label: "Tele-style", group: "Tele",
    note: "These choices change the neck opening. The bridge pickup sits outside this guard; Esquire leaves the neck area uncut.",
    defaultLayout: "tele",
    layouts: [
      {
        id: "tele", label: "Tele single-coil · neck opening",
        description: sharedLayoutDescriptions.teleSingle,
        openings: [[101, 139, 119, 31]],
      },
      {
        id: "neck-hb", label: "Neck humbucker · custom route",
        description: sharedLayoutDescriptions.neckHumbucker,
        openings: [[89, 125, 143, 60, 0, 5]],
      },
      {
        id: "neck-mini-hb", label: "Neck mini-humbucker · custom route",
        description: "One compact rectangular neck opening for a mini-humbucker.",
        openings: [[106, 131, 109, 48, 0, 4]],
      },
      {
        id: "neck-p90", label: "Neck P90 soapbar · custom route",
        description: sharedLayoutDescriptions.neckSoapbar,
        openings: [[86, 133, 149, 43, 0, 3]],
      },
      {
        id: "neck-filtertron", label: "Neck Filter'Tron-style · custom route",
        description: "One rounded rectangular hole at the neck for a Filter'Tron-style pickup.",
        openings: [[103, 128, 115, 55, 0, 6]],
      },
      {
        id: "esquire", label: "Esquire-style · no neck opening",
        description: "The neck area stays solid. The only pickup sits in the bridge plate outside the guard.",
        openings: [],
      },
    ],
  },
  {
    id: "tele-custom", label: "Tele Custom-style", group: "Tele",
    note: "The larger guard carries four controls and a neck humbucker. The Tele bridge remains outside the guard.",
    width: 400, height: 480,
    edge: "M78 58 Q60 44 48 70 C28 112 20 174 12 235 C1 302 5 345 35 354 L84 358 L87 258 Q87 247 99 247 L215 247 Q226 247 226 258 L226 370 Q226 387 214 393 C249 434 294 472 340 476 Q387 480 395 439 C407 379 372 334 354 296 C333 251 333 225 352 178 C378 108 348 64 321 28 Q313 10 306 29 C283 82 252 119 218 124 L176 108 L174 67 Q173 59 163 59 L100 63 Q90 64 86 57 Z",
    controls: [[330, 94, 9], [279, 319, 9], [337, 358, 9], [273, 386, 9], [329, 425, 9]],
    screws: [[65, 71], [23, 242], [42, 337], [240, 392], [337, 458], [375, 401], [333, 260], [348, 169], [310, 47]],
    defaultLayout: "neck-wide-range",
    layouts: [
      {
        id: "neck-wide-range", label: "Wide Range humbucker · neck",
        description: "One oversized rectangular neck opening for the larger Wide Range humbucker.",
        openings: [[76, 150, 159, 72, 0, 5]],
      },
      {
        id: "neck-hb", label: "Standard humbucker · neck",
        description: sharedLayoutDescriptions.neckHumbucker,
        openings: [[88, 157, 135, 58, 0, 5]],
      },
      {
        id: "neck-p90", label: "Neck P90 soapbar · custom route",
        description: sharedLayoutDescriptions.neckSoapbar,
        openings: [[81, 166, 149, 41, 0, 3]],
      },
    ],
  },
  {
    id: "tele-deluxe", label: "Tele Deluxe-style", group: "Tele",
    note: "Both pickups sit inside this full-face guard. Wide Range and standard humbuckers use different openings.",
    width: 400, height: 490,
    edge: "M77 56 Q60 45 47 69 C22 118 24 173 13 238 C1 308 2 361 39 389 L72 404 L73 383 Q73 376 84 376 L218 376 Q229 376 229 387 L228 407 C257 438 296 481 342 485 Q391 490 396 448 C404 396 380 351 357 306 C334 258 328 229 348 180 C377 109 352 68 321 27 Q310 9 305 28 C286 79 254 115 221 122 L177 108 L173 65 Q171 57 164 58 L100 62 Q90 63 86 56 Z",
    controls: [[330, 90, 9], [280, 321, 9], [338, 360, 9], [277, 389, 9], [334, 430, 9]],
    screws: [[63, 72], [23, 247], [45, 373], [236, 409], [340, 467], [377, 409], [333, 267], [346, 176], [312, 46]],
    defaultLayout: "wide-range-hh",
    layouts: [
      {
        id: "wide-range-hh", label: "Two Wide Range humbuckers",
        description: sharedLayoutDescriptions.twoWideRange,
        openings: [[76, 147, 159, 72, 0, 5], [76, 284, 159, 72, 0, 5]],
      },
      {
        id: "hh", label: "HH · two standard humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[88, 154, 135, 58, 0, 5], [88, 291, 135, 58, 0, 5]],
      },
      {
        id: "p90-p90", label: "Two P90 soapbars · custom route",
        description: sharedLayoutDescriptions.twoSoapbars,
        openings: [[81, 163, 149, 41, 0, 3], [81, 300, 149, 41, 0, 3]],
      },
    ],
  },
  {
    id: "tele-thinline-69", label: "Tele Thinline '69-style", group: "Tele",
    note: "The compact '69-style guard clears the f-hole; only its neck pickup passes through the artwork.",
    width: 370, height: 430,
    edge: "M88 62 Q75 55 66 69 L38 124 Q30 144 42 173 L72 218 Q78 226 89 227 L91 221 Q92 214 102 214 L214 214 Q224 214 224 225 L224 302 Q225 322 245 333 C271 349 269 380 286 404 Q302 428 327 422 C358 414 371 386 361 357 C351 324 323 292 309 257 C287 203 314 160 330 120 C343 85 332 54 309 23 Q300 11 295 26 C276 76 246 101 216 104 L176 91 L174 65 Q173 58 166 58 L108 63 Q101 65 97 59 Z",
    controls: [[300, 354, 9], [326, 392, 9]],
    screws: [[78, 78], [50, 139], [84, 205], [235, 302], [288, 391], [343, 382], [304, 242], [319, 126], [301, 42]],
    defaultLayout: "tele",
    layouts: [
      {
        id: "tele", label: "Tele single-coil · neck opening",
        description: sharedLayoutDescriptions.teleSingle,
        openings: [[101, 139, 119, 31]],
      },
      {
        id: "neck-hb", label: "Neck humbucker · custom route",
        description: sharedLayoutDescriptions.neckHumbucker,
        openings: [[89, 125, 143, 60, 0, 5]],
      },
      {
        id: "neck-p90", label: "Neck P90 soapbar · custom route",
        description: sharedLayoutDescriptions.neckSoapbar,
        openings: [[86, 133, 149, 43, 0, 3]],
      },
    ],
  },
  {
    id: "tele-thinline-72", label: "Tele Thinline '72-style", group: "Tele",
    note: "The '72-style outline surrounds two pickups and has its own f-hole clearance and lower control extension.",
    width: 390, height: 460,
    edge: "M80 59 Q65 51 55 71 L28 126 Q20 145 32 176 C46 213 31 252 26 286 Q20 327 44 344 L76 358 L77 362 Q77 371 88 372 L219 372 Q229 372 229 383 L229 390 C254 408 275 446 309 454 Q346 463 367 438 C395 405 389 376 366 346 C339 309 313 278 312 245 C310 202 333 167 344 128 C356 91 341 56 318 23 Q309 12 304 27 C283 78 252 107 221 111 L178 95 L175 65 Q174 58 166 58 L100 63 Q90 64 88 58 Z",
    controls: [[302, 381, 9], [342, 413, 9]],
    screws: [[67, 78], [39, 145], [42, 304], [71, 344], [241, 391], [309, 438], [369, 401], [320, 280], [333, 138], [310, 43]],
    defaultLayout: "wide-range-hh",
    layouts: [
      {
        id: "wide-range-hh", label: "Two Wide Range humbuckers",
        description: sharedLayoutDescriptions.twoWideRange,
        openings: [[76, 140, 159, 72, 0, 5], [76, 279, 159, 72, 0, 5]],
      },
      {
        id: "hh", label: "HH · two standard humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[88, 147, 135, 58, 0, 5], [88, 286, 135, 58, 0, 5]],
      },
      {
        id: "p90-p90", label: "Two P90 soapbars · custom route",
        description: sharedLayoutDescriptions.twoSoapbars,
        openings: [[81, 156, 149, 41, 0, 3], [81, 295, 149, 41, 0, 3]],
      },
    ],
  },
  {
    id: "jazzmaster", label: "Jazzmaster-style", group: "Offset",
    note: "Jazzmaster wide-coil pickups are not P90s. Select the matching visual route before placing the artwork.",
    width: 440, height: 510,
    edge: "M49 55 Q32 46 27 69 C23 118 37 157 27 212 C17 264 3 308 7 355 Q10 395 47 419 L79 436 L80 408 Q80 397 91 397 L230 397 Q242 397 242 408 L241 432 C263 456 309 497 352 504 Q395 511 420 485 C449 455 426 406 402 368 C372 321 347 281 358 244 C374 192 405 139 390 92 C378 57 350 29 326 13 Q315 5 313 24 C306 75 285 121 250 134 L190 119 L189 71 Q188 61 177 63 L111 73 Q101 74 96 65 Z",
    controls: [[325, 92, 8], [346, 117, 7], [350, 146, 7], [314, 399, 10], [364, 447, 10], [404, 471, 7]],
    screws: [[40, 78], [22, 279], [30, 381], [70, 419], [251, 430], [349, 485], [412, 459], [363, 315], [377, 171], [327, 38], [200, 131]],
    defaultLayout: "jm-jm",
    layouts: [
      {
        id: "jm-jm", label: "Two Jazzmaster wide-coil pickups",
        description: "Two extra-wide rectangular holes for Jazzmaster pickups at the neck and bridge.",
        openings: [[65, 163, 172, 72, 0, 5], [65, 297, 172, 72, 0, 5]],
      },
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[84, 170, 135, 58, 0, 5], [84, 304, 135, 58, 0, 5]],
      },
      {
        id: "p90-p90", label: "Two P90 soapbars · custom route",
        description: sharedLayoutDescriptions.twoSoapbars,
        openings: [[76, 180, 150, 41, 0, 3], [76, 314, 150, 41, 0, 3]],
      },
      {
        id: "ss", label: "Two Jaguar-style single-coils · custom",
        description: "Two slim, rounded slots, one at the neck and one near the bridge.",
        openings: [[91, 185, 121, 31], [91, 319, 121, 31]],
      },
    ],
  },
  {
    id: "jaguar", label: "Jaguar-style", group: "Offset",
    note: "This guard leaves space for the Jaguar's separate metal control plates. Custom HH routing changes the pickup openings.",
    width: 410, height: 470,
    edge: "M50 58 Q33 48 29 70 C27 120 38 153 27 202 C13 259 4 308 13 342 Q20 367 47 381 L77 397 L78 369 Q78 360 89 360 L224 360 Q236 360 236 372 L236 398 L275 426 L288 408 L307 429 L295 446 L316 462 Q332 470 341 455 L354 433 L329 391 L346 374 L361 396 L383 377 Q393 368 383 352 C362 316 338 282 347 246 L363 200 L339 190 L348 159 L371 166 C384 124 373 87 350 57 L325 29 Q314 16 311 35 C305 76 281 113 249 128 L190 111 L188 73 Q188 64 178 65 L111 75 Q100 76 95 66 Z",
    controls: [],
    screws: [[41, 78], [24, 276], [35, 354], [70, 383], [248, 397], [322, 446], [369, 365], [331, 263], [348, 144], [320, 48], [202, 127]],
    defaultLayout: "ss",
    layouts: [
      {
        id: "ss", label: "SS · two Jaguar single-coils",
        description: "Two slim, rounded slots, one at the neck and one near the bridge.",
        openings: [[82, 163, 124, 32], [82, 293, 124, 32]],
      },
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[77, 150, 135, 58, 0, 5], [77, 280, 135, 58, 0, 5]],
      },
    ],
  },
  {
    id: "mustang", label: "Mustang-style", group: "Offset",
    note: "Two short-scale pickup positions and upper selector switches. The lower metal control plate is outside this guard.",
    width: 370, height: 450,
    edge: "M51 62 Q35 53 30 75 C20 120 30 164 24 207 C16 260 7 296 14 330 Q22 364 52 381 L83 393 L84 361 Q84 351 95 351 L217 351 Q227 351 227 361 L226 386 L264 422 Q277 436 289 424 L310 401 L282 366 L302 346 L325 366 Q335 376 345 365 L359 348 C369 335 356 308 343 285 C320 245 312 216 323 180 C341 126 339 83 314 49 L294 24 Q283 13 280 31 C271 78 251 106 221 115 L177 104 L175 65 Q173 56 163 58 L104 69 Q94 72 87 64 Z",
    controls: [[231, 145, 6], [273, 145, 6]],
    screws: [[42, 81], [27, 282], [39, 354], [75, 377], [244, 391], [280, 414], [343, 344], [311, 239], [312, 127], [289, 46]],
    defaultLayout: "ss",
    layouts: [
      {
        id: "ss", label: "SS · two single-coils",
        description: "Two slim, angled single-coil slots, one at the neck and one at the bridge.",
        openings: [[70, 158, 126, 30, -10], [70, 282, 126, 30, -10]],
      },
      {
        id: "hs", label: "HS · bridge humbucker + neck single-coil",
        description: "A slanted neck slot for a single-coil and a wider, straight opening at the bridge.",
        openings: [[70, 158, 126, 30, -10], [65, 270, 136, 57, 0, 5]],
      },
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[65, 145, 136, 57, 0, 5], [65, 270, 136, 57, 0, 5]],
      },
    ],
  },
  {
    id: "sg-full", label: "SG-style · full batwing", group: "SG",
    note: "The full batwing guard surrounds both pickups. It differs from the small SG guard beside the pickups.",
    width: 420, height: 440,
    edge: "M30 19 Q20 9 19 27 C20 71 24 113 42 147 L65 179 L35 239 Q12 280 25 326 Q40 373 89 397 L145 424 Q164 435 174 417 L186 392 Q191 381 205 381 L271 381 Q283 381 288 393 L300 417 Q309 435 328 423 C370 399 398 370 402 332 C410 287 390 244 368 208 L352 180 C380 147 398 96 399 38 Q399 20 389 31 L339 93 Q317 118 284 121 L273 63 Q272 54 262 54 L148 54 Q139 54 138 63 L128 120 Q95 118 72 91 Z",
    controls: [],
    screws: [[35, 47], [62, 166], [42, 288], [91, 376], [158, 413], [305, 412], [378, 330], [357, 223], [353, 121], [387, 57]],
    defaultLayout: "hh",
    layouts: [
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[132, 145, 145, 62, 0, 5], [132, 282, 145, 62, 0, 5]],
      },
      {
        id: "p90-p90", label: "Two P90 soapbars · custom route",
        description: sharedLayoutDescriptions.twoSoapbars,
        openings: [[127, 156, 155, 42, 0, 3], [127, 292, 155, 42, 0, 3]],
      },
    ],
  },
  {
    id: "sg-small", label: "SG-style · small '61 guard", group: "SG",
    note: "A small side guard beside the pickups. Its edge clearances are part of the outline, with no enclosed pickup openings.",
    width: 250, height: 410,
    edge: "M38 38 L75 38 L75 112 L29 112 L29 200 L77 200 L77 277 L30 277 L30 323 Q48 339 67 369 L83 395 Q92 408 105 393 C138 359 161 335 191 314 Q225 291 235 258 C247 222 229 198 204 178 Q173 153 164 129 C152 96 166 55 175 23 Q178 9 168 16 C144 45 122 57 100 54 L92 26 Q89 17 80 18 L45 23 Q35 24 38 38 Z",
    controls: [], screws: [[92, 42], [145, 75], [186, 178], [222, 248], [174, 311], [94, 378], [43, 320]],
    defaultLayout: "side-guard",
    layouts: [
      {
        id: "side-guard", label: "Side guard · pickups beside the edge",
        description: sharedLayoutDescriptions.sideGuard,
        openings: [],
      },
    ],
  },
  {
    id: "les-paul", label: "Les Paul-style", group: "Les Paul & ES",
    note: "The raised side guard sits beside the pickup rings; its notched edge is illustrative, not a measured fitting template.",
    width: 250, height: 370,
    edge: "M31 18 L81 18 L81 93 L27 93 L27 188 L83 188 L83 259 L29 259 L29 300 Q30 312 43 319 L119 356 Q130 362 141 351 L228 244 Q244 225 228 210 L128 112 Q107 92 101 71 L90 25 Q88 13 75 13 L39 13 Q31 13 31 18 Z",
    controls: [], screws: [[93, 106], [133, 330]],
    defaultLayout: "side-guard",
    layouts: [
      {
        id: "side-guard", label: "Side guard · pickups beside the edge",
        description: sharedLayoutDescriptions.sideGuard,
        openings: [],
      },
    ],
  },
  {
    id: "es-335", label: "ES-335-style", group: "Les Paul & ES",
    note: "A curved archtop side guard. The pickup clearances are open along its left edge; pickups remain outside the artwork.",
    width: 260, height: 420,
    edge: "M36 17 L81 17 L81 91 L31 91 L31 185 L84 185 L84 262 L32 262 L33 318 Q36 360 79 395 Q94 407 109 394 C137 365 151 326 181 297 Q218 262 239 235 C253 216 237 204 219 201 C179 193 153 174 133 149 C111 120 105 86 98 49 L93 25 Q91 13 79 13 L43 13 Q35 13 36 17 Z",
    controls: [], screws: [[97, 111], [95, 373]],
    defaultLayout: "side-guard",
    layouts: [
      {
        id: "side-guard", label: "Side guard · pickups beside the edge",
        description: sharedLayoutDescriptions.sideGuard,
        openings: [],
      },
    ],
  },
  {
    id: "p-bass", label: "Precision Bass-style", group: "Bass",
    note: "The staggered split-coil pickup passes through the guard. On typical PJ instruments, the bridge J pickup stays outside it.",
    width: 430, height: 500,
    edge: "M44 58 Q28 48 25 70 C22 112 35 161 25 213 C13 273 3 321 9 359 Q18 409 61 424 L89 435 L90 375 Q90 363 102 363 L233 363 Q245 363 245 376 L244 407 C269 444 310 484 354 492 Q395 500 416 473 C437 448 419 409 398 375 C368 326 343 290 348 248 C353 206 383 148 373 104 C365 64 341 33 319 15 Q308 5 306 24 C299 73 277 114 243 128 L189 110 L186 70 Q185 60 174 62 L111 73 Q99 75 94 65 Z",
    controls: [[321, 398, 10], [370, 451, 10]],
    screws: [[38, 79], [23, 281], [32, 391], [77, 419], [251, 410], [351, 476], [408, 450], [349, 304], [359, 168], [317, 39], [202, 125]],
    defaultLayout: "split-p",
    layouts: [
      {
        id: "split-p", label: "P · split-coil opening",
        description: "The two halves form a step, with the left half closer to the neck in this view.",
        openings: [[67, 228, 82, 43, 0, 4], [145, 260, 82, 43, 0, 4]],
      },
      {
        id: "reverse-p", label: "Reverse P · custom split-coil route",
        description: "The two halves form a reversed step, with the right half closer to the neck in this view.",
        openings: [[67, 260, 82, 43, 0, 4], [145, 228, 82, 43, 0, 4]],
      },
    ],
  },
  {
    id: "j-bass", label: "Jazz Bass-style", group: "Bass",
    note: "Only the neck J pickup passes through this guard. The bridge pickup and separate metal control plate sit outside it.",
    width: 400, height: 420,
    edge: "M48 54 Q30 46 27 67 C24 116 36 151 26 204 C12 265 5 306 15 341 Q26 376 59 393 L81 402 L84 347 Q85 334 99 334 L239 334 Q250 334 255 345 L278 389 Q285 403 298 394 L324 375 L307 345 L329 327 L349 350 L377 328 Q387 320 378 305 C358 273 340 245 347 213 C356 173 375 137 363 97 C353 65 332 36 312 19 Q301 10 299 29 C293 73 272 110 239 122 L185 107 L183 67 Q182 59 172 60 L109 70 Q97 72 92 62 Z",
    controls: [],
    screws: [[40, 75], [24, 279], [38, 364], [72, 389], [265, 363], [291, 386], [365, 318], [333, 246], [349, 151], [311, 42], [197, 122]],
    defaultLayout: "j-neck",
    layouts: [
      {
        id: "j-neck", label: "J · neck opening (bridge outside guard)",
        description: "One long, narrow J pickup slot by the neck. The bridge pickup sits outside the guard.",
        openings: [[67, 244, 169, 31, 0, 8]],
      },
    ],
  },
  {
    id: "stingray", label: "StingRay Bass-style", group: "Bass",
    note: "Classic oval bass guard that curves cleanly beside the chrome control plate.",
    width: 360, height: 420,
    edge: "M128 24 Q142 18 158 20 L212 24 Q226 26 232 40 C268 72 308 122 322 182 C336 244 316 308 272 352 C232 392 174 406 116 392 C60 378 24 328 18 266 C12 204 28 134 64 82 C84 54 106 34 128 24 Z",
    controls: [],
    screws: [[126, 36], [220, 42], [296, 134], [308, 250], [250, 350], [142, 384], [52, 330], [32, 212], [68, 102]],
    defaultLayout: "mm-h",
    layouts: [
      {
        id: "mm-h", label: "H · single bridge humbucker (outside guard)",
        description: "Solid oval guard with no enclosed pickup hole; the single bridge humbucker sits just below the lower edge.",
        openings: [],
      },
      {
        id: "mm-hh", label: "HH · neck humbucker opening",
        description: "One broad rectangular opening for the neck humbucker; the bridge humbucker sits outside the guard.",
        openings: [[102, 168, 138, 62, 0, 6]],
      },
    ],
  },
  {
    id: "lp-junior", label: "Les Paul Junior-style", group: "Les Paul & ES",
    note: "Classic single-cutaway Junior guard that sweeps around the upper bout and frames the bridge P90.",
    width: 320, height: 440,
    edge: "M58 26 Q70 18 88 22 C136 32 188 54 226 94 C264 134 286 190 294 252 C300 306 286 364 252 404 Q236 422 214 410 C184 392 162 362 146 326 L142 292 L62 292 Q48 292 48 278 L48 214 Q48 200 62 200 L122 200 L122 104 Q122 92 108 88 L56 76 Q42 72 44 54 Z",
    controls: [],
    screws: [[72, 42], [186, 78], [268, 178], [274, 326], [226, 396]],
    defaultLayout: "side-guard",
    layouts: [
      {
        id: "side-guard", label: "Single P90 · wrap-around clearance",
        description: "The bridge P90 sits in the lower cutout notch while the main guard area stays solid for artwork.",
        openings: [],
      },
    ],
  },
  {
    id: "ibanez-rg", label: "Ibanez RG / JEM-style", group: "Modern & Rock",
    note: "Angular superstrat silhouette with sharper horn lines and a lower 2-knob + 5-way control wing.",
    width: 400, height: 490,
    edge: "M42 64 Q34 52 38 72 L46 184 L22 296 Q16 334 32 372 Q48 412 86 416 L88 392 Q88 384 98 384 L198 384 Q208 384 208 394 L208 418 C258 416 296 440 342 472 Q376 492 386 462 L352 356 L316 254 L334 146 L354 36 Q356 14 338 26 L268 104 L182 106 L176 66 Q174 56 162 56 L92 58 Q80 58 78 70 L76 92 Z",
    controls: [[252, 368, 10], [322, 418, 10]],
    screws: [[48, 80], [42, 232], [38, 362], [78, 404], [218, 408], [362, 456], [336, 314], [326, 172], [344, 44], [218, 112]],
    defaultLayout: "hsh",
    layouts: [
      {
        id: "hsh", label: "HSH · humbuckers + middle single-coil",
        description: "Two broad humbucker openings flanking a slim single-coil slot in the middle.",
        openings: [[66, 126, 136, 60], [70, 224, 128, 29], [66, 294, 136, 60]],
      },
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[66, 126, 136, 60], [66, 294, 136, 60]],
      },
    ],
  },
  {
    id: "pacifica", label: "Pacifica-style", group: "Modern & Rock",
    note: "Yamaha Pacifica-style guard with a sleeker upper horn and two-knob lower wing (distinct from a Strat).",
    width: 400, height: 490,
    edge: "M48 64 Q36 58 34 74 C44 136 46 196 30 256 C16 308 10 356 26 396 Q42 430 82 430 L84 406 Q84 398 94 398 L196 398 Q206 398 206 408 L206 426 C254 422 294 446 334 474 Q368 492 382 466 C388 432 356 364 334 316 C306 254 304 218 326 154 C346 96 360 52 332 20 Q322 10 316 28 C302 98 242 126 178 104 L172 68 Q170 60 160 60 L94 62 Q82 62 80 74 L78 96 Z",
    controls: [[246, 376, 10], [318, 424, 10]],
    screws: [[48, 82], [38, 242], [28, 358], [72, 418], [218, 416], [362, 460], [326, 306], [332, 152], [326, 38], [202, 114]],
    defaultLayout: "hss",
    layouts: [
      {
        id: "hss", label: "HSS · humbucker at bridge",
        description: "Two slim single-coil slots at the neck and middle with a bridge humbucker opening.",
        openings: [[68, 134, 128, 29], [70, 232, 128, 29], [66, 302, 136, 60]],
      },
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[66, 128, 136, 60], [66, 302, 136, 60]],
      },
    ],
  },
  {
    id: "flying-v", label: "Flying V-style · '70s batwing", group: "Modern & Rock",
    note: "Classic '70s-style V pickguard covering the pickups and the diagonal 3-knob control triangle.",
    width: 420, height: 480,
    edge: "M154 24 L266 24 L276 74 L392 318 Q404 344 382 362 L292 446 Q272 464 252 444 L210 398 L168 444 Q148 464 128 446 L38 362 Q16 344 28 318 L144 74 Z",
    controls: [[258, 354, 10], [302, 378, 10], [346, 402, 10]],
    screws: [[166, 38], [254, 38], [132, 116], [288, 116], [74, 248], [346, 248], [46, 344], [374, 344], [150, 434], [270, 434]],
    defaultLayout: "hh",
    layouts: [
      {
        id: "hh", label: "HH · two humbuckers",
        description: sharedLayoutDescriptions.twoHumbuckers,
        openings: [[142, 92, 136, 60], [142, 234, 136, 60]],
      },
    ],
  },
  {
    id: "explorer", label: "Explorer-style", group: "Modern & Rock",
    note: "Sharp geometric Explorer guard that flanks the pickups and sweeps down toward the lower wing.",
    width: 380, height: 460,
    edge: "M94 26 L216 26 L230 88 L352 246 Q364 262 350 278 L272 426 Q260 444 238 432 L152 384 L152 314 L52 314 Q36 314 36 298 L36 164 Q36 148 52 148 L112 148 L94 26 Z",
    controls: [],
    screws: [[112, 42], [202, 42], [246, 136], [336, 260], [256, 418], [164, 372], [52, 298], [52, 164]],
    defaultLayout: "side-guard",
    layouts: [
      {
        id: "side-guard", label: "Side guard · pickups beside the edge",
        description: sharedLayoutDescriptions.sideGuard,
        openings: [],
      },
    ],
  },
  {
    id: "acoustic-teardrop", label: "Acoustic · Classic Teardrop", group: "Acoustic",
    note: "Self-adhesive teardrop guard for Martin, Taylor and standard dreadnought/OM acoustics. Full unbroken canvas for artwork.",
    width: 360, height: 460,
    edge: "M74 28 C112 108 168 158 242 184 C296 204 334 252 332 316 C330 384 274 436 196 436 C122 436 58 386 36 312 C16 244 26 166 42 94 C48 64 58 40 74 28 Z",
    controls: [],
    screws: [],
    defaultLayout: "acoustic-solid",
    layouts: [
      {
        id: "acoustic-solid", label: "Solid acoustic guard · no cutouts",
        description: "Unbroken teardrop silhouette that hugs the soundhole with no pickup or screw holes.",
        openings: [],
      },
    ],
  },
  {
    id: "acoustic-hummingbird", label: "Acoustic · Hummingbird / Dove", group: "Acoustic",
    note: "Large extended Gibson-style acoustic guard with generous room for full-bleed botanical, wildlife or illustrated artwork.",
    width: 400, height: 470,
    edge: "M94 24 C128 96 176 140 246 154 C282 162 314 148 340 128 Q356 116 360 138 C368 184 358 232 372 284 C386 336 364 402 312 432 C258 462 182 454 128 414 C72 372 34 302 28 224 C22 152 44 82 74 36 Q84 20 94 24 Z",
    controls: [],
    screws: [],
    defaultLayout: "acoustic-solid",
    layouts: [
      {
        id: "acoustic-solid", label: "Solid acoustic guard · no cutouts",
        description: "Large extended acoustic silhouette with an unbroken surface for detailed artwork.",
        openings: [],
      },
    ],
  },
  {
    id: "acoustic-j45", label: "Acoustic · J-45 Teardrop", group: "Acoustic",
    note: "Wider vintage slope-shoulder teardrop guard inspired by classic J-45 and Southern Jumbo acoustics.",
    width: 380, height: 450,
    edge: "M108 26 C134 102 184 150 256 170 C318 188 358 242 356 312 C354 386 292 432 206 432 C122 432 52 384 32 308 C12 232 32 146 68 78 C82 52 94 34 108 26 Z",
    controls: [],
    screws: [],
    defaultLayout: "acoustic-solid",
    layouts: [
      {
        id: "acoustic-solid", label: "Solid acoustic guard · no cutouts",
        description: "Full-bodied vintage pear/teardrop silhouette with no pickup or screw holes.",
        openings: [],
      },
    ],
  },
] as const satisfies readonly ShapeDefinition[];

export type AiPreviewShape = (typeof aiPickguardShapes)[number]["id"];
export type AiPickupLayout = (typeof aiPickguardShapes)[number]["layouts"][number]["id"];
export type AiPickupOption = PickupOption<AiPickupLayout>;
export type AiPickguardShape = Omit<ShapeDefinition, "id" | "defaultLayout" | "layouts"> & {
  id: AiPreviewShape;
  defaultLayout: AiPickupLayout;
  layouts: readonly AiPickupOption[];
};

export function getAiPickguardShape(id: string): AiPickguardShape {
  return aiPickguardShapes.find(shape => shape.id === id) ?? aiPickguardShapes[0];
}

export function getAiPickupLayout(shape: string, layout: string): AiPickupOption {
  const spec = getAiPickguardShape(shape);
  return spec.layouts.find(option => option.id === layout)
    ?? spec.layouts.find(option => option.id === spec.defaultLayout)
    ?? spec.layouts[0];
}

export function normalizeAiPickupLayout(shape: string, layout: string): AiPickupLayout {
  return getAiPickupLayout(shape, layout).id;
}
