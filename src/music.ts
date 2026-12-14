/** Original GR CLICK loop: 128 BPM, eight bars, C minor / Ab / F minor / G. */
export class GameMusic{
 private scene:'lobby'|'game'='game';
 setScene(scene:'lobby'|'game'){if(this.scene===scene)return;const playing=this.timer!==null;this.stop();this.scene=scene;if(scene==='lobby')this.fever=false;if(playing)this.play()}
 private fever=false;
 setFever(enabled:boolean){this.fever=enabled}
 private timer:ReturnType<typeof setInterval>|null=null;private master:GainNode;private next=0;private step=0;private nodes=new Set<AudioScheduledSourceNode>();private noise:AudioBuffer;
 constructor(private ctx:AudioContext){this.master=ctx.createGain();this.master.gain.value=.18;this.master.connect(ctx.destination);this.noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.04),ctx.sampleRate);const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length)}
 private note(freq:number,at:number,duration:number,level:number,type:OscillatorType='triangle'){const o=this.ctx.createOscillator(),v=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,at);v.gain.setValueAtTime(.001,at);v.gain.linearRampToValueAtTime(level,at+.009);v.gain.exponentialRampToValueAtTime(.001,at+duration);o.connect(v);v.connect(this.master);this.nodes.add(o);o.onended=()=>{this.nodes.delete(o);o.disconnect();v.disconnect()};o.start(at);o.stop(at+duration+.01);return o}
 private schedule(){const beat=60/(this.scene==='lobby'?104:this.fever?160:128)/4,chords=[[48,51,55],[44,48,51],[41,44,48],[43,47,50]],melody=[0,-1,1,2,-1,1,0,-1,2,-1,1,0,1,-1,2,-1];while(this.next<this.ctx.currentTime+.12){const n=this.step%128,chord=chords[Math.floor(n/32)],at=this.next,midi=(n:number)=>440*2**((n-69)/12);
 if(n%(this.scene==='lobby'?16:this.fever?4:8)===0){const k=this.note(145,at,.13,.38,'sine');k.frequency.exponentialRampToValueAtTime(43,at+.11)}
 if(n%4===0)this.note(midi(chord[n%16===12?2:0]-12),at,.2,.23);
 const lead=melody[n%16];if(lead>=0)this.note(midi(chord[lead]+24+(n>=64&&n%8===6?12:0)),at,.13,this.fever?.12:.095,this.fever?'sawtooth':'triangle');
 if(this.fever&&n%2===0)this.note(midi(chord[n%3]+36),at,.07,.065,'square');
 if(this.scene==='lobby'?n%4===3:n%2===1){const o=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),v=this.ctx.createGain();o.buffer=this.noise;f.type='highpass';f.frequency.value=7500;v.gain.value=.075;o.connect(f);f.connect(v);v.connect(this.master);this.nodes.add(o);o.onended=()=>{this.nodes.delete(o);o.disconnect();f.disconnect();v.disconnect()};o.start(at)}
 this.step++;this.next+=beat;}}
 play(){if(this.timer)return;this.step=0;this.next=this.ctx.currentTime+.04;this.master.gain.setTargetAtTime(this.scene==='lobby'?.10:.18,this.ctx.currentTime,.04);this.schedule();this.timer=setInterval(()=>{if(this.next<this.ctx.currentTime-.2)this.next=this.ctx.currentTime+.03;this.schedule()},30)}
 stop(){if(this.timer)clearInterval(this.timer);this.timer=null;this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.015);for(const n of this.nodes){try{n.stop(this.ctx.currentTime+.03)}catch{}}this.nodes.clear()}
 dispose(){this.stop();this.master.disconnect()}
}
