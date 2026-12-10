// One audio context and one original PCM sprite for all ART OS cues.
window.ArtSound20 = class ArtSound20 {
  constructor(settings, onCue = () => {}) {
    this.settings = settings;
    this.onCue = onCue;
    this.ctx = null;
    this.buffer = null;
    this.mixer = null;
    this.active = new Map();
    this.loops = new Map();
    this.last = new Map();
    this.load = null;
  }
  async unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return false;
    try {
      if (!this.ctx) {
        this.ctx = new Context();
        this.mixer = this.ctx.createGain();
        const compressor = this.ctx.createDynamicsCompressor();
        this.mixer.connect(compressor);
        compressor.connect(this.ctx.destination);
      }
      if (this.ctx.state !== 'running') await this.ctx.resume();
      if (!this.load) {
        this.load = fetch('artpad-v20-sounds.wav').then(response => {
          if (!response.ok) throw Error('Audio file unavailable');
          return response.arrayBuffer();
        }).then(bytes => new Promise((resolve, reject) => this.ctx.decodeAudioData(bytes,resolve,reject)))
          .then(buffer => { this.buffer = buffer; }).catch(() => { this.load = null; });
      }
      await this.load;
      return !!this.buffer;
    } catch (_) { return false; }
  }
  volume(group) {
    const config = this.settings();
    if (config.enabled===false || config.silent || (group==='keyboard'&&config.keys===false) ||
        (config.dnd&&['notice','ring'].includes(group))) return 0;
    return (config.master ?? 75)/100 * (config[group] ?? 78)/100;
  }
  cue(name, group = 'system', outward = false) {
    const volume = this.volume(group), clock = performance.now();
    if (!volume) return;
    const spec = window.artPadCues20.cues[name];
    if (!spec || clock-(this.last.get(name)||-10000)<38) return;
    this.last.set(name,clock);
    if (outward) this.onCue(name);
    if (!this.buffer || this.ctx.state!=='running') return;
    if (this.active.size>=10) return;
    const [offset, count] = spec, rate = window.artPadCues20.rate;
    const voice=this.ctx.createBufferSource(), gain=this.ctx.createGain();
    voice.buffer=this.buffer;
    if (group==='keyboard') voice.playbackRate.value=.965+Math.random()*.07;
    gain.gain.value=volume;
    voice.connect(gain);
    gain.connect(this.mixer);
    this.active.set(voice,group);
    voice.onended=()=>{this.active.delete(voice);voice.disconnect();gain.disconnect();};
    voice.start(0,offset/rate,count/rate);
  }
  loop(name, cue, every) {
    if (this.loops.get(name)?.cue===cue) return;
    this.stop(name);
    this.cue(cue,'ring');
    const id=setInterval(()=>this.cue(cue,'ring'),every);
    this.loops.set(name,{id,cue});
  }
  stop(name) {
    if (!this.loops.has(name)) return;
    clearInterval(this.loops.get(name).id);
    this.loops.delete(name);
    for (const [voice,group] of this.active) if (group==='ring') { try { voice.stop(); } catch (_) {} }
  }
  reset() {
    for (const name of this.loops.keys()) this.stop(name);
    for (const voice of this.active.keys()) { try { voice.stop(); } catch (_) {} }
  }
};
