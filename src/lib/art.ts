/**
 * Split Shot's latte art: an upright leaf with a heart, a swan, and a layered
 * heart. Supplied for the project by its maintainer, and reserved to it (README,
 * "Name and visuals"): a modified version offered beyond one's own group draws
 * its own.
 *
 * Each art keeps its shapes in its drawing's own space. `frame` says where the
 * drawing's coffee is centred and how to scale it (and turn it) to fit the
 * coffee's 168 × 168 box. Only the milk is drawn: the crema underneath is the
 * cup's own.
 */
import type { Point } from './milk.js';

/** A linear gradient, in each shape's own bounding box. */
export interface Paint {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	stops: [offset: number, colour: string][];
}

export interface Part {
	id: string;
	/** One of the art's paints, or a plain colour. */
	paint: string;
	opacity?: number;
	/** Whether it is milk pushing the crema aside (a darker rim below it). Default true. */
	shade?: boolean;
	/** Where it blooms from, in its own box (CSS transform-origin). Default bottom centre. */
	origin?: string;
	/** When it is poured: a step of the wiggle (0 first, 4 is the heart), or with the heart. */
	step: number | 'heart';
	/** Roughly where the milk lands to make it, in the drawing's space. */
	centre: [number, number];
	d: string;
}

export interface Art {
	id: string;
	name: string;
	frame: {
		/** Where the drawing's coffee is centred. */
		centre: [number, number];
		/** From the drawing to the box (x and y). */
		scale: [number, number];
		/** Degrees, to stand the drawing upright. */
		turn: number;
	};
	paints: Record<string, Paint>;
	parts: Part[];
	/** Drawn as the jug pulls through, growing from `origin` (CSS transform-origin). */
	stem: { d: string; paint: string; origin: string };
	/** The pull-through: where the stream starts it and where it lifts off, in the drawing's space. */
	pull: [[number, number], [number, number]];
}

/** The SVG transform that places an art's drawing in the coffee's box. */
export function artTransform({ frame }: Art): string {
	const [cx, cy] = frame.centre;
	const [sx, sy] = frame.scale;
	return `translate(84 84) scale(${sx} ${sy}) rotate(${frame.turn}) translate(${-cx} ${-cy})`;
}

/** A point of a drawing, in the coffee's box (as artTransform places it). */
export function toBox({ frame }: Art, [x, y]: [number, number]): Point {
	const a = (frame.turn * Math.PI) / 180;
	const [dx, dy] = [x - frame.centre[0], y - frame.centre[1]];
	return {
		x: 84 + frame.scale[0] * (dx * Math.cos(a) - dy * Math.sin(a)),
		y: 84 + frame.scale[1] * (dx * Math.sin(a) + dy * Math.cos(a))
	};
}

/**
 * The upright leaf: a crescent of foam at its base, two pairs of leaves, a
 * heart at its tip, and a fine stem pulled down from it. Drawn in 750 × 750,
 * leaning 42° to the right; turning it back stands the stem upright.
 */
