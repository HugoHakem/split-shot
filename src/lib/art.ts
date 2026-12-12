/**
 * Split Shot's latte art: an upright leaf with a heart at its tip, two pairs of
 * leaves, a fine stem, and a crescent of foam at its base. Supplied for the
 * project by its maintainer.
 *
 * The shapes are in the drawing's own 750 × 750 space, centred on (375, 356);
 * ART_TRANSFORM stands the leaf upright and fits it to the coffee's 168 × 168
 * box. Only the milk is drawn: the crema underneath is the cup's own.
 */
import type { Point } from './milk.js';

/** Where the drawing's coffee is centred, and how far its edge reaches. */
const CENTRE: Point = { x: 375, y: 356 };
const SCALE = 0.233;
/** The drawing leans 42° to the right; turning it back stands the stem upright. */
const TURN = -42;

export const ART_TRANSFORM = `translate(84 84) scale(${SCALE}) rotate(${TURN}) translate(${-CENTRE.x} ${-CENTRE.y})`;

/** A point of the drawing, in the coffee's box (as ART_TRANSFORM places it). */
export function toBox([x, y]: [number, number]): Point {
	const a = (TURN * Math.PI) / 180;
	const [dx, dy] = [x - CENTRE.x, y - CENTRE.y];
	return {
		x: 84 + SCALE * (dx * Math.cos(a) - dy * Math.sin(a)),
		y: 84 + SCALE * (dx * Math.sin(a) + dy * Math.cos(a))
	};
}

export interface Part {
	id: string;
	/** `band`: the thin outer band of foam; `foam`: the leaf and its parts. */
	kind: 'band' | 'foam';
	/** When it is poured: a step of the wiggle (0 first), or with the heart. */
	step: number | 'heart';
	/** Roughly where the milk lands to make it, in the drawing's space. */
	centre: [number, number];
	d: string;
}

/** The milk, in pouring order: the base first, then up the leaf to the heart. */
export const PARTS: Part[] = [
	{
		id: 'outer-foam-band',
		kind: 'band',
		step: 0,
		centre: [392, 436],
		d: 'M134 267C119 315 126 371 149 420C174 473 212 513 238 546C269 581 335 607 401 607C492 607 563 549 602 478C634 421 644 364 623 309C615 288 600 267 600 272C590 263 594 278 602 300C623 354 613 407 584 457C552 513 488 577 410 584C350 590 287 574 251 538C231 524 213 487 181 439C145 384 134 324 134 267Z'
	},
	{
		id: 'inner-foam-band',
		kind: 'foam',
		step: 0.5,
		centre: [330, 491],
		d: 'M131 286C121 329 137 388 161 433C183 475 209 501 236 537C230 547 233 555 243 556C252 555 257 551 261 554C292 574 339 589 385 589C479 589 559 534 604 457C636 402 642 352 625 307C650 351 646 412 619 469C585 543 500 615 408 632C343 644 266 630 217 602C167 575 134 521 122 466C108 409 108 337 131 286Z'
	},
	{
		id: 'lower-leaf-and-sweep',
		kind: 'foam',
		step: 1,
		centre: [375, 421],
		d: 'M223 207C197 245 184 309 193 363C202 428 226 478 253 514C276 542 328 556 377 556C465 555 546 477 575 405C582 388 586 377 579 380C572 383 564 399 555 417C525 477 465 526 400 520C451 510 502 477 533 430C495 469 448 482 402 479C361 477 328 448 299 465C309 450 306 430 290 407C270 378 241 358 230 325C216 288 213 242 223 207Z'
	},
	{
		id: 'left-leaf',
		kind: 'foam',
		step: 2,
		centre: [304, 312],
		d: 'M304 455C319 432 320 418 303 395C285 370 263 344 254 315C240 269 255 218 285 191C306 172 328 166 335 176C344 189 318 215 315 258C308 302 317 334 327 362C340 396 326 427 304 455Z'
	},
	{
		id: 'right-leaf',
		kind: 'foam',
		step: 2.2,
		centre: [437, 414],
		d: 'M323 448C352 415 369 409 410 406C456 402 490 391 520 375C534 368 538 369 530 385C510 428 474 448 428 451C384 454 348 431 323 448Z'
	},
	{
		id: 'upper-left-leaf',
		kind: 'foam',
		step: 3,
		centre: [376, 294],
		d: 'M349 403C364 380 363 353 353 328C337 295 336 265 349 233C359 205 382 176 400 178C419 177 425 207 425 246C427 301 399 329 374 350C369 367 361 390 349 403Z'
	},
	{
		id: 'upper-right-leaf',
		kind: 'foam',
		step: 3.2,
		centre: [448, 338],
		d: 'M366 378C402 339 459 292 499 289C522 286 528 299 518 317C502 348 461 363 421 367C399 369 379 373 366 378Z'
	},
	{
		id: 'heart-tip',
		kind: 'foam',
		step: 'heart',
		centre: [503, 194],
		d: 'M436 289C457 264 460 244 456 220C451 184 453 155 474 130C494 106 522 97 545 107C568 117 550 138 532 159C517 177 503 196 495 215C513 195 528 176 545 169C560 162 564 173 558 193C548 227 521 243 487 254C465 262 449 277 436 289Z'
	}
];

/** The stem: drawn down from the heart as the pull-through. */
export const STEM =
	'M292 466C322 433 346 407 372 366C391 334 420 309 453 273C465 261 478 252 490 248C475 258 462 270 450 284C417 319 394 338 378 366C351 411 331 437 300 463C297 465 294 466 292 466Z';

/** The stem's two ends, in the drawing's space: by the heart, and at the base. */
export const STEM_ENDS: [number, number][] = [
	[490, 248],
	[292, 466]
];
