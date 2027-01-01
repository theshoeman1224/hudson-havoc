import { RideSounds } from '../audio/rideSounds';
import { SoundPlayer } from '../audio/soundPlayer';
import {
  CAMERA_RADIANS_PER_PIXEL,
  PERFORMANCE_TEST,
  TOWN_MAP,
  QUALITY_PIXEL_RATIO,
  RIDE_SOUNDS,
  TRAFFIC_LIMITS,
  TOUCH_STICK,
  type UrlOptions,
} from '../config/gameConfig';
import { startRideGame, type GameReport, type RideGame } from '../game/rideGame';
import { CameraDrag } from '../input/cameraDrag';
import { CombinedInput, type InputSource } from '../input/inputSource';
import { KeyboardInput } from '../input/keyboardInput';
import { ScriptedInput } from '../input/scriptedInput';
import { TouchControls } from '../input/touchControls';
import {
  loadLocalSettings,
  saveLocalSettings,
  type LocalSettings,
} from '../platform/localSettings';
import { watchPageLifecycle } from '../platform/pageLifecycle';
import { watchBackButton } from '../platform/phoneApp';
import { Hud } from '../ui/hud';
import { Menu, type MenuView } from '../ui/menu';
import { sessionLine, sessionRows } from '../ui/sessionText';
import { statRows } from '../ui/statsList';

type AppState = 'loading' | 'playing' | 'testing' | MenuView['kind'];

const REPORT_INTERVAL_MS = 200;
/** User-timing mark read by tools/benchmark.mjs. */
const READY_MARK = 'game-ready';

/**
 * Owns the session state: loading -> playing <-> paused -> ended, plus performance tests, lost
 * graphics and errors. Each start is a new session with a score of zero, kept in memory only. State and measurements are mirrored into `data-*` attributes on the UI root, so
 * browser tests and the benchmark need no global debug object.
 */