const LEAF: Art = {
	id: 'leaf',
	name: 'Leaf',
	frame: { centre: [375, 356], scale: [0.233, 0.233], turn: -42 },
	paints: {
		// Foam: brightest where it is thickest, warmer towards its edges.
		foam: {
			x1: 0,
			y1: 1,
			x2: 0.75,
			y2: 0,
			stops: [
				[0, '#f6e2c6'],
				[0.45, '#fff3e2'],
				[1, '#fff8ec']
			]
		},
		// The thin outer band thins into the crema at its ends.
		band: {
			x1: 0,
			y1: 1,
			x2: 1,
			y2: 0,
			stops: [
				[0, '#fff3e2'],
				[0.6, '#f6d9b2'],
				[1, '#e3b27c']
			]
		}
	},
	parts: [
		{
			id: 'outer-foam-band',
			paint: 'band',
			step: 0,
			centre: [392, 436],
			d: 'M134 267C119 315 126 371 149 420C174 473 212 513 238 546C269 581 335 607 401 607C492 607 563 549 602 478C634 421 644 364 623 309C615 288 600 267 600 272C590 263 594 278 602 300C623 354 613 407 584 457C552 513 488 577 410 584C350 590 287 574 251 538C231 524 213 487 181 439C145 384 134 324 134 267Z'
		},
		{
			id: 'inner-foam-band',
			paint: 'foam',
			step: 0.5,
			centre: [330, 491],
			d: 'M131 286C121 329 137 388 161 433C183 475 209 501 236 537C230 547 233 555 243 556C252 555 257 551 261 554C292 574 339 589 385 589C479 589 559 534 604 457C636 402 642 352 625 307C650 351 646 412 619 469C585 543 500 615 408 632C343 644 266 630 217 602C167 575 134 521 122 466C108 409 108 337 131 286Z'
		},
		{
			id: 'lower-leaf-and-sweep',
			paint: 'foam',
			step: 1,
			centre: [375, 421],
			d: 'M223 207C197 245 184 309 193 363C202 428 226 478 253 514C276 542 328 556 377 556C465 555 546 477 575 405C582 388 586 377 579 380C572 383 564 399 555 417C525 477 465 526 400 520C451 510 502 477 533 430C495 469 448 482 402 479C361 477 328 448 299 465C309 450 306 430 290 407C270 378 241 358 230 325C216 288 213 242 223 207Z'
		},
		{
			id: 'left-leaf',
			paint: 'foam',
			step: 2,
			centre: [304, 312],
			d: 'M304 455C319 432 320 418 303 395C285 370 263 344 254 315C240 269 255 218 285 191C306 172 328 166 335 176C344 189 318 215 315 258C308 302 317 334 327 362C340 396 326 427 304 455Z'
		},
		{
			id: 'right-leaf',
			paint: 'foam',
			step: 2.2,
			centre: [437, 414],
			d: 'M323 448C352 415 369 409 410 406C456 402 490 391 520 375C534 368 538 369 530 385C510 428 474 448 428 451C384 454 348 431 323 448Z'
		},
		{
			id: 'upper-left-leaf',
			paint: 'foam',
			step: 3,
			centre: [376, 294],
			d: 'M349 403C364 380 363 353 353 328C337 295 336 265 349 233C359 205 382 176 400 178C419 177 425 207 425 246C427 301 399 329 374 350C369 367 361 390 349 403Z'
		},
		{
			id: 'upper-right-leaf',
			paint: 'foam',
			step: 3.2,
			centre: [448, 338],
			d: 'M366 378C402 339 459 292 499 289C522 286 528 299 518 317C502 348 461 363 421 367C399 369 379 373 366 378Z'
		},
		{
			id: 'heart-tip',
			paint: 'foam',
			step: 'heart',
			centre: [503, 194],
			d: 'M436 289C457 264 460 244 456 220C451 184 453 155 474 130C494 106 522 97 545 107C568 117 550 138 532 159C517 177 503 196 495 215C513 195 528 176 545 169C560 162 564 173 558 193C548 227 521 243 487 254C465 262 449 277 436 289Z'
		}
	],
	stem: {
		d: 'M292 466C322 433 346 407 372 366C391 334 420 309 453 273C465 261 478 252 490 248C475 258 462 270 450 284C417 319 394 338 378 366C351 411 331 437 300 463C297 465 294 466 292 466Z',
		paint: '#ecd0a8',
		origin: '100% 0'
	},
	pull: [
		[490, 248],
		[292, 466]
	]
};

/**
 * The swan: rings of foam laid by the wiggle, the body and its wing feather by
 * feather up to the tip, then the head dropped on the far side and the neck
 * pulled through from it into the body. Drawn in 1000 × 1000, where the coffee
 * is an ellipse (490 × 397) around (500, 406): the scale makes it round, and
 * the frame centres the swan itself (its wing tip ran close to the rim).
 */
