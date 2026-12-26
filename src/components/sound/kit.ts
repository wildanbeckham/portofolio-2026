/**
 * What every sound here is made of. Nothing is downloaded: noise and samples are computed once and kept,
 * and a voice unplugs itself when its last source has ended, so whatever is silent costs nothing.
 */

export type Placement = {
  gain?: number;
  /** -1 left to 1 right. */
  pan?: number;
  /** How much comes back from the surroundings. More air sounds further away. */
  air?: number;
};

export type Voice = {
  /** Plug sources in here. */
  readonly input: AudioNode;
  /** Start a source, and optionally plan its end. */
  run: (source: AudioScheduledSourceNode, from: number, to?: number, offset?: number) => void;
  /** Let go early, without a click. */
  stop: (at: number, fade?: number) => void;
};

/** Voices that fade and stop together: the cues, an ambient bed, a nearby fire. */
export type Bus = {
  readonly dry: GainNode;
  /** The same sound on its way to the room. */
  readonly wet: GainNode;
  readonly voices: ReadonlySet<Voice>;
  voice: (placement?: Placement, ended?: () => void) => Voice;
  /** Glide to a level from wherever it is now, even halfway through another fade. */
  fade: (level: number, at: number, seconds: number) => void;
  /** Stop everything, then unplug. */
  stop: (at: number) => void;
};

/** Called when its time comes; answers how many seconds until its next turn. */
export type Part = (at: number) => number;
/** Starts whatever sounds without pause and returns the parts that come and go, each with its first wait. */
export type Setup = (bus: Bus, at: number) => [wait: number, part: Part][];

/** A struck sound falls away at once. With `swell` (where its peak lies, 0 to 1) it breathes in and out instead. */
type Shape = { seconds: number; level?: number; attack?: number; swell?: number };
/** One value, or several to glide through over the length of the sound. */
type Path = number | readonly number[];

export type Kit = ReturnType<typeof createKit>;

export const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

export function createBus(context: BaseAudioContext, into: { dry: AudioNode; wet: AudioNode }, level = 0): Bus {
  const dry = new GainNode(context, { gain: level });
  const wet = new GainNode(context, { gain: level });
  dry.connect(into.dry);
  wet.connect(into.wet);
  const voices = new Set<Voice>();
  let stopped = false;
  function leave() {
    if (!stopped || voices.size) return;
    dry.disconnect();
    wet.disconnect();
  }
  return {
    dry, wet, voices,
    voice({ gain = 1, pan = 0, air = 0 } = {}, ended) {
      const input = new GainNode(context, { gain });
      const place = new StereoPannerNode(context, { pan });
      const send = new GainNode(context, { gain: air });
      input.connect(place).connect(dry);
      if (air) place.connect(send).connect(wet);
      const running = new Set<AudioScheduledSourceNode>();
      const voice: Voice = {
        input,
        run(source, from, to, offset) {
          running.add(source);
          source.onended = () => {
            source.disconnect();
            running.delete(source);
            if (running.size) return;
            [input, place, send].forEach((node) => node.disconnect());
            voices.delete(voice);
            ended?.();
            leave();
          };
          if (source instanceof AudioBufferSourceNode) source.start(from, offset);
          else source.start(from);
          if (to !== undefined) source.stop(to);
        },
        stop(at, fade = .06) {
          input.gain.setTargetAtTime(0, at, fade / 6);
          running.forEach((source) => source.stop(at + fade));
        },
      };
      voices.add(voice);
      return voice;
    },
    fade(to, at, seconds) {
      for (const { gain } of [dry, wet]) {
        gain.cancelScheduledValues(at);
        gain.setTargetAtTime(to, at, seconds / 4);
      }
    },
    stop(at) {
      stopped = true;
      voices.forEach((voice) => voice.stop(at));
      leave();
    },
  };
}