export class GameApp {
  readonly #root: HTMLElement;
  readonly #options: UrlOptions;
  readonly #hud: Hud;
  readonly #menu: Menu;
  readonly #touchRoot = document.createElement('div');
  readonly #playerInput: InputSource;
  #canvas: HTMLCanvasElement;
  #cameraDrag: CameraDrag;
  #settings: LocalSettings = loadLocalSettings();
  readonly #player = new SoundPlayer(this.#settings);
  readonly #sounds = new RideSounds(this.#player, RIDE_SOUNDS);
  #game: RideGame | undefined;
  #mapId: string | undefined;
  #state: AppState = 'loading';
  #graphicsLost = false;
  #isTest = false;
  #hasEnded = false;
  #runs = 0;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, options: UrlOptions) {
    this.#canvas = canvas;
    this.#root = root;
    this.#options = options;
    this.#mapId = options.mapId;
    this.#touchRoot.className = 'touch-controls';
    root.append(this.#touchRoot);
    this.#hud = new Hud(
      root,
      () => {
        this.#pause();
      },
      () => void this.#player.preview(),
    );
    this.#hud.setStatsVisible(this.#settings.showStats);
    root.dataset.swapped = String(this.#settings.swapSides);
    this.#menu = new Menu(root, this.#settings, {
      resume: () => {
        this.#resume();
      },
      restart: () => void this.start(),
      endRide: () => {
        this.#hasEnded = true;
        this.#showSessionMenu();
      },
      runTest: () => void this.start(PERFORMANCE_TEST.seconds),
      changePlace: () => {
        this.#mapId = this.#mapId === undefined ? TOWN_MAP : undefined;
        void this.start();
      },
      changeSettings: (settings) => {
        this.#changeSettings(settings);
      },
      previewSound: () => void this.#player.preview(),
      usesTouch: () => this.#usesTouch,
    });
    this.#playerInput = new CombinedInput([
      new KeyboardInput(window),
      new TouchControls(this.#touchRoot, TOUCH_STICK),
    ]);
    this.#cameraDrag = new CameraDrag(canvas, CAMERA_RADIANS_PER_PIXEL);

    this.#showTouchControlsWhenUseful();
    watchPageLifecycle({
      onHidden: () => {
        this.#pause();
      },
      onInputInterrupted: () => {
        this.#releaseInput();
      },
    });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && (this.#state === 'playing' || this.#state === 'testing')) {
        // Otherwise the same key press would also close the menu it just opened.
        event.preventDefault();
        this.#pause();
      }
    });
    watchBackButton(() => {
      if (this.#state === 'playing' || this.#state === 'testing') {
        this.#pause();
        return true;
      }
      return this.#menu.goBack();
    });
    setInterval(() => {
      if (this.#game && (this.#state === 'playing' || this.#state === 'testing')) {
        this.#publish(this.#game.report());
      }
    }, REPORT_INTERVAL_MS);
  }

  /** Starts a new session, or a hands-free performance test when `testSeconds` is given. */
  async start(testSeconds?: number): Promise<void> {
    const isTest = testSeconds !== undefined;
    this.#isTest = isTest;
    this.#hasEnded = false;
    this.#setState('loading');
    this.#menu.show({ kind: 'loading' });
    this.#releaseInput();
    this.#hud.reset();
    this.#menu.setPlace(this.#mapId !== undefined, []);
    this.#game?.dispose();
    this.#game = undefined;
    if (this.#graphicsLost) {
      this.#replaceCanvas();
    }
    try {
      this.#game = await startRideGame(this.#canvas, {
        mapId: this.#mapId,
        props: isTest ? this.#testProps() : this.#options.props,
        maxPixelRatio: this.#pixelRatio(),
        traffic: this.#trafficLimit(),
        appearance: this.#settings,
        scooter: isTest ? 'classic' : this.#settings.scooter,
        input: isTest ? new ScriptedInput() : this.#playerInput,
        cameraDrag: this.#cameraDrag,
        sounds: this.#sounds,
        onEvent: (event) => {
          this.#hud.showEvent(event);
        },
        onDrawn: (locate) => {
          this.#hud.placeSpeech(locate);
        },
        onAward: (award, summary) => {
          this.#hud.showAward(award, summary);
        },
        onGraphicsLost: () => {
          this.#graphicsLost = true;
          this.#showMenu({ kind: 'graphics-lost' });
        },
        onGraphicsRestored: () => {
          this.#graphicsLost = false;
          this.#showSessionMenu();
        },
        ...(isTest && {
          measurement: {
            seconds: testSeconds,
            onDone: (report) => {
              this.#publish(report);
              this.#showMenu({ kind: 'results', rows: statRows(report) });
            },
          },
        }),
      });
      performance.mark(READY_MARK);
      const { eggs, credits } = this.#game;
      this.#hud.setPlace(eggs, credits);
      this.#menu.setPlace(this.#mapId !== undefined, credits);
      this.#publish(this.#game.report());
      this.#hud.showMessage(
        isTest ? `Performance test: ${testSeconds} s, hands off` : this.#startMessage(),
      );
      this.#runs += 1;
      this.#root.dataset.runs = String(this.#runs);
      this.#setState(isTest ? 'testing' : 'playing');
      this.#menu.hide();
      // The page may have been hidden while loading, when there was nothing to pause yet.
      if (document.visibilityState === 'hidden') {
        this.#pause();
      }
    } catch (error) {
      console.error(error);
      const reason = error instanceof Error ? error.message : 'Unknown error';
      this.#showMenu({ kind: 'error', reason });
    }
  }

  #pause(): void {
    if (this.#state !== 'playing' && this.#state !== 'testing') {
      return;
    }
    if (this.#game) {
      this.#game.pause();
      this.#publish(this.#game.report());
    }
    this.#showSessionMenu();
  }

  /** The pause menu, or the result once the ride has ended. */
  #showSessionMenu(): void {
    const summary = this.#game?.report().session;
    const eggs = this.#game?.eggs ?? [];
    if (!summary || this.#isTest) {
      this.#showMenu({ kind: 'paused' });
    } else if (this.#hasEnded) {
      this.#showMenu({ kind: 'ended', rows: sessionRows(summary, eggs) });
    } else {
      this.#showMenu({ kind: 'paused', session: sessionLine(summary, eggs) });
    }
  }

  #resume(): void {
    this.#releaseInput();
    this.#setState(this.#isTest ? 'testing' : 'playing');
    this.#menu.hide();
    this.#game?.resume();
  }

  #showMenu(view: MenuView): void {
    this.#releaseInput();
    this.#setState(view.kind);
    this.#menu.show(view);
  }

  #setState(state: AppState): void {
    this.#state = state;
    this.#root.dataset.state = state;
    this.#hud.setVisible(state === 'playing' || state === 'testing');
    this.#showSoundButton();
    this.#touchRoot.hidden = state !== 'playing';
  }

  /**
   * iPhones only allow sound after a tap, and sliding a thumb over the stick is not one. Without this
   * button, somebody who just rides never hears anything.
   */
  #showSoundButton(): void {
    this.#hud.setSoundBlocked(
      this.#usesTouch && this.#state === 'playing' && this.#player.needsTap,
    );
  }

  #releaseInput(): void {
    this.#playerInput.release();
    this.#cameraDrag.release();
  }

  #changeSettings(settings: LocalSettings): void {
    const qualityChanged = settings.quality !== this.#settings.quality;
    this.#settings = settings;
    saveLocalSettings(settings);
    this.#hud.setStatsVisible(settings.showStats);
    this.#root.dataset.swapped = String(settings.swapSides);
    this.#player.changeSettings(settings);
    if (qualityChanged) this.#game?.setMaxPixelRatio(this.#pixelRatio());
    this.#game?.setTraffic(this.#trafficLimit());
    this.#game?.setAppearance(settings);
    if (!this.#isTest) this.#game?.setScooter(settings.scooter);
    if (this.#game) {
      this.#publish(this.#game.report());
    }
  }

  #pixelRatio(): number {
    return this.#options.pixelRatio ?? QUALITY_PIXEL_RATIO[this.#settings.quality];
  }

  #trafficLimit(): number {
    return this.#options.traffic ?? TRAFFIC_LIMITS[this.#settings.traffic];
  }

  #testProps(): number {
    return this.#options.testSeconds === undefined ? PERFORMANCE_TEST.props : this.#options.props;
  }

  /** A canvas whose graphics context was lost for good can never get a new one. */
  #replaceCanvas(): void {
    const fresh = this.#canvas.cloneNode() as HTMLCanvasElement;
    this.#cameraDrag.dispose();
    this.#canvas.replaceWith(fresh);
    this.#canvas = fresh;
    this.#cameraDrag = new CameraDrag(fresh, CAMERA_RADIANS_PER_PIXEL);
    this.#graphicsLost = false;
  }

  get #usesTouch(): boolean {
    return this.#root.dataset.touch === 'true';
  }

  #startMessage(): string {
    const isUpright = window.matchMedia('(orientation: portrait)').matches;
    return this.#usesTouch && isUpright
      ? 'Turn sideways for a wider view'
      : 'Jump, then jump again in the air';
  }

  /** Phones and tablets show the controls at once; touch laptops only after a touch. */
  #showTouchControlsWhenUseful(): void {
    const show = (): void => {
      this.#root.dataset.touch = 'true';
    };
    if (window.matchMedia('(pointer: coarse)').matches) {
      show();
    }
    window.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') {
        show();
      }
    });
  }

  #publish(report: GameReport): void {
    const { rider, native, session } = report;
    this.#hud.showReport(report);
    this.#showSoundButton();
    Object.assign(this.#root.dataset, {
      steps: String(report.steps),
      mode: rider.mode,
      grounded: String(rider.grounded),
      speed: rider.speed.toFixed(2),
      x: rider.foot.x.toFixed(2),
      y: rider.foot.y.toFixed(2),
      z: rider.foot.z.toFixed(2),
      cameraX: report.camera.x.toFixed(2),
      ...report.eventCounts,
      score: String(session.points),
      multiplier: String(session.multiplier),
      found: session.found.join(' '),
      nativeBodies: String(native.bodies),
      nativeShapes: String(native.shapes),
      meshes: String(report.meshes),
      character: this.#settings.character,
      map: this.#mapId ?? '',
      chunks: String(report.map?.active ?? 0),
      failedChunks: String(report.map?.failed ?? 0),
      costume: this.#settings.costume,
      vehicles: String(report.vehicles),
      people: String(report.people),
      pickups: String(report.pickups),
      boosted: String(report.isBoosted),
      audible: String(this.#player.isAudible),
      report: JSON.stringify(report),
    });
  }
}