const SWAN: Art = {
	id: 'swan',
	name: 'Swan',
	frame: { centre: [500, 342], scale: [84 / 490, 84 / 397], turn: 0 },
	paints: {
		foam: {
			x1: 0.15,
			y1: 0,
			x2: 0.78,
			y2: 1,
			stops: [
				[0, '#fffbf0'],
				[0.65, '#fff5e5'],
				[1, '#f3d3aa']
			]
		},
		ripple: {
			x1: 0.8,
			y1: 0.06,
			x2: 0.3,
			y2: 1,
			stops: [
				[0, '#f5d0a4'],
				[0.42, '#fff3de'],
				[0.78, '#fff7e9'],
				[1, '#f2ca97']
			]
		}
	},
	parts: [
		{
			id: 'outer-ring',
			paint: 'ripple',
			step: 0,
			centre: [520, 440],
			d: 'M334 366C351 330 364 312 349 298C332 282 289 286 256 304C203 332 171 381 174 434C178 541 273 603 376 628C488 655 626 635 718 576C795 526 836 447 836 366C836 290 797 223 738 179C687 139 627 126 595 148C581 158 575 173 572 193C582 165 603 149 630 150C689 149 759 196 794 255C837 329 834 422 787 495C741 567 655 609 568 622C452 639 348 619 270 565C216 528 187 474 199 417C209 368 253 329 291 322C329 314 348 328 334 366Z'
		},
		{
			id: 'second-ring',
			paint: 'ripple',
			step: 0.4,
			centre: [530, 430],
			d: 'M318 411C313 392 324 366 335 348C347 327 328 319 301 325C258 335 216 372 206 421C192 488 242 549 312 583C399 625 525 635 631 601C736 566 807 484 819 395C832 307 774 217 707 185C655 159 614 162 596 185C581 202 583 227 589 242C594 222 604 198 628 192C662 183 714 204 750 237C794 278 807 338 803 389C794 479 725 549 650 581C552 623 423 625 323 576C251 541 210 484 219 426C226 386 262 352 293 349C321 346 323 374 318 411Z'
		},
		{
			id: 'third-ring',
			paint: 'ripple',
			step: 0.8,
			centre: [540, 425],
			d: 'M309 438C310 417 312 390 302 379C289 367 269 386 257 404C237 432 238 468 254 498C285 557 373 595 468 603C578 613 681 579 744 516C796 464 806 403 805 361C798 296 753 245 700 229C671 220 650 224 643 235C648 253 673 257 706 260C754 266 787 313 790 363C796 427 768 479 729 518C669 575 568 601 479 596C383 590 304 558 272 505C251 471 251 443 268 416C290 382 309 393 309 438Z'
		},
		{
			id: 'left-curl',
			paint: 'ripple',
			opacity: 0.85,
			step: 1,
			centre: [530, 430],
			d: 'M314 387C319 367 310 352 293 356C261 362 230 392 225 434C217 493 255 543 301 566C254 531 224 482 230 441C236 404 259 374 286 365C301 360 314 368 314 387Z'
		},
		{
			id: 'inner-ring',
			paint: 'ripple',
			step: 1.2,
			centre: [540, 440],
			d: 'M699 275C714 272 732 290 744 310C772 358 766 416 740 466C705 532 625 580 550 587C443 599 344 566 300 514C278 489 270 463 283 449C296 435 304 449 306 466C310 504 351 534 400 553C489 585 578 572 643 538C713 502 752 426 747 362C745 328 728 301 699 275Z'
		},
		{
			id: 'lower-curl',
			paint: 'ripple',
			step: 1.3,
			centre: [530, 450],
			d: 'M464 602C383 595 311 564 278 519C258 493 253 457 270 435C284 415 301 426 307 452C296 436 286 438 280 451C268 479 288 510 312 532C351 574 413 590 464 602Z'
		},
		{
			id: 'upper-curl',
			paint: 'ripple',
			step: 1.5,
			centre: [540, 420],
			d: 'M622 226C628 201 662 196 694 209C735 225 767 248 782 278C754 244 722 233 687 220C660 210 636 214 622 226Z'
		},
		{
			id: 'body',
			paint: 'foam',
			step: 1.8,
			centre: [530, 470],
			d: 'M392 465C372 454 372 435 385 417C369 391 354 411 356 440C358 479 403 516 454 530C508 544 565 539 612 516C657 495 681 450 689 408C695 377 692 343 681 328C675 318 673 331 675 345C681 387 665 428 636 448C659 422 668 394 661 376C656 353 650 364 647 384C644 414 615 438 589 447C622 428 643 394 640 362C637 350 632 363 628 374C616 411 580 427 548 429C494 431 484 409 457 424C430 439 435 470 405 468C399 468 395 467 392 465Z'
		},
		{
			// Crema showing where the neck will meet the body.
			id: 'body-shadow',
			paint: '#e1ad75',
			opacity: 0.65,
			shade: false,
			step: 1.9,
			centre: [500, 470],
			d: 'M378 444C378 461 394 473 417 473C440 473 458 463 470 453C457 473 434 481 413 480C393 478 380 466 378 444Z'
		},
		{
			id: 'base-feather',
			paint: 'foam',
			step: 2.2,
			centre: [520, 405],
			d: 'M444 386C469 376 484 392 517 381C539 374 575 364 598 349C585 368 557 378 533 387C510 396 502 400 477 397C500 406 530 394 558 388C580 384 603 368 615 345C623 370 605 399 583 409C551 424 526 416 496 422C463 429 445 456 421 450C441 431 449 409 444 386Z'
		},
		{
			id: 'lower-feather',
			paint: 'foam',
			step: 2.5,
			centre: [525, 350],
			d: 'M437 377C464 364 479 388 517 371C560 352 580 332 599 310C596 333 582 346 574 352C605 344 615 310 607 279C603 265 597 277 591 289C579 311 559 330 531 343C497 360 467 333 435 352Z'
		},
		{
			id: 'middle-feather',
			paint: 'foam',
			step: 2.8,
			centre: [510, 300],
			d: 'M426 342C456 335 488 347 521 328C559 306 582 263 578 228C576 208 570 211 559 235C540 273 517 297 493 307C462 321 443 323 426 342Z'
		},
		{
			id: 'long-feather',
			paint: 'foam',
			step: 3.1,
			centre: [485, 250],
			d: 'M414 328C440 313 464 311 492 294C534 274 550 231 548 191C545 164 536 152 520 168C497 189 497 213 478 235C459 258 443 248 429 289C436 272 457 256 481 251C476 268 455 283 446 292C438 298 433 312 414 328Z'
		},
		{
			id: 'upper-feather',
			paint: 'foam',
			step: 3.4,
			centre: [470, 180],
			d: 'M413 321C431 292 422 263 431 230C440 198 455 186 484 171C516 154 533 124 525 103C517 77 482 127 464 147C450 162 440 166 434 172C444 171 466 159 482 147C477 163 463 176 446 187C423 200 420 223 419 245C420 272 420 304 413 321Z'
		},
		{
			id: 'wing-tip',
			paint: 'foam',
			step: 3.7,
			centre: [440, 90],
			d: 'M410 316C420 291 420 247 408 201C397 157 376 123 375 92C372 62 389 43 418 50C430 53 441 59 450 57C467 52 484 43 497 54C527 76 483 115 459 127C438 139 421 165 418 193C413 158 420 130 443 108C418 114 402 127 396 145C403 181 413 204 421 237C424 274 418 301 410 316Z'
		},
		{
			// The jug's first touch on the far side, as it moves round for the head.
			id: 'neck-curl',
			paint: 'ripple',
			opacity: 0.65,
			step: 'heart',
			centre: [360, 150],
			d: 'M343 126C375 123 395 164 408 206C420 252 418 291 407 321C416 277 406 239 399 213C390 176 370 135 343 126Z'
		}
	],
	// The head drops on the far side; the neck runs from it into the body.
	stem: {
		d: 'M244 259C233 245 216 237 202 222C182 203 174 180 187 171C199 159 218 172 229 194C236 208 239 223 240 237C240 219 234 200 236 181C238 145 267 131 300 142C334 154 357 174 370 205C390 252 380 292 399 332C416 366 438 398 429 426C423 446 405 456 392 450C377 444 388 424 397 411C410 389 396 371 385 354C371 330 367 304 367 276C367 218 344 165 309 151C334 166 334 188 316 210C296 235 263 244 244 259Z',
		paint: 'foam',
		origin: '36% 18%'
	},
	pull: [
		[280, 190],
		[410, 440]
	]
};