/** One resonance: a throat, a plank of wood, the belly of a lute. */
export function resonance(rate: number, frequency: number, width: number) {
  const r = Math.exp(-Math.PI * width / rate);
  const turn = 2 * r * Math.cos(2 * Math.PI * frequency / rate);
  const gain = (1 - r * r) / 2;
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  return (x: number) => {
    const y = gain * (x - x2) + turn * y1 - r * r * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

function envelope(param: AudioParam, at: number, { seconds, level = 1, attack = .004, swell }: Shape) {
  if (swell) {
    const curve = new Float32Array(48);
    for (let i = 0; i < 48; i++) {
      const x = i / 47;
      curve[i] = level * Math.sin(Math.PI / 2 * (x < swell ? x / swell : (1 - x) / (1 - swell))) ** 2;
    }
    param.setValueCurveAtTime(curve, at, seconds);
    return;
  }
  param.setValueAtTime(0, at);
  param.linearRampToValueAtTime(level, at + attack);
  param.exponentialRampToValueAtTime(level * .001, at + seconds);
  param.linearRampToValueAtTime(0, at + seconds + .005);
}

function follow(param: AudioParam, at: number, seconds: number, path: Path) {
  const [first, ...rest] = typeof path === "number" ? [path] : path;
  param.setValueAtTime(first, at);
  rest.forEach((value, i) => param.exponentialRampToValueAtTime(value, at + seconds * (i + 1) / rest.length));
}

export function createKit(context: BaseAudioContext, random: () => number) {
  const rate = context.sampleRate;
  const kept = new Map<string, AudioBuffer>();
  const between = (low: number, high: number) => low + random() * (high - low);
  const oneOf = <T>(options: readonly T[]) => options[Math.floor(random() * options.length)];
  const white = () => random() * 2 - 1;

  /** Compute a sample the first time it is needed: peak at 1, silent ends, or a hidden seam when it loops. */
  function draw(name: string, seconds: number, fill: (data: Float32Array) => void, { channels = 1, loop = false } = {}) {
    const known = kept.get(name);
    if (known) return known;
    const length = Math.round(seconds * rate);
    const seam = loop ? Math.round(.3 * rate) : 0;
    const rise = loop ? 0 : .001 * rate;
    const fall = loop ? 0 : Math.min(.03 * rate, length / 4);
    const buffer = context.createBuffer(channels, length, rate);
    const sides = Array.from({ length: channels }, () => new Float32Array(length + seam));
    let peak = 1e-9;
    for (const data of sides) {
      fill(data);
      for (let i = 0; i < seam; i++) data[i] = data[i] * Math.sin(Math.PI / 2 * i / seam) + data[length + i] * Math.cos(Math.PI / 2 * i / seam);
      for (let i = 0; i < rise; i++) data[i] *= i / rise;
      for (let i = 0; i < fall; i++) data[length - 1 - i] *= i / fall;
      for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(data[i]));
    }
    sides.forEach((data, channel) => {
      for (let i = 0; i < length; i++) data[i] /= peak;
      buffer.copyToChannel(data.subarray(0, length), channel);
    });
    kept.set(name, buffer);
    return buffer;
  }

  /** Pink noise falls off gently, like wind and water. Two sides that differ, so it surrounds. */
  const pink = () => draw("pink", 6, (data) => {
    let a = 0; let b = 0; let c = 0;
    for (let i = 0; i < data.length; i++) {
      const x = white();
      a = .99765 * a + x * .099046;
      b = .963 * b + x * .2965164;
      c = .57 * c + x * 1.0526913;
      data[i] = a + b + c + x * .1848;
    }
  }, { channels: 2, loop: true });
  /** For short bursts. Plain white noise is harsh; this one is rounded off above 4 kHz. */
  const breath = () => draw("breath", 2, (data) => { let soft = 0; for (let i = 0; i < data.length; i++) data[i] = soft += .42 * (white() - soft); }, { loop: true });

  /** The space around everything: a clearing with trees, soft and a little dark. */
  const room = () => draw("room", 1.6, (data) => {
    let low = 0; let deep = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      low += (.5 * Math.exp(-t * 2.6) + .07) * (white() - low);
      deep += .02 * (low - deep);
      data[i] = (low - deep) * Math.exp(-t * 5.2) * Math.min(t / .018, 1);
    }
  }, { channels: 2 });

  function tone(voice: Voice, at: number, { pitch, type = "sine", ...shape }: Shape & { pitch: Path; type?: OscillatorType }) {
    const source = new OscillatorNode(context, { type });
    const loud = new GainNode(context, { gain: 0 });
    follow(source.frequency, at, shape.seconds, pitch);
    envelope(loud.gain, at, shape);
    source.connect(loud).connect(voice.input);
    voice.run(source, at, at + shape.seconds + .01);
    return source;
  }

  /** A burst of filtered noise: breath, grass, water, cloth. */
  function hiss(voice: Voice, at: number, { pitch, filter = "bandpass", q = 1, ...shape }: Shape & { pitch: Path; filter?: BiquadFilterType; q?: number }) {
    const source = new AudioBufferSourceNode(context, { buffer: breath(), loop: true });
    const band = new BiquadFilterNode(context, { type: filter, Q: q });
    const loud = new GainNode(context, { gain: 0 });
    follow(band.frequency, at, shape.seconds, pitch);
    envelope(loud.gain, at, shape);
    source.connect(band).connect(loud).connect(voice.input);
    voice.run(source, at, at + shape.seconds + .01, between(0, 1.9));
  }

  function sample(voice: Voice, at: number, buffer: AudioBuffer, { level = 1, speed = 1 } = {}) {
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: speed });
    source.connect(new GainNode(context, { gain: level })).connect(voice.input);
    voice.run(source, at);
  }

  return { context, rate, random, between, oneOf, white, draw, pink, room, tone, hiss, sample };
}