/**
 * The layered heart: each push of the wiggle folds the last layer outwards,
 * leaving thin bands of crema between them, then the pull-through runs down
 * through its point. Drawn in a 584 × 584 frame from (51, 67).
 */
const HEART: Art = {
	id: 'heart',
	name: 'Layered heart',
	frame: { centre: [342.5, 359.5], scale: [84 / 277.5, 84 / 277.5], turn: 0 },
	paints: {
		base: {
			x1: 0.25,
			y1: 0,
			x2: 0.65,
			y2: 1,
			stops: [
				[0, '#f3d2a7'],
				[0.42, '#fff2df'],
				[0.78, '#fff7e9'],
				[1, '#e7bc90']
			]
		},
		core: {
			x1: 0.22,
			y1: 0.1,
			x2: 0.75,
			y2: 1,
			stops: [
				[0, '#fff9ee'],
				[0.7, '#fff5e6'],
				[1, '#efd6b8']
			]
		},
		// The crema between the layers.
		fold: {
			x1: 0.45,
			y1: 1,
			x2: 0.75,
			y2: 0,
			stops: [
				[0, '#ecd2b0'],
				[0.58, '#cf965e'],
				[1, '#e0ad79']
			]
		}
	},
	parts: [
		{
			id: 'outer-heart',
			paint: 'base',
			origin: '50% 60%',
			step: 0,
			centre: [361, 430],
			d: 'M361 570C359 552 352 542 331 530C277 502 201 462 171 402C140 342 161 276 206 235C255 189 312 203 339 244C350 261 357 282 361 302C357 267 368 218 394 201C431 177 486 205 514 247C553 304 551 364 520 419C493 470 432 505 386 531C371 539 364 552 361 570Z'
		},
		{
			id: 'outer-fold',
			paint: 'fold',
			shade: false,
			origin: '50% 60%',
			step: 0.8,
			centre: [361, 420],
			d: 'M360 545C351 528 329 516 301 501C250 473 200 441 179 391C156 340 177 284 214 248C259 207 314 214 340 257C350 274 357 292 361 315C359 272 373 226 398 213C431 195 479 219 504 256C537 306 529 357 506 407C476 465 426 492 391 517C375 528 365 539 360 553C366 529 379 517 409 497C452 467 484 439 501 400C526 343 527 297 498 257C470 220 430 205 400 220C375 232 362 279 362 334C357 306 350 282 335 259C307 221 256 222 220 253C184 285 163 340 185 390C208 443 258 470 305 495C339 513 355 526 360 545Z'
		},
		{
			id: 'second-fold',
			paint: 'fold',
			opacity: 0.61,
			shade: false,
			origin: '50% 60%',
			step: 1.4,
			centre: [361, 415],
			d: 'M358 528C343 510 309 492 277 474C236 451 209 421 195 383C178 338 195 289 226 263C260 233 305 231 332 264C348 283 357 305 362 333C362 288 376 244 401 231C431 216 468 234 493 269C517 304 520 349 500 394C488 421 468 446 449 464C474 436 490 414 498 388C513 346 511 305 491 274C468 242 432 222 402 237C377 250 364 294 362 347C353 312 344 286 326 269C302 241 262 241 228 270C197 298 183 342 197 382C211 421 241 451 278 472C316 493 344 509 358 528Z'
		},
		{
			id: 'lobe-folds',
			paint: 'fold',
			opacity: 0.55,
			shade: false,
			origin: '50% 60%',
			step: 1.8,
			centre: [361, 410],
			d: 'M213 396C188 348 206 299 234 274C257 253 286 249 300 260C271 262 244 283 231 303C214 330 204 361 213 396ZM373 280C386 249 401 239 422 241C454 242 480 272 491 307C468 269 438 249 416 251C395 252 385 264 373 280Z'
		},
		{
			id: 'middle-fold',
			paint: 'fold',
			shade: false,
			origin: '50% 60%',
			step: 2.2,
			centre: [361, 405],
			d: 'M361 529C350 503 321 482 288 458C246 428 231 387 239 343C245 308 266 280 295 274C326 267 351 289 362 332C371 293 391 270 419 276C454 283 478 321 471 362C464 409 437 444 399 475C379 493 368 512 361 529Z'
		},
		{
			id: 'middle-heart',
			paint: 'core',
			origin: '50% 60%',
			step: 2.6,
			centre: [361, 400],
			d: 'M361 517C353 490 330 471 301 449C267 422 249 391 252 353C254 320 275 290 305 286C333 281 354 302 363 343C370 303 390 284 416 288C446 292 461 321 457 355C453 394 432 430 401 457C379 477 366 496 361 517Z'
		},
		{
			id: 'inner-fold',
			paint: 'fold',
			shade: false,
			origin: '50% 60%',
			step: 3.3,
			centre: [362, 395],
			d: 'M362 502C356 471 335 447 313 419C294 394 289 370 296 345C302 322 316 305 334 305C352 304 360 323 364 348C370 323 383 306 396 309C417 313 428 337 425 365C421 402 399 430 382 454C370 472 364 487 362 502Z'
		},
		{
			id: 'inner-heart',
			paint: 'core',
			origin: '50% 60%',
			step: 'heart',
			centre: [362, 390],
			d: 'M362 490C358 469 346 446 331 427C316 407 304 384 304 358C304 335 317 314 333 313C350 311 359 334 363 364C364 371 364 383 364 390C370 366 369 333 385 322C398 313 414 332 416 351C420 380 405 410 388 434C374 453 366 474 362 490Z'
		}
	],
	stem: {
		d: 'M376 535C364 554 363 571 361 591C359 611 352 628 347 635C351 621 354 604 355 585C357 562 353 548 342 536C350 540 356 542 360 552C365 544 370 539 376 535Z',
		paint: '#f0cd9f',
		origin: '50% 0'
	},
	pull: [
		[362, 330],
		[349, 618]
	]
};

export const ARTS: Art[] = [LEAF, SWAN, HEART];

/**
 * Which art comes next: every art once, in a random order, then again in a new
 * order that never starts with the one just poured. So each pour differs from
 * the last, and the order is never the same twice.
 */
export interface Rotation {
	/** The art poured last (shown in the cup at rest). */
	last?: string;
	/** What is left of this round, in order. */
	queue: string[];
}

/** The arts in a random order, not starting with `last`. */
function shuffled(last: string | undefined, random: () => number): string[] {
	const ids = ARTS.map((a) => a.id);
	for (let i = ids.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[ids[i], ids[j]] = [ids[j], ids[i]];
	}
	if (ids[0] === last) ids.push(ids.shift()!);
	return ids;
}

/** The next art to pour, and the rotation after it. */
export function deal(rotation: Rotation, random = Math.random): Rotation {
	// Arts that no longer exist (renamed or removed) drop out of a saved round.
	const queue = rotation.queue.filter((id) => ARTS.some((a) => a.id === id));
	const round = queue.length > 0 ? queue : shuffled(rotation.last, random);
	return { last: round[0], queue: round.slice(1) };
}

export function artById(id: string | undefined): Art | undefined {
	return ARTS.find((a) => a.id === id);
}
